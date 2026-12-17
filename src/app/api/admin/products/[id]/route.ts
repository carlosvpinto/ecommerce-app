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
