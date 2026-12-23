import type { NextRequest } from "next/server";

/**
 * Resuelve la URL pública de la aplicación de forma segura detrás de proxies
 * como Render (priorizando NEXT_PUBLIC_APP_URL y cabeceras x-forwarded-*).
 */
export function getAppOrigin(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto = req.headers.get("x-forwarded-proto") || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`.replace(/\/+$/, "");
  }

  return req.nextUrl.origin.replace(/\/+$/, "");
}
