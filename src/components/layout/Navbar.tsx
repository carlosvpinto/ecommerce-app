"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { ShoppingCart, LogIn, LogOut, ShieldCheck, PackageCheck } from "lucide-react";
import { auth } from "@/lib/firebase/client";
import {
  ensureServerSession,
  loginWithGoogle,
  logoutUser,
} from "@/modules/auth/auth.service";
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
      if (currentUser) {
        void ensureServerSession(currentUser);
      }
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

  const userInitial =
    (user?.displayName?.[0] || user?.email?.[0] || "U").toUpperCase();

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,23,42,0.04)]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-950"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-700 text-emerald-400 shadow-sm transition-transform duration-200 group-hover:scale-105">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span>
            Mi<span className="text-indigo-600">Tienda</span>
          </span>
        </Link>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            id="navbar-cart-button"
            href="/checkout"
            className={`relative flex items-center gap-2 rounded-full border bg-white px-4 py-1.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-emerald-500 hover:bg-emerald-50/40 hover:text-emerald-700 ${
              bump
                ? "animate-cart-bump border-emerald-500 ring-4 ring-emerald-500/15"
                : "border-slate-200/90"
            }`}
          >
            <ShoppingCart className="h-4 w-4 text-emerald-600" />
            <span className="hidden sm:inline">Carrito</span>
            {mounted && totalItems > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-1.5 text-[11px] font-bold text-white shadow-sm">
                {totalItems}
              </span>
            )}
          </Link>

          <Link
            href="/orders"
            className="flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700"
          >
            <PackageCheck className="h-4 w-4 text-indigo-600 sm:hidden" />
            <span>Mis Compras</span>
          </Link>

          {user ? (
            <div className="flex items-center gap-2.5">
              <div className="hidden items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50/80 py-1 pl-1.5 pr-3 sm:flex">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white">
                  {userInitial}
                </span>
                <span className="max-w-[140px] truncate text-xs font-semibold text-slate-700">
                  {user.displayName || user.email}
                </span>
              </div>
              <button
                onClick={logoutUser}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          ) : (
            <button
              onClick={loginWithGoogle}
              className="flex items-center gap-2 rounded-full bg-slate-950 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-600"
            >
              <LogIn className="h-4 w-4" />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}