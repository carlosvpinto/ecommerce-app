import type { NextRequest } from "next/server";

/**
 * Resuelve la URL pública de la aplicación de forma automática:
 * - En desarrollo local siempre usa el host real de la petición (ej. http://localhost:3000)
 *   para no redirigir pruebas locales hacia Render por error.
 * - En producción prioriza NEXT_PUBLIC_APP_URL y cabeceras x-forwarded-* de Render.
 */
export function getAppOrigin(req: NextRequest): string {
  const isProd = process.env.NODE_ENV === "production";

  if (isProd) {
    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (configured) {
      return configured.replace(/\/+$/, "");
    }
  }

  const forwardedHost = req.headers.get("x-forwarded-host");
  const forwardedProto =
    req.headers.get("x-forwarded-proto") || (isProd ? "https" : "http");
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`.replace(/\/+$/, "");
  }

  return req.nextUrl.origin.replace(/\/+$/, "");
}
