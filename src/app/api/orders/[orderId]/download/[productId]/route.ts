import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";
import { generatePersonalizedZodiacPdf } from "@/lib/zodiac/generate-zodiac-pdf";

const PAID_STATUSES = new Set(["PAID", "SHIPPED", "DELIVERED"]);

function sanitizePdfFilename(
  rawName: string | null | undefined,
  fallbackName: string
): string {
  const base = (rawName || fallbackName || "producto-digital")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .trim();

  const ensured = base.length > 0 ? base : "producto-digital";
  return ensured.toLowerCase().endsWith(".pdf") ? ensured : `${ensured}.pdf`;
}

interface ZodiacCustomData {
  recipientName?: string;
  birthDate?: string;
  forecastYear?: number;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ orderId: string; productId: string }> }
) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { error: "Debes iniciar sesión para descargar tu archivo." },
        { status: 401 }
      );
    }

    const { orderId, productId } = await params;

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
                digitalFileUrl: true,
                digitalFileName: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json(
        { error: "Orden no encontrada." },
        { status: 404 }
      );
    }

    if (!PAID_STATUSES.has(order.status)) {
      return NextResponse.json(
        { error: "El pago de esta orden aún no ha sido verificado." },
        { status: 403 }
      );
    }

    const item = order.items[0];
    if (!item || !item.product.isDigital) {
      return NextResponse.json(
        { error: "Este producto no tiene un archivo PDF descargable." },
        { status: 404 }
      );
    }

    // Caso 1: PDF personalizado por signo zodiacal generado dinámicamente
    if (item.product.digitalType === "ZODIAC_PDF") {
      const custom = (item.customData || null) as ZodiacCustomData | null;
      if (!custom?.recipientName || !custom?.birthDate) {
        return NextResponse.json(
          {
            error:
              "Primero debes ingresar tu nombre y fecha de nacimiento para generar tu PDF personalizado.",
          },
          { status: 400 }
        );
      }

      const generated = await generatePersonalizedZodiacPdf({
        recipientName: custom.recipientName,
        birthDate: custom.birthDate,
        forecastYear: custom.forecastYear,
        productTitle: item.product.name,
      });

      const filename = sanitizePdfFilename(generated.fileName, item.product.name);
      const bodyBytes = new Uint8Array(generated.buffer);

      return new NextResponse(bodyBytes, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Content-Length": String(bodyBytes.byteLength),
          "Cache-Control": "private, no-store",
        },
      });
    }

    // Caso 2: PDF estático subido en Firebase Storage
    if (!item.product.digitalFileUrl) {
      return NextResponse.json(
        { error: "Este producto no tiene un archivo PDF descargable." },
        { status: 404 }
      );
    }

    const upstream = await fetch(item.product.digitalFileUrl, {
      cache: "no-store",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "No se pudo recuperar el archivo PDF desde el almacenamiento." },
        { status: 502 }
      );
    }

    const fileBuffer = await upstream.arrayBuffer();
    const filename = sanitizePdfFilename(
      item.product.digitalFileName,
      item.product.name
    );

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(fileBuffer.byteLength),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error descargando el archivo PDF.",
      },
      { status: 500 }
    );
  }
}
