import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";

const PAID_STATUSES = new Set(["PAID", "SHIPPED", "DELIVERED"]);

function sanitizePdfFilename(rawName: string | null | undefined, fallbackName: string): string {
  const base = (rawName || fallbackName || "producto-digital")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .trim();

  const ensured = base.length > 0 ? base : "producto-digital";
  return ensured.toLowerCase().endsWith(".pdf") ? ensured : `${ensured}.pdf`;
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
    if (!item || !item.product.isDigital || !item.product.digitalFileUrl) {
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
