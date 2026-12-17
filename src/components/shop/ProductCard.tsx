"use client";

import { useState, useEffect } from "react";
import { formatUsd, formatVes } from "@/lib/format";
import { Plus, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useCartStore } from "@/modules/cart/cart.store";
import { flyToCart } from "@/lib/flyToCart";

interface ProductProps {
  product: {
    id: string;
    slug: string;
    name: string;
    description: string | null;
    price: number;
    stock: number;
    imageUrl: string | null;
    images?: string[];
  };
}

export function ProductCard({ product }: ProductProps) {
  const addItem = useCartStore((state) => state.addItem);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [added, setAdded] = useState(false);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/exchange-rate")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rate) setExchangeRate(data.rate);
      })
      .catch(() => {});
  }, []);

  const gallery =
    product.images && product.images.length > 0
      ? product.images
      : product.imageUrl
      ? [product.imageUrl]
      : [];

  const hasMultiple = gallery.length > 1;

  const prevSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
  };

  const nextSlide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
  };

  const handleAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    // 1. Lanzar la animación de la foto actual volando hacia el carrito
    flyToCart(e.currentTarget, gallery[currentIndex] || product.imageUrl);

    // 2. Agregar al carrito
    addItem({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      imageUrl: gallery[0] || product.imageUrl,
    });

    // 3. Feedback visual en el botón
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <div className="product-card-hover flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div>
        <div className="group relative mb-4 flex h-56 items-center justify-center overflow-hidden rounded-xl bg-slate-50/70 p-2 text-slate-400">
          {gallery.length > 0 ? (
            <>
              <img
                src={gallery[currentIndex]}
                alt={`${product.name} - imagen ${currentIndex + 1}`}
                className="h-full w-full object-contain transition-all duration-300"
              />

              {hasMultiple && (
                <>
                  <button
                    type="button"
                    onClick={prevSlide}
                    aria-label="Imagen anterior"
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-slate-800 opacity-0 shadow transition hover:bg-white group-hover:opacity-100"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextSlide}
                    aria-label="Siguiente imagen"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-slate-800 opacity-0 shadow transition hover:bg-white group-hover:opacity-100"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  {/* Puntos indicadores */}
                  <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/40 px-2 py-1">
                    {gallery.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        aria-label={`Ver foto ${idx + 1}`}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === currentIndex ? "w-4 bg-white" : "w-1.5 bg-white/60"
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <span className="text-sm">Sin imagen</span>
          )}
        </div>

        <h3 className="text-lg font-semibold text-slate-900">{product.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-slate-500">
          {product.description || "Producto disponible en tienda"}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
        <div>
          <span className="block text-lg font-bold text-slate-900">
            {formatUsd(product.price)}
          </span>
          {exchangeRate && (
            <span className="block text-xs font-medium text-emerald-700">
              {formatVes(product.price * exchangeRate)}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={product.stock <= 0}
          onClick={handleAdd}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-white transition active:scale-95 disabled:bg-slate-300 ${
            added
              ? "bg-emerald-600"
              : "bg-slate-900 hover:bg-emerald-600"
          }`}
        >
          {product.stock <= 0 ? (
            "Agotado"
          ) : added ? (
            <>
              <Check className="h-4 w-4" />
              ¡Agregado!
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              Agregar
            </>
          )}
        </button>
      </div>
    </div>
  );
}
