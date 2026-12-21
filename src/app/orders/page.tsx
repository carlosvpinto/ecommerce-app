"use client";

import { Suspense, useEffect, useRef, useState } from "react";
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
  Truck,
  MapPin,
  Box,
  X,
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
  shippingStatus: string;
  carrier: string | null;
  trackingNumber: string | null;
  shippingAdminNote: string | null;
  shipping: {
    name: string | null;
    phone: string | null;
    state: string | null;
    city: string | null;
    address: string | null;
    notes: string | null;
  } | null;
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
    className: "border border-emerald-200 bg-emerald-50 text-emerald-700",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  SHIPPED: {
    label: "Enviado",
    className: "border border-indigo-200 bg-indigo-50 text-indigo-700",
    icon: <Truck className="h-3.5 w-3.5" />,
  },
  DELIVERED: {
    label: "Entregado",
    className: "border border-teal-200 bg-teal-50 text-teal-700",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  PENDING: {
    label: "Pendiente",
    className: "border border-amber-200 bg-amber-50 text-amber-700",
    icon: <Clock className="h-3.5 w-3.5" />,
  },
  CANCELLED: {
    label: "Cancelado",
    className: "border border-red-200 bg-red-50 text-red-700",
    icon: <XCircle className="h-3.5 w-3.5" />,
  },
};

const SHIPPING_STEPS = [
  { key: "PENDING", label: "Por preparar" },
  { key: "PREPARING", label: "Preparando" },
  { key: "SHIPPED", label: "Enviado" },
  { key: "DELIVERED", label: "Entregado" },
];

const PROVIDER_LABEL: Record<string, string> = {
  MERCANTIL_PM: "Pago Móvil (Mercantil)",
  BANK_API: "Pago Móvil",
  STRIPE: "Tarjeta (Stripe)",
};

