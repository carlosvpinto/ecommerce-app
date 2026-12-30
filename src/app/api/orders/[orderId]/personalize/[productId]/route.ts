import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { generatePersonalizedZodiacPdf } from "@/lib/zodiac/generate-zodiac-pdf";
import { sendPersonalizedZodiacPdfEmail } from "@/lib/email";

const PAID_STATUSES = new Set(["PAID", "SHIPPED", "DELIVERED"]);

const personalizeSchema = z.object({
  recipientName: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre completo (mínimo 2 caracteres)")
    .max(100, "El nombre es demasiado largo"),
  birthDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Selecciona una fecha de nacimiento válida"),
  forecastYear: z.coerce.number().int().min(2025).max(2035).optional(),
  email: z.string().email("Correo electrónico inválido").optional().or(z.literal("")),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string; productId: string }> }
) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para personalizar tu PDF." },
        { status: 401 }
      );
    }

    const { orderId, productId } = await params;
    const body = await req.json();
    const parsed = personalizeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const order = await db.order.findFirst({
      where: {
        id: orderId,
        userId: user.id,
      },
      include: {
        items: {
          where: { productId },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                isDigital: true,
                digitalType: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Orden no encontrada." }, { status: 404 });
    }

    if (!PAID_STATUSES.has(order.status)) {
      return NextResponse.json(
        { error: "El pago de esta orden aún no ha sido verificado." },
        { status: 403 }
      );
    }

    const item = order.items[0];
    if (!item || !item.product.isDigital || item.product.digitalType !== "ZODIAC_PDF") {
      return NextResponse.json(
        { error: "Este producto no requiere personalización zodiacal." },
        { status: 400 }
      );
    }

    const { recipientName, birthDate, forecastYear, email } = parsed.data;
    const targetYear = forecastYear || new Date().getFullYear();

    // 1. Generar el PDF personalizado mes por mes
    const generated = await generatePersonalizedZodiacPdf({
      recipientName,
      birthDate,
      forecastYear: targetYear,
      productTitle: item.product.name,
    });

    const customData = {
      recipientName,
      birthDate,
      zodiacKey: generated.profile.key,
      zodiacName: generated.profile.name,
      zodiacSymbol: generated.profile.symbol,
      zodiacElement: generated.profile.element,
      forecastYear: generated.forecastYear,
      fileName: generated.fileName,
      personalizedAt: new Date().toISOString(),
    };

    // 2. Guardar datos de personalización en el OrderItem para futuras descargas
    await db.orderItem.update({
      where: { id: item.id },
      data: { customData },
    });

    // 3. Enviar el PDF personalizado adjunto al correo del comprador
    const destinationEmail = (email && email.trim()) || user.email;
    let emailSent = false;
    if (destinationEmail) {
      try {
        emailSent = await sendPersonalizedZodiacPdfEmail({
          orderId: order.id,
          toEmail: destinationEmail,
          recipientName,
          birthDate,
          zodiacName: generated.profile.name,
          zodiacElement: generated.profile.element,
          forecastYear: generated.forecastYear,
          productName: item.product.name,
          pdfBuffer: generated.buffer,
          pdfFileName: generated.fileName,
        });
      } catch (emailErr) {
        console.error("Error enviando PDF zodiacal por correo:", emailErr);
      }
    }

    return NextResponse.json({
      ok: true,
      emailSent,
      sentToEmail: destinationEmail,
      customData,
      downloadUrl: `/api/orders/${order.id}/download/${item.productId}`,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error generando tu PDF personalizado.",
      },
      { status: 500 }
    );
  }
}
