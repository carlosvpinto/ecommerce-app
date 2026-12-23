import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { sendOrderActivityEmail } from "@/lib/email";
import { cleanupAbandonedStripeOrders } from "@/modules/payments/stripe.service";

function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const allowed = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

const patchSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum(["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED"]).optional(),
  shippingStatus: z
    .enum(["PENDING", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED"])
    .optional(),
  carrier: z.string().max(80).nullable().optional(),
  trackingNumber: z.string().max(100).nullable().optional(),
  shippingAdminNote: z.string().max(500).nullable().optional(),
  notifyCustomer: z.boolean().optional().default(true),
});

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }
    if (!isAdminEmail(user.email)) {
      return NextResponse.json({ error: "Acceso denegado" }, { status: 403 });
    }

    // Purgar intentos fallidos/abandonados de Stripe y mostrar solo órdenes reales
    await cleanupAbandonedStripeOrders().catch(() => {});

    const orders = await db.order.findMany({
      where: { status: { not: "PENDING" } },
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { name: true, email: true },
        },
        items: {
          include: {
            product: { select: { name: true, isDigital: true } },
          },
        },
        transactions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            provider: true,
            externalRef: true,
            status: true,
          },
        },
      },
    });

    const formatted = orders.map((order) => ({
      id: order.id,
      status: order.status,
      shippingStatus: order.shippingStatus,
      carrier: order.carrier,
      trackingNumber: order.trackingNumber,
      shippingAdminNote: order.shippingAdminNote,
      shipping: order.shippingAddress
        ? {
            name: order.shippingName,
            phone: order.shippingPhone,
            state: order.shippingState,
            city: order.shippingCity,
            address: order.shippingAddress,
            notes: order.shippingNotes,
          }
        : null,
      totalAmount: Number(order.totalAmount),
      currency: order.currency,
      createdAt: order.createdAt.toISOString(),
      user: {
        name: order.user?.name || null,
        email: order.user?.email || "",
      },
      items: order.items.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        product: {
          name: item.product?.name || "Producto",
          isDigital: Boolean(item.product?.isDigital),
        },
      })),
      transactions: order.transactions,
    }));

    return NextResponse.json(formatted);
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error cargando las órdenes.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }
    if (!isAdminEmail(user.email)) {
      return NextResponse.json({ error: "Acceso denegado" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos para actualizar la orden." },
        { status: 400 }
      );
    }

    const {
      orderId,
      status,
      shippingStatus,
      carrier,
      trackingNumber,
      shippingAdminNote,
      notifyCustomer,
    } = parsed.data;

    const existing = await db.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { name: true, email: true } },
        items: { include: { product: { select: { name: true } } } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });
    }

    // Sincronía inteligente entre status y shippingStatus si solo se cambió uno
    let nextStatus = status ?? existing.status;
    let nextShippingStatus = shippingStatus ?? existing.shippingStatus;

    if (status && !shippingStatus) {
      if (status === "SHIPPED") nextShippingStatus = "SHIPPED";
      if (status === "DELIVERED") nextShippingStatus = "DELIVERED";
      if (status === "CANCELLED") nextShippingStatus = "CANCELLED";
    } else if (shippingStatus && !status) {
      if (shippingStatus === "SHIPPED" && existing.status === "PAID") {
        nextStatus = "SHIPPED";
      }
      if (shippingStatus === "DELIVERED" && ["PAID", "SHIPPED"].includes(existing.status)) {
        nextStatus = "DELIVERED";
      }
    }

    const updated = await db.order.update({
      where: { id: orderId },
      data: {
        status: nextStatus,
        shippingStatus: nextShippingStatus,
        carrier: carrier !== undefined ? carrier || null : existing.carrier,
        trackingNumber:
          trackingNumber !== undefined ? trackingNumber || null : existing.trackingNumber,
        shippingAdminNote:
          shippingAdminNote !== undefined
            ? shippingAdminNote || null
            : existing.shippingAdminNote,
      },
    });

    const hasActivityChange =
      updated.status !== existing.status ||
      updated.shippingStatus !== existing.shippingStatus ||
      updated.carrier !== existing.carrier ||
      updated.trackingNumber !== existing.trackingNumber ||
      updated.shippingAdminNote !== existing.shippingAdminNote;

    let emailSent = false;
    if (notifyCustomer && hasActivityChange && existing.user?.email) {
      try {
        emailSent = await sendOrderActivityEmail({
          orderId: updated.id,
          customerName: updated.shippingName || existing.user.name || "Cliente",
          customerEmail: existing.user.email,
          orderStatus: updated.status,
          shippingStatus: updated.shippingStatus,
          carrier: updated.carrier,
          trackingNumber: updated.trackingNumber,
          activityNote: updated.shippingAdminNote,
          shipping: {
            name: updated.shippingName,
            phone: updated.shippingPhone,
            state: updated.shippingState,
            city: updated.shippingCity,
            address: updated.shippingAddress,
            notes: updated.shippingNotes,
          },
          items: existing.items.map((item) => ({
            name: item.product?.name || "Producto",
            quantity: item.quantity,
          })),
        });
      } catch (emailErr) {
        console.error("Error enviando email de actividad al comprador:", emailErr);
      }
    }

    return NextResponse.json({
      id: updated.id,
      status: updated.status,
      shippingStatus: updated.shippingStatus,
      carrier: updated.carrier,
      trackingNumber: updated.trackingNumber,
      shippingAdminNote: updated.shippingAdminNote,
      emailSent,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error actualizando el estado de la orden.",
      },
      { status: 500 }
    );
  }
}