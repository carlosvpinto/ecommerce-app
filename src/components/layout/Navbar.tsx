"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import {
  ShoppingCart,
  LogIn,
  LogOut,
  ShieldCheck,
  PackageCheck,
} from "lucide-react";
import { auth } from "@/lib/firebase/client";
import {
  ensureServerSession,
  loginWithGoogle,
  logoutUser,
} from "@/modules/auth/auth.service";
import { useCartStore } from "@/modules/cart/cart.store";

export function Navbar() {
  const [user, setUser] = useState<User | null>(null);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [bump, setBump] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const totalItems = useCartStore((state) => state.totalItems());

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        void ensureServerSession(currentUser);
      } else {
        setMobileMenuOpen(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Rebote visual del carrito cuando cambia la cantidad de productos
  useEffect(() => {
    if (!mounted || totalItems === 0) return;
    const startTimer = setTimeout(() => setBump(true), 0);
    const endTimer = setTimeout(() => setBump(false), 450);
    return () => {
      clearTimeout(startTimer);
      clearTimeout(endTimer);
    };
  }, [totalItems, mounted]);

  const userInitial =
    (user?.displayName?.[0] || user?.email?.[0] || "U").toUpperCase();

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/90 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,23,42,0.04)]">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-4">
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-slate-950 sm:gap-2.5 sm:text-xl"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-slate-950 via-indigo-950 to-indigo-700 text-emerald-400 shadow-sm transition-transform duration-200 group-hover:scale-105 sm:h-9 sm:w-9">
            <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          <span>
            Mi<span className="text-indigo-600">Tienda</span>
          </span>
          {process.env.NODE_ENV !== "production" &&
            process.env.NEXT_PUBLIC_DB_TARGET === "prod" && (
              <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                BD Render
              </span>
            )}
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {/* Carrito */}
          <Link
            id="navbar-cart-button"
            href="/checkout"
            aria-label="Ir al carrito"
            className={`relative flex h-9 items-center gap-1.5 rounded-full border bg-white px-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-emerald-500 hover:bg-emerald-50/40 hover:text-emerald-700 sm:gap-2 sm:px-4 ${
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

          {/* Mis Compras */}
          <Link
            href="/orders"
            aria-label="Mis Compras"
            className="flex h-9 items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700 sm:px-3.5 sm:text-sm sm:font-medium"
          >
            <PackageCheck className="h-4 w-4 text-indigo-600 sm:hidden" />
            <span className="hidden min-[400px]:inline sm:hidden">Compras</span>
            <span className="hidden sm:inline">Mis Compras</span>
          </Link>

          {user ? (
            <div className="relative flex items-center gap-1.5 sm:gap-2.5">
              {/* Desktop: chip con nombre + botón salir */}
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
                aria-label="Cerrar sesión"
                className="hidden h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 sm:flex"
              >
                <LogOut className="h-4 w-4" />
                <span>Salir</span>
              </button>

              {/* Móvil: botón de avatar que despliega menú limpio */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label="Menú de cuenta"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white shadow-sm ring-2 ring-white sm:hidden"
              >
                {userInitial}
              </button>

              {mobileMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 sm:hidden"
                    onClick={() => setMobileMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-11 z-50 w-56 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl sm:hidden">
                    <div className="border-b border-slate-100 pb-2.5">
                      <p className="truncate text-xs font-bold text-slate-900">
                        {user.displayName || "Mi cuenta"}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {user.email}
                      </p>
                    </div>
                    <div className="mt-2 space-y-1">
                      <Link
                        href="/orders"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <PackageCheck className="h-4 w-4 text-indigo-600" />
                        Mis Compras
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          void logoutUser();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button
              onClick={loginWithGoogle}
              className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-950 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-600 sm:gap-2 sm:px-4 sm:text-sm"
            >
              <LogIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
