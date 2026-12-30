import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/auth/admin-guard";

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  price: z.coerce.number().positive().optional(),
  stock: z.coerce.number().int().min(0).optional(),
  imageUrl: z.string().url().optional().or(z.literal("")),
  images: z.array(z.string().url()).max(3).optional(),
  isDigital: z.boolean().optional(),
  digitalType: z.enum(["STATIC_PDF", "ZODIAC_PDF"]).optional(),
  digitalFileUrl: z.string().url().nullable().optional().or(z.literal("")),
  digitalFileName: z.string().max(255).nullable().optional().or(z.literal("")),
  active: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    }

    const updateData: Record<string, unknown> = { ...parsed.data };

    if (parsed.data.images !== undefined) {
      const cleanImages = parsed.data.images.filter(Boolean).slice(0, 3);
      updateData.images = cleanImages;
      updateData.imageUrl = cleanImages[0] || null;
    }

    if (parsed.data.isDigital === false) {
      updateData.digitalType = "STATIC_PDF";
      updateData.digitalFileUrl = null;
      updateData.digitalFileName = null;
    } else if (parsed.data.isDigital === true) {
      const existing = await db.product.findUnique({
        where: { id },
        select: { digitalFileUrl: true, digitalType: true },
      });
      const nextDigitalType =
        parsed.data.digitalType ?? existing?.digitalType ?? "STATIC_PDF";
      updateData.digitalType = nextDigitalType;

      if (nextDigitalType === "ZODIAC_PDF") {
        updateData.digitalFileUrl = null;
        updateData.digitalFileName = "Pronostico_Zodiacal_Personalizado.pdf";
      } else {
        const nextFileUrl =
          parsed.data.digitalFileUrl !== undefined
            ? parsed.data.digitalFileUrl || null
            : existing?.digitalFileUrl || null;
        if (!nextFileUrl) {
          return NextResponse.json(
            { error: "Debes subir un archivo PDF para un producto digital." },
            { status: 400 }
          );
        }
        updateData.digitalFileUrl = nextFileUrl;
        if (parsed.data.digitalFileName !== undefined) {
          updateData.digitalFileName = parsed.data.digitalFileName || null;
        }
      }
    }

    const updated = await db.product.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ ...updated, price: Number(updated.price) });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error actualizando";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const { id } = await params;
    await db.product.delete({ where: { id } });

    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json(
      { error: "No se puede eliminar un producto que ya tiene órdenes asociadas. Desactívalo en su lugar." },
      { status: 400 }
    );
  }
}
