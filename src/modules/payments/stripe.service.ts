import Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { sendOrderConfirmationEmails } from "@/lib/email";
import crypto from "crypto";

export interface CheckoutShippingInput {
  name: string;
  phone: string;
  state: string;
  city: string;
  address: string;
  notes?: string;
}

export async function createStripeCheckout(
  userId: string,
  items: { productId: string; quantity: number }[],
  baseUrl: string,
  shipping?: CheckoutShippingInput
) {
  const productIds = items.map((i) => i.productId);
  const dbProducts = await db.product.findMany({
    where: { id: { in: productIds }, active: true },
  });

  if (dbProducts.length !== items.length) {
    throw new Error("Uno o más productos no están disponibles");
  }

  const allDigital = dbProducts.every((p) => p.isDigital);
  if (!allDigital && !shipping) {
    throw new Error("Por favor completa los datos obligatorios de tu dirección de envío.");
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
      name: product.name,
      imageUrl: product.imageUrl,
    };
  });

  const idempotencyKey = crypto.randomUUID();

  // Guardar dirección (si aplica) y crear la orden
  const order = await db.$transaction(async (tx) => {
    if (shipping) {
      await tx.user.update({
        where: { id: userId },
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

    return tx.order.create({
      data: {
        userId,
        totalAmount,
        currency: "USD",
        shippingStatus: allDigital ? "DELIVERED" : "PENDING",
        shippingName: shipping?.name ?? null,
        shippingPhone: shipping?.phone ?? null,
        shippingState: shipping?.state ?? null,
        shippingCity: shipping?.city ?? null,
        shippingAddress: shipping?.address ?? null,
        shippingNotes: shipping?.notes || null,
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

export async function fulfillStripeCheckoutSession(
  session: Stripe.Checkout.Session
): Promise<boolean> {
  const orderId = session.metadata?.orderId;
  const metadataTxId = session.metadata?.transactionId;

  if (!orderId) return false;

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
  const externalRef = paymentIntentId || session.id;

  const paidOrder = await db.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING" },
      data: { status: "PAID" },
    });

    if (updated.count === 0) return null;

    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        user: true,
        items: {
          include: { product: true },
        },
        transactions: {
          where: { provider: "STRIPE" },
          select: { id: true },
        },
      },
    });

    if (!order) return null;

    const targetTxId = metadataTxId || order.transactions[0]?.id;
    if (targetTxId) {
      await tx.paymentTransaction.update({
        where: { id: targetTxId },
        data: {
          status: "SUCCEEDED",
          externalRef,
          rawResponse: JSON.parse(JSON.stringify(session)),
        },
      });
    }

    for (const item of order.items) {
      if (!item.product?.isDigital) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { decrement: item.quantity } },
        });
      }
    }

    return order;
  });

  if (!paidOrder) return false;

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
          isDigital: Boolean(item.product?.isDigital),
          digitalFileUrl: item.product?.digitalFileUrl || null,
          digitalFileName: item.product?.digitalFileName || null,
        })),
        shipping: paidOrder.shippingAddress
          ? {
              name: paidOrder.shippingName,
              phone: paidOrder.shippingPhone,
              state: paidOrder.shippingState,
              city: paidOrder.shippingCity,
              address: paidOrder.shippingAddress,
              notes: paidOrder.shippingNotes,
            }
          : undefined,
      });
    } catch (emailErr) {
      console.error("Error enviando emails de Stripe:", emailErr);
    }
  }

  return true;
}

export async function verifyAndFulfillStripeOrder(
  orderId: string,
  userId: string
): Promise<{ found: boolean; status: string | null; fulfilled: boolean }> {
  const order = await db.order.findFirst({
    where: { id: orderId, userId },
    include: {
      transactions: {
        where: { provider: "STRIPE" },
        take: 1,
      },
    },
  });

  if (!order) {
    return { found: false, status: null, fulfilled: false };
  }

  if (order.status !== "PENDING") {
    return { found: true, status: order.status, fulfilled: false };
  }

  const stripeTx = order.transactions[0];
  const sessionId = stripeTx?.externalRef;

  if (!sessionId || !sessionId.startsWith("cs_")) {
    return { found: true, status: order.status, fulfilled: false };
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.payment_status === "paid") {
    const fulfilled = await fulfillStripeCheckoutSession(session);
    return { found: true, status: "PAID", fulfilled };
  }

  return { found: true, status: order.status, fulfilled: false };
}