import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { db } from "@/lib/db";
import { getAuthenticatedUser } from "@/modules/auth/server-session";

const SESSION_COOKIE_NAME = "__session";
const EXPIRES_IN_MS = 60 * 60 * 24 * 5 * 1000; // 5 días

const ACCESS_TOUCH_INTERVAL_MS = 30 * 60 * 1000; // 30 minutos

export async function GET() {
  const user = await getAuthenticatedUser();
  if (user) {
    const now = new Date();
    const shouldTouch =
      !user.lastLoginAt ||
      now.getTime() - user.lastLoginAt.getTime() > ACCESS_TOUCH_INTERVAL_MS;

    if (shouldTouch) {
      await db.user
        .update({
          where: { id: user.id },
          data: {
            lastLoginAt: now,
            loginCount: { increment: 1 },
          },
        })
        .catch(() => {});
    }
  }
  return NextResponse.json({ authenticated: Boolean(user) }, { status: 200 });
}

export async function POST(req: NextRequest) {
  try {
    const { idToken } = await req.json();
    if (!idToken) {
      return NextResponse.json({ error: "Token requerido" }, { status: 400 });
    }

    // 1. Verificar token con Firebase Admin
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const { uid, email, name, picture } = decodedToken;

    if (!email) {
      return NextResponse.json({ error: "El usuario no tiene email" }, { status: 400 });
    }

    // 2. Crear o actualizar usuario en PostgreSQL y registrar acceso
    const now = new Date();
    const user = await db.user.upsert({
      where: { firebaseUid: uid },
      update: {
        email,
        name: name ?? null,
        photoUrl: picture ?? null,
        lastLoginAt: now,
        loginCount: { increment: 1 },
      },
      create: {
        firebaseUid: uid,
        email,
        name: name ?? null,
        photoUrl: picture ?? null,
        lastLoginAt: now,
        loginCount: 1,
        marketingOptIn: true,
      },
    });

    // 3. Crear cookie de sesión segura
    const sessionCookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: EXPIRES_IN_MS,
    });

    const response = NextResponse.json({ user }, { status: 200 });
    response.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
      maxAge: EXPIRES_IN_MS / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax",
    });

    return response;
  } catch (error) {
    console.error("Error creando sesión:", error);
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ status: "logged_out" }, { status: 200 });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
