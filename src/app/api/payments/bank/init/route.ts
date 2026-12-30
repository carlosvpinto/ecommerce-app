import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { verifyMercantilPayment } from "@/modules/payments/bank.service";
import { getUsdToVesRate } from "@/modules/payments/exchange-rate";
import { sendOrderConfirmationEmails } from "@/lib/email";

const shippingObjectSchema = z.object({
  name: z.string().min(2, "Indica quién recibe el envío"),
  phone: z.string().min(7, "Indica un teléfono de contacto"),
  state: z.string().min(2, "Indica el estado"),
  city: z.string().min(2, "Indica la ciudad"),
  address: z.string().min(5, "Indica la dirección exacta o agencia"),
  notes: z.string().optional().default(""),
});

const bankCheckoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
  payerName: z.string().min(2),
  payerEmail: z.string().email(),
  payerId: z.string().min(5),
  payerPhone: z.string().min(10).max(12),
  trxDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)"),
  reference: z.string().min(4).max(12),
  shipping: shippingObjectSchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Debes iniciar sesión con Google para comprar." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = bankCheckoutSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const { items, payerName, payerEmail, payerPhone, trxDate, reference, shipping } =
      parsed.data;

    // 1. Obtener productos y calcular total real desde la BD
    const productIds = items.map((i) => i.productId);
    const dbProducts = await db.product.findMany({
      where: { id: { in: productIds }, active: true },
    });

    if (dbProducts.length !== items.length) {
      return NextResponse.json(
        { error: "Uno o más productos no están disponibles." },
        { status: 400 }
      );
    }

    const allDigital = dbProducts.every((p) => p.isDigital);
    if (!allDigital && !shipping) {
      return NextResponse.json(
        { error: "Por favor completa los datos obligatorios de tu dirección de envío." },
        { status: 400 }
      );
    }

    let totalAmount = 0;
    const orderItemsData = items.map((item) => {
      const product = dbProducts.find((p) => p.id === item.productId)!;
      if (!product.isDigital && product.stock < item.quantity) {
        throw new Error(`Stock insuficiente para ${product.name}`);
      }
      const unitPrice = Number(product.price);
      totalAmount += unitPrice * item.quantity;
      return {
        productId: product.id,
        quantity: item.quantity,
        unitPrice,
      };
    });

    // 2. Convertir USD -> VES usando la tasa BCV en tiempo real y consultar Banco Mercantil
    const { rate } = await getUsdToVesRate();
    const amountInVes = Number((totalAmount * rate).toFixed(2));

    const verification = await verifyMercantilPayment({
      amount: amountInVes,
      trxDate,
      reference,
      originPhone: payerPhone,
    });

    if (!verification.approved) {
      return NextResponse.json({
        approved: false,
        message: verification.message,
        debug: { reference, trxDate, amount: amountInVes, rate },
      });
    }

    // 3. Crear Orden + Guardar dirección (si aplica) + Transacción + Descontar Stock (solo físicos)
    const order = await db.$transaction(async (tx) => {
      if (shipping) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            shippingName: shipping.name,
            shippingPhone: shipping.phone,
            shippingState: shipping.state,
            shippingCity: shipping.city,
            shippingAddress: shipping.address,
            shippingNotes: shipping.notes || null,
          },
        });
      }

      const created = await tx.order.create({
        data: {
          userId: user.id,
          status: "PAID",
          shippingStatus: allDigital ? "DELIVERED" : "PENDING",
          shippingName: shipping?.name ?? null,
          shippingPhone: shipping?.phone ?? null,
          shippingState: shipping?.state ?? null,
          shippingCity: shipping?.city ?? null,
          shippingAddress: shipping?.address ?? null,
          shippingNotes: shipping?.notes || null,
          totalAmount,
          currency: "USD",
          items: {
            create: orderItemsData,
          },
          transactions: {
            create: {
              provider: "MERCANTIL_PM",
              externalRef: verification.bankReference || reference,
              amount: totalAmount,
              status: "COMPLETED",
              idempotencyKey: `mercantil_${verification.bankReference || reference}_${trxDate}`,
            },
          },
        },
      });

      for (const item of orderItemsData) {
        const prod = dbProducts.find((p) => p.id === item.productId);
        if (prod && !prod.isDigital) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { decrement: item.quantity } },
          });
        }
      }

      return created;
    });

    // 4. Enviar correos de confirmación (con PDF adjunto si aplica) en segundo plano sin bloquear la respuesta
    void sendOrderConfirmationEmails({
      orderId: order.id,
      customerName: payerName || user.name || "Cliente",
      customerEmail: payerEmail || user.email,
      paymentMethod: "MERCANTIL_PM",
      reference: verification.bankReference || reference,
      totalUsd: totalAmount,
      totalVes: amountInVes,
      exchangeRate: rate,
      items: orderItemsData.map((item) => {
        const prod = dbProducts.find((p) => p.id === item.productId);
        return {
          name: prod?.name || "Producto",
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          isDigital: Boolean(prod?.isDigital),
          digitalFileUrl: prod?.digitalFileUrl || null,
          digitalFileName: prod?.digitalFileName || null,
        };
      }),
      shipping: shipping
        ? {
            name: shipping.name,
            phone: shipping.phone,
            state: shipping.state,
            city: shipping.city,
            address: shipping.address,
            notes: shipping.notes,
          }
        : undefined,
    }).catch((emailError) => {
      console.error("Error enviando correos de confirmación:", emailError);
    });

    const digitalDownloads = dbProducts
      .filter(
        (p) => p.isDigital && p.digitalType !== "ZODIAC_PDF" && p.digitalFileUrl
      )
      .map((p) => ({
        productId: p.id,
        name: p.name,
        fileName: p.digitalFileName || `${p.name}.pdf`,
        downloadUrl: `/api/orders/${order.id}/download/${p.id}`,
      }));

    const personalizableItems = dbProducts
      .filter((p) => p.isDigital && p.digitalType === "ZODIAC_PDF")
      .map((p) => ({
        productId: p.id,
        name: p.name,
        digitalType: p.digitalType,
      }));

    return NextResponse.json({
      approved: true,
      orderId: order.id,
      bankReference: verification.bankReference,
      message: verification.message,
      digitalDownloads,
      personalizableItems,
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "P2002"
    ) {
      const msg =
        "Esta referencia de Pago Móvil ya fue utilizada en una compra anterior. Si acabas de realizar un nuevo pago, verifica los últimos 6 dígitos.";
      return NextResponse.json(
        {
          approved: false,
          error: msg,
          message: msg,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Error procesando el pago.",
      },
      { status: 500 }
    );
  }
}