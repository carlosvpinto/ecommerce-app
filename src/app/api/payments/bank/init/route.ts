import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { verifyMercantilPayment } from "@/modules/payments/bank.service";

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

    const { items, payerPhone, trxDate, reference } = parsed.data;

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

    // 2. Consultar Banco Mercantil
    const verification = await verifyMercantilPayment({
      amount: totalAmount,
      trxDate,
      reference,
      originPhone: payerPhone,
    });

    if (!verification.approved) {
      return NextResponse.json({
        approved: false,
        message: verification.message,
        debug: { reference, trxDate, amount: totalAmount },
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

    return NextResponse.json({
      approved: true,
      orderId: order.id,
      bankReference: verification.bankReference,
      message: verification.message,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Error procesando el pago.",
      },
      { status: 500 }
    );
  }
}
