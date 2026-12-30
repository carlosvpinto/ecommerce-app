import { Suspense } from "react";
import { db } from "@/lib/db";
import { Navbar } from "@/components/layout/Navbar";
import { ProductCard } from "@/components/shop/ProductCard";
import { Sparkles, ShieldCheck, Zap } from "lucide-react";

async function ProductGrid() {
  const products = await db.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "desc" },
  });

  if (products.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-slate-500 shadow-sm">
        Aún no hay productos registrados en la base de datos. Agrega uno en la tabla{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-indigo-700">Product</code> desde
        pgAdmin o Prisma Studio.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
      {products.map((p) => (
        <ProductCard
          key={p.id}
          product={{
            id: p.id,
            slug: p.slug,
            name: p.name,
            description: p.description,
            price: Number(p.price),
            stock: p.stock,
            imageUrl: p.imageUrl,
            images: p.images,
            isDigital: p.isDigital,
            digitalType: p.digitalType,
          }}
        />
      ))}
    </div>
  );
}

function CatalogSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="animate-pulse rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4"
        >
          <div className="mb-4 h-48 rounded-xl bg-slate-100 sm:h-56" />
          <div className="h-5 w-2/3 rounded bg-slate-200" />
          <div className="mt-2 h-4 w-full rounded bg-slate-100" />
          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
            <div className="h-6 w-20 rounded bg-slate-200" />
            <div className="h-9 w-24 rounded-xl bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-50/70 via-slate-50 to-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-3 py-5 sm:px-4 sm:py-10">
        {/* Cabecera moderna del catálogo */}
        <section className="relative mb-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-5 text-white shadow-lg sm:mb-8 sm:rounded-3xl sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-emerald-500/15 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-4 sm:gap-6 md:flex-row md:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold text-indigo-200 sm:text-xs">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                Catálogo Oficial MiTienda
              </span>
              <h1 className="mt-2.5 text-xl font-bold leading-tight tracking-tight sm:mt-3 sm:text-3xl">
                Productos seleccionados para ti
              </h1>
              <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
                Precios en USD con conversión BCV en tiempo real. Paga al instante con Pago Móvil
                Mercantil o tarjeta internacional.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px] font-medium text-slate-200 sm:gap-2.5 sm:text-xs">
              <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2.5 py-1 backdrop-blur-sm sm:px-3 sm:py-1.5">
                <Zap className="h-3.5 w-3.5 text-emerald-400" />
                Verificación P2C inmediata
              </span>
              <span className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-2.5 py-1 backdrop-blur-sm sm:px-3 sm:py-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-300" />
                Checkout seguro Stripe
              </span>
            </div>
          </div>
        </section>

        <Suspense fallback={<CatalogSkeleton />}>
          <ProductGrid />
        </Suspense>
      </main>
    </div>
  );
}