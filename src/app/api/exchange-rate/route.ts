import { NextResponse } from "next/server";
import { getUsdToVesRate } from "@/modules/payments/exchange-rate";

export async function GET() {
  try {
    const data = await getUsdToVesRate();
    return NextResponse.json({
      rate: data.rate,
      updatedAt: data.updatedAt,
      currency: "VES",
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error obteniendo tasa" },
      { status: 500 }
    );
  }
}
