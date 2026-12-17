import { GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { logEvent } from "firebase/analytics";
import { auth, initAnalytics } from "@/lib/firebase/client";

const googleProvider = new GoogleAuthProvider();

export async function loginWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const idToken = await result.user.getIdToken();

    const response = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });

    if (!response.ok) {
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
  await signOut(auth);
  await fetch("/api/auth/session", { method: "DELETE" });
}
