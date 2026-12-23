import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { createStripeCheckout } from "@/modules/payments/stripe.service";
import { getAppOrigin } from "@/lib/url";

const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive(),
      })
    )
    .min(1, "El carrito no puede estar vacío"),
  shipping: z
    .object({
      name: z.string().min(2, "Indica quién recibe el envío"),
      phone: z.string().min(7, "Indica un teléfono de contacto"),
      state: z.string().min(2, "Indica el estado"),
      city: z.string().min(2, "Indica la ciudad"),
      address: z.string().min(5, "Indica la dirección exacta o agencia"),
      notes: z.string().optional().default(""),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "Debes iniciar sesión" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de envío inválidos" },
        { status: 400 }
      );
    }

    const result = await createStripeCheckout(
      user.id,
      parsed.data.items,
      getAppOrigin(req),
      parsed.data.shipping
    );
    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error creando checkout";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}