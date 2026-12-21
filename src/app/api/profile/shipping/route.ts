import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";

const shippingSchema = z.object({
  name: z.string().min(2, "Indica quien recibe el envío"),
  phone: z.string().min(7, "Indica un teléfono de contacto"),
  state: z.string().min(2, "Indica el estado"),
  city: z.string().min(2, "Indica la ciudad"),
  address: z.string().min(5, "Indica la dirección exacta o agencia"),
  notes: z.string().optional().default(""),
});

export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const hasAddress = Boolean(
      user.shippingName &&
        user.shippingPhone &&
        user.shippingState &&
        user.shippingCity &&
        user.shippingAddress
    );

    return NextResponse.json({
      hasAddress,
      shipping: {
        name: user.shippingName || user.name || "",
        phone: user.shippingPhone || "",
        state: user.shippingState || "",
        city: user.shippingCity || "",
        address: user.shippingAddress || "",
        notes: user.shippingNotes || "",
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error obteniendo dirección guardada.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = shippingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dirección inválida" },
        { status: 400 }
      );
    }

    const { name, phone, state, city, address, notes } = parsed.data;

    await db.user.update({
      where: { id: user.id },
      data: {
        shippingName: name,
        shippingPhone: phone,
        shippingState: state,
        shippingCity: city,
        shippingAddress: address,
        shippingNotes: notes || null,
      },
    });

    return NextResponse.json({
      saved: true,
      shipping: { name, phone, state, city, address, notes: notes || "" },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error guardando la dirección.",
      },
      { status: 500 }
    );
  }
}