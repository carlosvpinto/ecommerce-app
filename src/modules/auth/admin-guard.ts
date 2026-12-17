import { getAuthenticatedUser } from "./server-session";

export async function requireAdmin() {
  const user = await getAuthenticatedUser();
  if (!user) return null;

  const allowedEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (!allowedEmails.includes(user.email.toLowerCase())) {
    return null;
  }

  return user;
}
