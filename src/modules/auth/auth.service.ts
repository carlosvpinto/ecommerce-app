import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { logEvent } from "firebase/analytics";
import { auth, initAnalytics } from "@/lib/firebase/client";

const googleProvider = new GoogleAuthProvider();

let syncedUid: string | null = null;
let syncPromise: Promise<boolean> | null = null;

async function postSessionCookie(user: User, forceRefreshToken = false): Promise<boolean> {
  const idToken = await user.getIdToken(forceRefreshToken);
  const response = await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });

  if (response.ok) {
    syncedUid = user.uid;
    return true;
  }

  return false;
}

/**
 * Garantiza que la cookie de sesión del servidor (__session) esté sincronizada
 * cuando Firebase Client ya tiene un usuario autenticado.
 */
export async function ensureServerSession(
  user: User | null,
  force = false
): Promise<boolean> {
  if (!user) return false;
  if (!force && syncedUid === user.uid) return true;
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    try {
      if (!force) {
        const statusRes = await fetch("/api/auth/session", {
          cache: "no-store",
        });
        if (statusRes.ok) {
          const data = await statusRes.json();
          if (data?.authenticated) {
            syncedUid = user.uid;
            return true;
          }
        }
      }

      return await postSessionCookie(user, true);
    } catch {
      return false;
    } finally {
      syncPromise = null;
    }
  })();

  return syncPromise;
}

export async function loginWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const created = await postSessionCookie(result.user, false);

    if (!created) {
      throw new Error("No se pudo crear la sesión en el servidor");
    }

    const analytics = await initAnalytics();
    if (analytics) {
      logEvent(analytics, "login", { method: "Google" });
    }

    return result.user;
  } catch (error: unknown) {
    // Si el usuario o el navegador cierra el popup, lo ignoramos limpiamente
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: string }).code === "auth/popup-closed-by-user"
    ) {
      return null;
    }
    throw error;
  }
}

export async function logoutUser() {
  syncedUid = null;
  await signOut(auth);
  await fetch("/api/auth/session", { method: "DELETE" });
}
