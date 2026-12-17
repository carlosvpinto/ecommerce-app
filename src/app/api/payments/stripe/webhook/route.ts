import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { sendOrderConfirmationEmails } from "@/lib/email";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");

  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Firma ausente" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Firma inválida";
    return NextResponse.json({ error: `Webhook Error: ${msg}` }, { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    const transactionId = session.metadata?.transactionId;

    if (orderId && transactionId) {
      const externalRef = (session.payment_intent as string) || session.id;

      const paidOrder = await db.$transaction(async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: {
            user: true,
            items: {
              include: { product: true },
            },
          },
        });

        if (!order || order.status === "PAID") return null;

        await tx.paymentTransaction.update({
          where: { id: transactionId },
          data: {
            status: "SUCCEEDED",
            externalRef,
            rawResponse: JSON.parse(JSON.stringify(session)),
          },
        });

        await tx.order.update({
          where: { id: orderId },
          data: { status: "PAID" },
        });

        for (const item of order.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { decrement: item.quantity } },
          });
        }

        return order;
      });

      if (paidOrder) {
        const emailToSend =
          paidOrder.user?.email ||
          session.customer_details?.email ||
          session.customer_email ||
          "";

        if (emailToSend) {
          try {
            await sendOrderConfirmationEmails({
              orderId: paidOrder.id,
              customerName:
                paidOrder.user?.name ||
                session.customer_details?.name ||
                "Cliente",
              customerEmail: emailToSend,
              paymentMethod: "STRIPE",
              reference: externalRef,
              totalUsd: Number(paidOrder.totalAmount),
              items: paidOrder.items.map((item) => ({
                name: item.product?.name || "Producto",
                quantity: item.quantity,
                unitPrice: Number(item.unitPrice),
              })),
            });
            console.log("=== EMAIL STRIPE ENVIADO OK ===", {
              orderId: paidOrder.id,
              to: emailToSend,
            });
          } catch (emailErr) {
            console.error("Error enviando emails de Stripe:", emailErr);
          }
        }
      }
    }
  }

  return NextResponse.json({ received: true }, { status: 200 });
}
