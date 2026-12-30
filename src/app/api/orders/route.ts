import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { cleanupAbandonedStripeOrders } from "@/modules/payments/stripe.service";

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para ver tus compras." },
        { status: 401 }
      );
    }

    // Limpiar intentos fallidos/abandonados de Stripe antes de listar compras reales
    await cleanupAbandonedStripeOrders(user.id).catch(() => {});

    const orders = await db.order.findMany({
      where: {
        userId: user.id,
        status: { not: "PENDING" },
      },
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                imageUrl: true,
                slug: true,
                isDigital: true,
                digitalType: true,
                digitalFileUrl: true,
                digitalFileName: true,
              },
            },
          },
        },
        transactions: {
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
      items: order.items.map((item) => {
        const isZodiac =
          Boolean(item.product.isDigital) &&
          item.product.digitalType === "ZODIAC_PDF";
        const custom = (item.customData || null) as {
          recipientName?: string;
          birthDate?: string;
          zodiacName?: string;
          zodiacSymbol?: string;
          forecastYear?: number;
          fileName?: string;
        } | null;
        const isPersonalized = Boolean(custom?.recipientName && custom?.birthDate);

        return {
          id: item.id,
          productId: item.product.id,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          productName: item.product.name,
          productImage: item.product.imageUrl,
          isDigital: Boolean(item.product.isDigital),
          digitalType: item.product.digitalType || "STATIC_PDF",
          hasDigitalFile: isZodiac
            ? isPersonalized
            : Boolean(item.product.isDigital && item.product.digitalFileUrl),
          needsPersonalization: isZodiac && !isPersonalized,
          digitalFileName:
            (isZodiac ? custom?.fileName : item.product.digitalFileName) || null,
          customData: custom,
        };
      }),
      transaction: order.transactions[0] || null,
    }));

    return NextResponse.json({ orders: formatted });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error cargando tus compras.",
      },
      { status: 500 }
    );
  }
}