import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import crypto from "crypto";

export async function createStripeCheckout(
  userId: string,
  items: { productId: string; quantity: number }[],
  baseUrl: string
) {
  const productIds = items.map((i) => i.productId);
  const dbProducts = await db.product.findMany({
    where: { id: { in: productIds }, active: true },
  });

  if (dbProducts.length !== items.length) {
    throw new Error("Uno o más productos no están disponibles");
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
      name: product.name,
      imageUrl: product.imageUrl,
    };
  });

  const idempotencyKey = crypto.randomUUID();

  const order = await db.order.create({
    data: {
      userId,
      totalAmount,
      currency: "USD",
      items: {
        create: orderItemsData.map(({ productId, quantity, unitPrice }) => ({
          productId,
          quantity,
          unitPrice,
        })),
      },
      transactions: {
        create: {
          provider: "STRIPE",
          status: "INITIATED",
          idempotencyKey,
          amount: totalAmount,
          currency: "USD",
        },
      },
    },
    include: { transactions: true },
  });

 const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      line_items: orderItemsData.map((item) => ({
        price_data: {
          currency: "usd",
          product_data: {
            name: item.name,
            images: item.imageUrl ? [item.imageUrl] : [],
          },
          unit_amount: Math.round(item.unitPrice * 100),
        },
        quantity: item.quantity,
      })),
      metadata: {
        orderId: order.id,
        transactionId: order.transactions[0].id,
      },
        success_url: `${baseUrl}/orders?stripe=success&orderId=${order.id}`,
        cancel_url: `${baseUrl}/checkout?stripe=cancelled`,

    },
    { idempotencyKey }
  );

  await db.paymentTransaction.update({
    where: { id: order.transactions[0].id },
    data: { externalRef: session.id, status: "PROCESSING" },
  });

  return { checkoutUrl: session.url, orderId: order.id };
}