function OrdersContent() {
  const searchParams = useSearchParams();
  const clearCart = useCartStore((state) => state.clearCart);
  const hasLoadedRef = useRef(false);

  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);
  const [bannerState, setBannerState] = useState<"none" | "success" | "pending">("none");

  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;

    const isStripeReturn =
      searchParams.get("stripe") === "success" ||
      searchParams.get("status") === "success";
    const returnedOrderId = searchParams.get("orderId");

    fetch("/api/exchange-rate")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rate) setExchangeRate(data.rate);
      })
      .catch(() => {});

    async function syncAndLoadOrders() {
      try {
        if (isStripeReturn && returnedOrderId) {
          await fetch("/api/payments/stripe/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId: returnedOrderId }),
          }).catch(() => {});
        }

        const res = await fetch("/api/orders");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error cargando órdenes");

        const loadedOrders: OrderDTO[] = data.orders || [];
        setOrders(loadedOrders);

        if (isStripeReturn) {
          if (returnedOrderId) {
            const target = loadedOrders.find((o) => o.id === returnedOrderId);
            if (target && ["PAID", "SHIPPED", "DELIVERED"].includes(target.status)) {
              setBannerState("success");
              clearCart();
              window.history.replaceState(null, "", "/orders");
            } else if (target && target.status === "PENDING") {
              setBannerState("pending");
            }
          } else {
            setBannerState("success");
            clearCart();
            window.history.replaceState(null, "", "/orders");
          }
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Error inesperado");
      } finally {
        setLoading(false);
      }
    }

    syncAndLoadOrders();
  }, [searchParams, clearCart]);

  // Ocultar automáticamente el banner de compra exitosa después de 8 segundos
  useEffect(() => {
    if (bannerState !== "success") return;
    const timer = setTimeout(() => {
      setBannerState("none");
    }, 8000);
    return () => clearTimeout(timer);
  }, [bannerState]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">Mis Compras</h1>
          <p className="text-sm text-slate-500">
            Historial de tus pedidos, seguimiento de envío y comprobantes.
          </p>
        </div>
        <Link
          href="/"
          className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-600 shadow-sm transition hover:border-indigo-200 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la tienda
        </Link>
      </div>

      {bannerState === "success" && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 text-emerald-950 shadow-sm">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">¡Compra realizada con éxito!</p>
              <p className="text-sm text-emerald-700">
                Tu pago fue procesado correctamente. Te notificaremos por correo cada avance de tu envío.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBannerState("none")}
            aria-label="Cerrar notificación"
            className="rounded-lg p-1 text-emerald-700/70 transition hover:bg-emerald-100 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {bannerState === "pending" && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-amber-950 shadow-sm">
          <div className="flex items-center gap-3">
            <Clock className="h-6 w-6 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Confirmación de pago pendiente</p>
              <p className="text-sm text-amber-800">
                Aún no recibimos la confirmación final de Stripe para esta orden. Si completaste el pago, recarga en unos segundos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBannerState("none")}
            aria-label="Cerrar notificación"
            className="rounded-lg p-1 text-amber-700/70 transition hover:bg-amber-100 hover:text-amber-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
          Cargando tus compras...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="mb-3 text-sm font-medium text-red-700">{error}</p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-600"
          >
            Ir al inicio
          </Link>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center shadow-sm">
          <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-indigo-300" />
          <h2 className="text-lg font-semibold text-slate-900">
            Aún no tienes compras
          </h2>
          <p className="mt-1 mb-5 text-sm text-slate-500">
            Cuando realices un pedido, aparecerá listado aquí con su estado y referencia.
          </p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600"
          >
            Explorar catálogo
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const badge = STATUS_BADGE[order.status] || {
              label: order.status,
              className: "border border-slate-200 bg-slate-100 text-slate-700",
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

            const stepIndex = SHIPPING_STEPS.findIndex(
              (s) => s.key === order.shippingStatus
            );
            const isCancelled =
              order.status === "CANCELLED" || order.shippingStatus === "CANCELLED";

            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition hover:border-indigo-200/80"
              >
                {/* Cabecera de la orden */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-3.5 text-xs">
                  <div className="flex flex-wrap items-center gap-4 text-slate-600">
                    <div>
                      <span className="block font-semibold uppercase text-slate-400">
                        Orden
                      </span>
                      <span className="font-mono font-bold text-slate-900">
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
                            <CreditCard className="h-3.5 w-3.5 text-indigo-600" />
                          ) : (
                            <Building2 className="h-3.5 w-3.5 text-emerald-600" />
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
                        <span className="font-mono font-semibold text-slate-900">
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

                {/* Progreso de Envío y Datos de Entrega */}
                {!isCancelled && order.status !== "PENDING" && (
                  <div className="border-b border-slate-100 bg-indigo-50/30 px-5 py-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-900">
                        <Box className="h-3.5 w-3.5 text-indigo-600" />
                        Estado del Envío
                      </span>
                      {(order.carrier || order.trackingNumber) && (
                        <span className="rounded-full border border-indigo-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          {order.carrier ? `${order.carrier}: ` : ""}
                          <span className="font-mono">{order.trackingNumber}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {SHIPPING_STEPS.map((step, idx) => {
                        const completed = stepIndex >= idx;
                        return (
                          <div key={step.key} className="flex flex-col gap-1">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                completed
                                  ? "bg-gradient-to-r from-indigo-600 to-emerald-500"
                                  : "bg-slate-200"
                              }`}
                            />
                            <span
                              className={`text-[11px] font-medium ${
                                completed ? "font-semibold text-slate-900" : "text-slate-400"
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {order.shippingAdminNote && (
                      <p className="mt-3 rounded-lg border border-emerald-200/70 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                        <strong>Actualización:</strong> {order.shippingAdminNote}
                      </p>
                    )}

                    {order.shipping?.address && (
                      <div className="mt-3 flex items-start gap-2 text-xs text-slate-600">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>
                          <strong className="text-slate-800">{order.shipping.name}</strong> (
                          {order.shipping.phone}) — {order.shipping.address},{" "}
                          {order.shipping.city}, {order.shipping.state}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Productos */}
                <div className="divide-y divide-slate-100 px-5">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-3.5 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/70 bg-slate-50">
                          {item.productImage ? (
                            <img
                              src={item.productImage}
                              alt={item.productName}
                              className="h-full w-full object-contain p-1"
                            />
                          ) : (
                            <Package className="h-5 w-5 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-slate-950">
                            {item.productName}
                          </p>
                          <p className="text-xs text-slate-500">
                            Cantidad: {item.quantity} × {formatUsd(item.unitPrice)}
                          </p>
                        </div>
                      </div>

                      <p className="font-semibold text-slate-900">
                        {formatUsd(item.unitPrice * item.quantity)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
                  <span className="text-sm font-medium text-slate-600">
                    Total pagado
                  </span>
                  <div className="text-right">
                    <span className="block text-base font-bold text-slate-950">
                      {formatUsd(order.totalAmount)}
                    </span>
                    {exchangeRate && (
                      <span className="block text-xs font-medium text-emerald-700">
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
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-50/60 via-slate-50 to-slate-50">
      <Navbar />
      <Suspense
        fallback={
          <main className="mx-auto max-w-4xl px-4 py-10">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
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