import { Suspense } from "react";
import { db } from "@/lib/db";
import { Navbar } from "@/components/layout/Navbar";
import { ProductCard } from "@/components/shop/ProductCard";

async function ProductGrid() {
  const products = await db.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "desc" },
  });

  if (products.length === 0) {
    return (
      <div className="rounded-xl border bg-white p-8 text-center text-slate-500">
        Aún no hay productos registrados en la base de datos. Agrega uno en la tabla{" "}
        <code className="rounded bg-slate-100 px-1.5 py-0.5">Product</code> desde pgAdmin o Prisma Studio.
      </div>
    );
  }

  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((p) => (
        <ProductCard
          key={p.id}
          product={{
            ...p,
            price: Number(p.price),
          }}
        />
      ))}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="mb-6 text-2xl font-bold text-slate-900">Catálogo de Productos</h1>

        <Suspense
          fallback={
            <div className="rounded-xl border bg-white p-8 text-center text-slate-400">
              Cargando productos...
            </div>
          }
        >
          <ProductGrid />
        </Suspense>
      </main>
    </div>
  );
}
