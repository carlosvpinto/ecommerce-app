import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { verifyMercantilPayment } from "@/modules/payments/bank.service";
import { getUsdToVesRate } from "@/modules/payments/exchange-rate";
import { sendOrderConfirmationEmails } from "@/lib/email";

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
  payerId: z.string().min(5), // V-12345678
  payerPhone: z.string().min(10).max(12),
  trxDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)"),
  reference: z.string().min(4).max(12),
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

    // CAMBIO 1: Se agregaron payerName y payerEmail a la desestructuración
    const { items, payerName, payerEmail, payerPhone, trxDate, reference } =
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

    let totalAmount = 0;
    const orderItemsData = items.map((item) => {
      const product = dbProducts.find((p) => p.id === item.productId)!;
      if (product.stock < item.quantity) {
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

    // 3. Crear Orden + Transacción + Descontar Stock en una transacción atómica
    const order = await db.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          userId: user.id,
          status: "PAID",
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
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { decrement: item.quantity } },
        });
      }

      return created;
    });

    // 4. Enviar correos de confirmación al cliente y al administrador
    try {
      await sendOrderConfirmationEmails({
        orderId: order.id,
        customerName: payerName || user.name || "Cliente",
        customerEmail: payerEmail || user.email,
        paymentMethod: "MERCANTIL_PM",
        reference: verification.bankReference || reference,
        totalUsd: totalAmount,
        totalVes: amountInVes,
        exchangeRate: rate,
        items: orderItemsData.map((item) => {
          // CAMBIO 2: Se cambió 'products' por 'dbProducts'
          const prod = dbProducts.find((p) => p.id === item.productId);
          return {
            name: prod?.name || "Producto",
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          };
        }),
      });
    } catch (emailError) {
      console.error("Error enviando correos de confirmación:", emailError);
    }

    return NextResponse.json({
      approved: true,
      orderId: order.id,
      bankReference: verification.bankReference,
      message: verification.message,
    });
  } catch (error: unknown) {
    // CAMBIO 3: Manejar error P2002 de Prisma cuando la referencia de Pago Móvil ya fue usada

        // CAMBIO 3: Manejar error P2002 de Prisma cuando la referencia de Pago Móvil ya fue usada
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
