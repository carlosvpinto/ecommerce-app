import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { verifyAndFulfillStripeOrder } from "@/modules/payments/stripe.service";

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const orderId = body?.orderId;

    if (!orderId || typeof orderId !== "string") {
      return NextResponse.json(
        { error: "orderId requerido" },
        { status: 400 }
      );
    }

    const result = await verifyAndFulfillStripeOrder(orderId, user.id);

    if (!result.found) {
      return NextResponse.json(
        { error: "Orden no encontrada" },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error verificando el pago con Stripe.",
      },
      { status: 500 }
    );
  }
}