export interface ExchangeRateResult {
  rate: number;
  updatedAt: string;
  source: string;
}

let cachedRate: { data: ExchangeRateResult; expiresAt: number } | null = null;
const CACHE_MS = 10 * 60 * 1000; // 10 minutos

export async function getUsdToVesRate(): Promise<ExchangeRateResult> {
  if (cachedRate && Date.now() < cachedRate.expiresAt) {
    return cachedRate.data;
  }

  const apiUrl =
    process.env.EXCHANGE_RATE_API_URL ||
    "https://api.dolaraldiavzla.com/api/v1/tipo-cambio";
  const token = process.env.EXCHANGE_RATE_API_TOKEN || "";

  try {
    const res = await fetch(apiUrl, {
      cache: "no-store",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    const rawRate = json?.monitors?.usd?.price;
    const rate = Number(rawRate);

    if (!rate || Number.isNaN(rate) || rate <= 0) {
      throw new Error("La API no devolvió un valor válido en monitors.usd.price");
    }

    const result: ExchangeRateResult = {
      rate: Number(rate.toFixed(4)),
      updatedAt:
        json?.monitors?.usd?.last_update || new Date().toISOString(),
      source: "dolaraldiavzla",
    };

    cachedRate = { data: result, expiresAt: Date.now() + CACHE_MS };
    return result;
  } catch (error: unknown) {
    const fallback = Number(process.env.EXCHANGE_RATE_VES);
    if (fallback && fallback > 0) {
      return {
        rate: fallback,
        updatedAt: new Date().toISOString(),
        source: "fallback-env",
      };
    }

    throw new Error(
      error instanceof Error
        ? `Error obteniendo tasa BCV: ${error.message}`
        : "Error obteniendo tasa BCV"
    );
  }
}
