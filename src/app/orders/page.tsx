"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { formatUsd, formatVes } from "@/lib/format";
import { useCartStore } from "@/modules/cart/cart.store";
import {
  Package,
  ArrowLeft,
  CreditCard,
  Building2,
  CheckCircle2,
  Clock,
  XCircle,
  ShoppingBag,
} from "lucide-react";

interface OrderItemDTO {
  id: string;
  quantity: number;
  unitPrice: number;
  productName: string;
  productImage: string | null;
}

interface OrderDTO {
  id: string;
  status: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
  items: OrderItemDTO[];
  transaction: {
    provider: string;
    externalRef: string | null;
    status: string;
  } | null;
}

const STATUS_BADGE: Record<
  string,
  { label: string; className: string; icon: React.ReactNode }
> = {
  PAID: {
    label: "Pagado",
    className: "bg-emerald-100 text-emerald-700",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  PENDING: {
    label: "Pendiente",
    className: "bg-amber-100 text-amber-700",
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  CANCELLED: {
    label: "Cancelado",
    className: "bg-red-100 text-red-700",
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
};

const PROVIDER_LABEL: Record<string, string> = {
  MERCANTIL_PM: "Pago Móvil (Mercantil)",
  BANK_API: "Pago Móvil",
  STRIPE: "Tarjeta (Stripe)",
};

function OrdersContent() {
  const searchParams = useSearchParams();
  const clearCart = useCartStore((state) => state.clearCart);

  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [showSuccessBanner, setShowSuccessBanner] = useState(false);

  useEffect(() => {
    const isSuccess =
      searchParams.get("stripe") === "success" ||
      searchParams.get("status") === "success";

    if (isSuccess) {
      setShowSuccessBanner(true);
      clearCart();
    }
  }, [searchParams, clearCart]);

  useEffect(() => {
    fetch("/api/exchange-rate")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rate) setExchangeRate(data.rate);
      })
      .catch(() => {});

    fetch("/api/orders")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error cargando órdenes");
        setOrders(data.orders || []);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Error inesperado");
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mis Compras</h1>
          <p className="text-sm text-slate-500">
            Historial de tus pedidos y comprobantes de pago.
          </p>
        </div>
        <Link
          href="/"
          className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la tienda
        </Link>
      </div>

      {showSuccessBanner && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 shadow-sm">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold">¡Compra realizada con éxito!</p>
            <p className="text-sm text-emerald-700">
              Tu pago fue procesado correctamente. Hemos enviado el comprobante a tu correo electrónico.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500">
          Cargando tus compras...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="mb-3 text-sm font-medium text-red-700">{error}</p>
          <Link
            href="/"
            className="inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Ir al inicio
          </Link>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-xl border bg-white p-12 text-center shadow-sm">
          <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <h2 className="text-lg font-semibold text-slate-800">
            Aún no tienes compras
          </h2>
          <p className="mt-1 mb-5 text-sm text-slate-500">
            Cuando realices un pedido, aparecerá listado aquí con su estado y referencia.
          </p>
          <Link
            href="/"
            className="inline-block rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            Explorar catálogo
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const badge = STATUS_BADGE[order.status] || {
              label: order.status,
              className: "bg-slate-100 text-slate-700",
              icon: <Package className="h-3.5 w-3.5" />,
            };
            const isStripe = order.transaction?.provider === "STRIPE";
            const formattedDate = new Date(order.createdAt).toLocaleDateString(
              "es-VE",
              {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }
            );

            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-xl border bg-white shadow-sm"
              >
                {/* Cabecera de la orden */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-slate-50 px-5 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4 text-slate-600">
                    <div>
                      <span className="block font-semibold uppercase text-slate-400">
                        Orden
                      </span>
                      <span className="font-mono font-bold text-slate-800">
                        #{order.id.slice(-8)}
                      </span>
                    </div>
                    <div>
                      <span className="block font-semibold uppercase text-slate-400">
                        Fecha
                      </span>
                      <span className="text-slate-700">{formattedDate}</span>
                    </div>
                    {order.transaction && (
                      <div>
                        <span className="block font-semibold uppercase text-slate-400">
                          Método
                        </span>
                        <span className="flex items-center gap-1 font-medium text-slate-700">
                          {isStripe ? (
                            <CreditCard className="h-3.5 w-3.5" />
                          ) : (
                            <Building2 className="h-3.5 w-3.5" />
                          )}
                          {PROVIDER_LABEL[order.transaction.provider] ||
                            order.transaction.provider}
                        </span>
                      </div>
                    )}
                    {order.transaction?.externalRef && (
                      <div>
                        <span className="block font-semibold uppercase text-slate-400">
                          Referencia
                        </span>
                        <span className="font-mono font-semibold text-slate-800">
                          {order.transaction.externalRef}
                        </span>
                      </div>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-bold ${badge.className}`}
                  >
                    {badge.icon}
                    {badge.label}
                  </span>
                </div>

                {/* Productos */}
                <div className="divide-y px-5">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-slate-100">
                          {item.productImage ? (
                            <img
                              src={item.productImage}
                              alt={item.productName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Package className="h-5 w-5 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">
                            {item.productName}
                          </p>
                          <p className="text-xs text-slate-500">
                            Cantidad: {item.quantity} × {formatUsd(item.unitPrice)}
                          </p>
                        </div>
                      </div>

                      <p className="font-semibold text-slate-800">
                        {formatUsd(item.unitPrice * item.quantity)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="flex items-center justify-between border-t bg-slate-50/60 px-5 py-3">
                  <span className="text-sm font-medium text-slate-600">
                    Total pagado
                  </span>
                  <div className="text-right">
                    <span className="block text-base font-bold text-slate-900">
                      {formatUsd(order.totalAmount)}
                    </span>
                    {exchangeRate && (
                      <span className="block text-xs text-slate-500">
                        {formatVes(order.totalAmount * exchangeRate)} aprox.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default function OrdersPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <Suspense
        fallback={
          <main className="mx-auto max-w-4xl px-4 py-10">
            <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500">
              Cargando tus compras...
            </div>
          </main>
        }
      >
        <OrdersContent />
      </Suspense>
    </div>
  );
}
