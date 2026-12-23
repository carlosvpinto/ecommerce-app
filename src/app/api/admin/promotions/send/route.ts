import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/auth/admin-guard";
import { sendPromotionalEmail } from "@/lib/email";
import { getAppOrigin } from "@/lib/url";

const PAID_STATUSES = ["PAID", "SHIPPED", "DELIVERED"] as const;

const sendPromoSchema = z.object({
  subject: z.string().min(3, "Escribe un asunto de al menos 3 caracteres").max(140),
  headline: z.string().max(160).optional().default(""),
  message: z.string().min(10, "El mensaje debe tener al menos 10 caracteres").max(4000),
  ctaLabel: z.string().max(60).optional().default(""),
  ctaUrl: z.string().url("URL de botón inválida").optional().or(z.literal("")),
  audience: z.enum(["ALL", "BUYERS", "NON_BUYERS", "SELECTED"]).default("ALL"),
  userIds: z.array(z.string()).optional().default([]),
});

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = sendPromoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos de promoción inválidos" },
        { status: 400 }
      );
    }

    const { subject, headline, message, ctaLabel, ctaUrl, audience, userIds } =
      parsed.data;

    if (audience === "SELECTED" && userIds.length === 0) {
      return NextResponse.json(
        { error: "Selecciona al menos un usuario de la tabla para enviar la promoción." },
        { status: 400 }
      );
    }

    const allEligible = await db.user.findMany({
      where: {
        marketingOptIn: true,
        ...(audience === "SELECTED" ? { id: { in: userIds } } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        orders: {
          where: { status: { in: [...PAID_STATUSES] } },
          select: { id: true },
        },
      },
    });

    const recipients = allEligible.filter((u) => {
      if (!u.email) return false;
      if (audience === "BUYERS") return u.orders.length > 0;
      if (audience === "NON_BUYERS") return u.orders.length === 0;
      return true;
    });

    if (recipients.length === 0) {
      return NextResponse.json(
        { error: "No hay usuarios elegibles (suscritos) para la audiencia seleccionada." },
        { status: 400 }
      );
    }

    const resolvedCtaUrl = ctaUrl || getAppOrigin(req);
    const resolvedCtaLabel = ctaLabel?.trim() || "Visitar la tienda";

    let sentCount = 0;
    let failedCount = 0;

    // Envío en lotes de 5 para evitar bloqueos de SMTP
    const BATCH_SIZE = 5;
    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const batch = recipients.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map((user) =>
          sendPromotionalEmail({
            toEmail: user.email,
            customerName: user.name || "Cliente",
            subject,
            headline: headline || subject,
            message,
            ctaLabel: resolvedCtaLabel,
            ctaUrl: resolvedCtaUrl,
          })
        )
      );

      for (const r of results) {
        if (r.status === "fulfilled") {
          sentCount++;
        } else {
          failedCount++;
          console.error("Error enviando promoción:", r.reason);
        }
      }
    }

    const campaign = await db.promotionCampaign.create({
      data: {
        subject,
        message,
        audience,
        recipientCount: recipients.length,
        sentCount,
        failedCount,
      },
    });

    return NextResponse.json({
      campaign: {
        ...campaign,
        createdAt: campaign.createdAt.toISOString(),
      },
      recipientCount: recipients.length,
      sentCount,
      failedCount,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error enviando la promoción.",
      },
      { status: 500 }
    );
  }
}
