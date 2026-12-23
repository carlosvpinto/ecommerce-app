import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/auth/admin-guard";

const productSchema = z
  .object({
    name: z.string().min(2, "El nombre es muy corto"),
    description: z.string().optional(),
    price: z.coerce.number().positive("El precio debe ser mayor a 0"),
    stock: z.coerce.number().int().min(0, "El stock no puede ser negativo").default(999),
    imageUrl: z.string().url().optional().or(z.literal("")),
    images: z.array(z.string().url()).max(3, "Máximo 3 imágenes").optional().default([]),
    isDigital: z.boolean().optional().default(false),
    digitalFileUrl: z.string().url().nullable().optional().or(z.literal("")),
    digitalFileName: z.string().max(255).nullable().optional().or(z.literal("")),
    active: z.boolean().default(true),
  })
  .refine(
    (data) => !data.isDigital || Boolean(data.digitalFileUrl),
    {
      message: "Debes subir un archivo PDF para publicar un producto digital.",
      path: ["digitalFileUrl"],
    }
  );

function generateSlug(name: string) {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "") +
    "-" +
    Math.floor(1000 + Math.random() * 9000)
  );
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const products = await db.product.findMany({
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(
    products.map((p) => ({ ...p, price: Number(p.price) }))
  );
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = productSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos" },
        { status: 400 }
      );
    }

    const {
      name,
      description,
      price,
      stock,
      images,
      imageUrl,
      isDigital,
      digitalFileUrl,
      digitalFileName,
      active,
    } = parsed.data;
    const cleanImages = images.filter(Boolean).slice(0, 3);
    const coverImage = cleanImages[0] || imageUrl || null;

    const product = await db.product.create({
      data: {
        slug: generateSlug(name),
        name,
        description: description || null,
        price,
        stock: isDigital ? Math.max(stock, 999) : stock,
        imageUrl: coverImage,
        images: cleanImages.length > 0 ? cleanImages : coverImage ? [coverImage] : [],
        isDigital,
        digitalFileUrl: isDigital ? digitalFileUrl || null : null,
        digitalFileName: isDigital ? digitalFileName || null : null,
        active,
      },
    });

    return NextResponse.json(
      { ...product, price: Number(product.price) },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Error creando producto";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
