import { getAuthenticatedUser } from "./server-session";

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.ADMIN_EMAILS || "";
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return allowed.includes(email.trim().toLowerCase());
}

export async function requireAdmin() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return { ok: false as const, status: 401, error: "Debes iniciar sesión" };
  }
  if (!isAdminEmail(user.email)) {
    return { ok: false as const, status: 403, error: "Acceso denegado" };
  }
  return { ok: true as const, user };
}
