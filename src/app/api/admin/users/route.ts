import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/modules/auth/admin-guard";

const PAID_STATUSES = new Set(["PAID", "SHIPPED", "DELIVERED"]);

const patchUserSchema = z.object({
  userId: z.string().min(1),
  marketingOptIn: z.boolean(),
});

export async function GET() {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const [users, campaigns] = await Promise.all([
      db.user.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          orders: {
            select: {
              id: true,
              status: true,
              totalAmount: true,
              createdAt: true,
            },
          },
        },
      }),
      db.promotionCampaign.findMany({
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
    ]);

    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    let newLast7Days = 0;
    let activeLast30Days = 0;
    let buyersCount = 0;
    let optInCount = 0;

    const formattedUsers = users.map((u) => {
      const paidOrders = u.orders.filter((o) => PAID_STATUSES.has(o.status));
      const totalSpent = paidOrders.reduce(
        (sum, o) => sum + Number(o.totalAmount),
        0
      );

      if (u.createdAt.getTime() >= sevenDaysAgo) newLast7Days++;
      const lastActivity = u.lastLoginAt ?? u.createdAt;
      if (lastActivity.getTime() >= thirtyDaysAgo) activeLast30Days++;
      if (paidOrders.length > 0) buyersCount++;
      if (u.marketingOptIn) optInCount++;

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        photoUrl: u.photoUrl,
        phone: u.shippingPhone,
        city: u.shippingCity,
        state: u.shippingState,
        marketingOptIn: u.marketingOptIn,
        loginCount: u.loginCount,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
        createdAt: u.createdAt.toISOString(),
        ordersCount: paidOrders.length,
        totalSpent,
      };
    });

    return NextResponse.json({
      stats: {
        totalUsers: users.length,
        newLast7Days,
        activeLast30Days,
        buyersCount,
        optInCount,
      },
      users: formattedUsers,
      campaigns: campaigns.map((c) => ({
        id: c.id,
        subject: c.subject,
        message: c.message,
        audience: c.audience,
        recipientCount: c.recipientCount,
        sentCount: c.sentCount,
        failedCount: c.failedCount,
        createdAt: c.createdAt.toISOString(),
      })),
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error cargando usuarios registrados.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const body = await req.json();
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
    }

    const updated = await db.user.update({
      where: { id: parsed.data.userId },
      data: { marketingOptIn: parsed.data.marketingOptIn },
      select: { id: true, marketingOptIn: true },
    });

    return NextResponse.json(updated);
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error actualizando preferencias del usuario.",
      },
      { status: 500 }
    );
  }
}
