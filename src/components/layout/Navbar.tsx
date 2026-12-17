"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { ShoppingCart, LogIn, LogOut, ShieldCheck } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import { loginWithGoogle, logoutUser } from "@/modules/auth/auth.service";
import { useCartStore } from "@/modules/cart/cart.store";

export function Navbar() {
  const [user, setUser] = useState<User | null>(null);
  const [mounted, setMounted] = useState(false);
  const [bump, setBump] = useState(false);
  const totalItems = useCartStore((state) => state.totalItems());

  useEffect(() => {
    setMounted(true);
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // Rebote visual del carrito cuando cambia la cantidad de productos
  useEffect(() => {
    if (!mounted || totalItems === 0) return;
    setBump(true);
    const timer = setTimeout(() => setBump(false), 450);
    return () => clearTimeout(timer);
  }, [totalItems, mounted]);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/95 backdrop-blur-md shadow-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link
          href="/"
          className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </span>
          MiTienda
        </Link>

        <div className="flex items-center gap-3">
          <Link
            id="navbar-cart-button"
            href="/checkout"
            className={`relative flex items-center gap-2 rounded-full border bg-white px-4 py-1.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-emerald-500 hover:text-emerald-700 ${
              bump
                ? "animate-cart-bump border-emerald-500 ring-2 ring-emerald-200"
                : "border-slate-200"
            }`}
          >
            <ShoppingCart className="h-4 w-4 text-emerald-600" />
            <span>Carrito</span>
            {mounted && totalItems > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-[11px] font-bold text-white">
                {totalItems}
              </span>
            )}
          </Link>

          <Link
            href="/orders"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
          >
            Mis Compras
          </Link>

          {user ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-sm font-medium text-slate-600 sm:inline">
                {user.displayName || user.email}
              </span>
              <button
                onClick={logoutUser}
                className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-200"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </div>
          ) : (
            <button
              onClick={loginWithGoogle}
              className="flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-600"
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
