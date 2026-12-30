"use client";

import { useRef, useState } from "react";
import { formatUsd, formatVes } from "@/lib/format";
import {
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  FileText,
  Sparkles,
} from "lucide-react";
import { useCartStore } from "@/modules/cart/cart.store";
import { flyToCart } from "@/lib/flyToCart";
import { useExchangeRate } from "@/lib/useExchangeRate";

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
    isDigital?: boolean;
    digitalType?: string;
  };
}

export function ProductCard({ product }: ProductProps) {
  const addItem = useCartStore((state) => state.addItem);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [added, setAdded] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const exchangeRate = useExchangeRate();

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

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!hasMultiple) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!hasMultiple || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 35) return;
    if (delta < 0) {
      setCurrentIndex((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
    } else {
      setCurrentIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
    }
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
      isDigital: Boolean(product.isDigital),
    });

    // 3. Feedback visual en el botón
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  return (
    <div className="product-card-hover flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:p-4">
      <div>
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="group relative mb-3.5 flex h-48 select-none items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-gradient-to-b from-slate-50 to-slate-100/70 p-3 text-slate-400 sm:mb-4 sm:h-56"
        >
          {/* Etiqueta de tipo digital o stock */}
          {product.isDigital && product.digitalType === "ZODIAC_PDF" ? (
            <span className="absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50/95 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 backdrop-blur-sm">
              <Sparkles className="h-3 w-3" />
              Digital Personalizado
            </span>
          ) : product.isDigital ? (
            <span className="absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50/95 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 backdrop-blur-sm">
              <FileText className="h-3 w-3" />
              Producto Digital
            </span>
          ) : product.stock <= 0 ? (
            <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-slate-900/85 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              Agotado
            </span>
          ) : (
            product.stock <= 5 && (
              <span className="absolute left-2.5 top-2.5 z-10 rounded-full border border-amber-200 bg-amber-50/95 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 backdrop-blur-sm">
                Últimas {product.stock} uds.
              </span>
            )
          )}

          {gallery.length > 0 ? (
            <>
              <img
                src={gallery[currentIndex]}
                alt={`${product.name} - imagen ${currentIndex + 1}`}
                className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
              />

              {hasMultiple && (
                <>
                  <button
                    type="button"
                    onClick={prevSlide}
                    aria-label="Imagen anterior"
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full border border-slate-200/80 bg-white/90 p-2 text-slate-800 opacity-95 shadow-sm backdrop-blur-sm transition hover:bg-white sm:p-1.5 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextSlide}
                    aria-label="Siguiente imagen"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full border border-slate-200/80 bg-white/90 p-2 text-slate-800 opacity-95 shadow-sm backdrop-blur-sm transition hover:bg-white sm:p-1.5 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>

                  {/* Puntos indicadores */}
                  <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-slate-950/50 px-2.5 py-1 backdrop-blur-sm">
                    {gallery.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setCurrentIndex(idx)}
                        aria-label={`Ver foto ${idx + 1}`}
                        className={`h-1.5 rounded-full transition-all ${
                          idx === currentIndex ? "w-4 bg-white" : "w-1.5 bg-white/55"
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-slate-300">
              <ImageOff className="h-7 w-7" />
              <span className="text-xs font-medium text-slate-400">Sin imagen</span>
            </div>
          )}
        </div>

        <h3 className="text-base font-semibold tracking-tight text-slate-950 sm:text-lg">
          {product.name}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 sm:text-sm">
          {product.description || "Producto disponible en tienda"}
        </p>
      </div>

      <div className="mt-4 flex items-end justify-between gap-2 border-t border-slate-100 pt-3.5 sm:items-center sm:pt-4">
        <div className="min-w-0">
          <span className="block text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
            {formatUsd(product.price)}
          </span>
          {exchangeRate && (
            <span className="mt-0.5 inline-block max-w-full truncate rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 sm:text-xs">
              {formatVes(product.price * exchangeRate)}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!product.isDigital && product.stock <= 0}
          onClick={handleAdd}
          className={`flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 sm:px-4 sm:py-2.5 sm:text-sm ${
            added
              ? "bg-emerald-600 shadow-emerald-600/20"
              : "bg-slate-950 hover:bg-indigo-600 hover:shadow-indigo-600/20"
          }`}
        >
          {!product.isDigital && product.stock <= 0 ? (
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