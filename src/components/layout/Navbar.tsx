"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { ShoppingCart, LogIn, LogOut } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import { loginWithGoogle, logoutUser } from "@/modules/auth/auth.service";
import { useCartStore } from "@/modules/cart/cart.store";

export function Navbar() {
  const [user, setUser] = useState<User | null>(null);
  const [mounted, setMounted] = useState(false);
  const totalItems = useCartStore((state) => state.totalItems());

  useEffect(() => {
    setMounted(true);
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="text-xl font-bold tracking-tight text-slate-900">
          MiTienda
        </Link>

        <div className="flex items-center gap-4">
          <Link
            href="/checkout"
            className="relative flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>Carrito</span>
            {mounted && totalItems > 0 && (
              <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs text-white">
                {totalItems}
              </span>
            )}
          </Link>

            <Link
            href="/orders"
            className="rounded-lg border px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
            Mis Compras
            </Link>

          {user ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-sm text-slate-600 sm:inline">
                {user.displayName || user.email}
              </span>
              <button
                onClick={logoutUser}
                className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </div>
          ) : (
            <button
              onClick={loginWithGoogle}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4" />
              Entrar con Google
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
