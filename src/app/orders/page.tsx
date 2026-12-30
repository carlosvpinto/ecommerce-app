"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Navbar } from "@/components/layout/Navbar";
import { ZodiacPersonalizationCard } from "@/components/shop/ZodiacPersonalizationCard";
import { formatUsd, formatVes } from "@/lib/format";
import { useExchangeRate } from "@/lib/useExchangeRate";
import { auth } from "@/lib/firebase/client";
import { ensureServerSession, loginWithGoogle } from "@/modules/auth/auth.service";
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
  FileText,
  Download,
  LogIn,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface OrderItemDTO {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  productName: string;
  productImage: string | null;
  isDigital: boolean;
  digitalType?: string;
  hasDigitalFile: boolean;
  needsPersonalization?: boolean;
  digitalFileName: string | null;
  customData?: {
    recipientName?: string;
    birthDate?: string;
    zodiacName?: string;
    zodiacSymbol?: string;
    forecastYear?: number;
    fileName?: string;
  } | null;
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
  const [needsLogin, setNeedsLogin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const exchangeRate = useExchangeRate();
  const [bannerState, setBannerState] = useState<"none" | "success" | "pending">("none");
  const [bannerOrderId, setBannerOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;

    const isStripeReturn =
      searchParams.get("stripe") === "success" ||
      searchParams.get("status") === "success";
    const returnedOrderId = searchParams.get("orderId");

    async function syncAndLoadOrders() {
      try {
        if (auth.currentUser) {
          await ensureServerSession(auth.currentUser);
        }

        let verifiedStatus: string | null = null;
        if (isStripeReturn && returnedOrderId) {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 12000);
          try {
            const verifyRes = await fetch("/api/payments/stripe/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId: returnedOrderId }),
              signal: controller.signal,
            });
            if (verifyRes.ok) {
              const verifyData = await verifyRes.json();
              verifiedStatus = verifyData?.status || null;
            }
          } catch {
            // Si la verificación tarda demasiado, igual cargamos las órdenes
          } finally {
            clearTimeout(timeoutId);
          }
        }

        let res = await fetch("/api/orders");
        if (res.status === 401 && auth.currentUser) {
          const synced = await ensureServerSession(auth.currentUser, true);
          if (synced) {
            res = await fetch("/api/orders");
          }
        }
        if (res.status === 401) {
          setNeedsLogin(true);
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error cargando órdenes");

        const loadedOrders: OrderDTO[] = data.orders || [];
        setOrders(loadedOrders);

        if (isStripeReturn) {
          if (returnedOrderId) {
            const target = loadedOrders.find((o) => o.id === returnedOrderId);
            if (target && ["PAID", "SHIPPED", "DELIVERED"].includes(target.status)) {
              setBannerState("success");
              setBannerOrderId(target.id);
              clearCart();
              window.history.replaceState(null, "", "/orders");
            } else if (verifiedStatus === "PENDING") {
              setBannerState("pending");
            }
          } else {
            setBannerState("success");
            setBannerOrderId(loadedOrders[0]?.id || null);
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

  const bannerOrder = bannerOrderId
    ? orders.find((o) => o.id === bannerOrderId) || null
    : null;
  const bannerDigitalItems = bannerOrder
    ? bannerOrder.items.filter((i) => i.isDigital && i.hasDigitalFile)
    : [];
  const bannerPendingZodiacItems = bannerOrder
    ? bannerOrder.items.filter((i) => i.needsPersonalization)
    : [];

  // Ocultar automáticamente el banner de compra exitosa después de 8 segundos (salvo si trae descarga o personalización pendiente)
  useEffect(() => {
    if (
      bannerState !== "success" ||
      bannerDigitalItems.length > 0 ||
      bannerPendingZodiacItems.length > 0
    ) {
      return;
    }
    const timer = setTimeout(() => {
      setBannerState("none");
    }, 8000);
    return () => clearTimeout(timer);
  }, [bannerState, bannerDigitalItems.length, bannerPendingZodiacItems.length]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      const user = await loginWithGoogle();
      if (user) {
        await ensureServerSession(user, true);
        setNeedsLogin(false);
        setLoading(true);
        const res = await fetch("/api/orders");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error cargando órdenes");
        setOrders(data.orders || []);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión con Google.");
    } finally {
      setSigningIn(false);
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl px-3 py-6 sm:px-4 sm:py-10">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
            Mis Compras
          </h1>
          <p className="text-xs text-slate-500 sm:text-sm">
            Historial de tus pedidos, seguimiento de envío y comprobantes.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:border-indigo-200 hover:text-indigo-700 sm:py-1.5 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la tienda
        </Link>
      </div>

      {bannerState === "success" && (
        <div className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 text-emerald-950 shadow-sm">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <p className="font-semibold">¡Compra realizada con éxito!</p>
              <p className="text-sm text-emerald-700">
                {bannerDigitalItems.length > 0
                  ? "Tu pago fue verificado. Ya puedes descargar tu archivo PDF aquí y también te lo enviamos a tu correo."
                  : "Tu pago fue procesado correctamente. Te notificaremos por correo cada avance de tu envío."}
              </p>
              {bannerOrder && bannerDigitalItems.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {bannerDigitalItems.map((item) => (
                    <a
                      key={item.id}
                      href={`/api/orders/${bannerOrder.id}/download/${item.productId}`}
                      download={item.digitalFileName || `${item.productName}.pdf`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Descargar {item.productName} (PDF)
                    </a>
                  ))}
                </div>
              )}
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
      ) : needsLogin ? (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-950">
            Inicia sesión para ver tus compras
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Autentícate con Google para consultar tus pedidos, seguimiento de envío y descargas PDF.
          </p>
          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-600 disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" />
            {signingIn ? "Conectando con Google..." : "Continuar con Google"}
          </button>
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
                <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-5">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-slate-600 sm:flex sm:flex-wrap sm:items-center sm:gap-5">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-400">
                        Orden
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        #{order.id.slice(-8)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-400">
                        Fecha
                      </span>
                      <span className="text-slate-700">{formattedDate}</span>
                    </div>
                    {order.transaction && (
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-slate-400">
                          Método
                        </span>
                        <span className="flex items-center gap-1 font-medium text-slate-700">
                          {isStripe ? (
                            <CreditCard className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                          ) : (
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          )}
                          <span className="truncate">
                            {PROVIDER_LABEL[order.transaction.provider] ||
                              order.transaction.provider}
                          </span>
                        </span>
                      </div>
                    )}
                    {order.transaction?.externalRef && (
                      <div className="col-span-2 sm:col-span-1">
                        <span className="block text-[10px] font-semibold uppercase text-slate-400">
                          Referencia
                        </span>
                        <span className="block max-w-full truncate font-mono font-semibold text-slate-900 sm:max-w-[200px]">
                          {order.transaction.externalRef}
                        </span>
                      </div>
                    )}
                  </div>

                  <span
                    className={`inline-flex w-fit items-center gap-1 rounded-full px-3 py-1 font-bold ${badge.className}`}
                  >
                    {badge.icon}
                    {badge.label}
                  </span>
                </div>

                {/* Progreso de Envío o Entrega Digital */}
                {!isCancelled &&
                  order.status !== "PENDING" &&
                  (order.items.length > 0 && order.items.every((i) => i.isDigital) ? (
                    <div className="border-b border-slate-100 bg-indigo-50/40 px-5 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-indigo-900">
                          <FileText className="h-3.5 w-3.5 text-indigo-600" />
                          Entrega Digital Disponible
                        </span>
                        <span className="text-slate-600">
                          También enviado a tu correo electrónico
                        </span>
                      </div>
                    </div>
                  ) : (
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

                      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                        {SHIPPING_STEPS.map((step, idx) => {
                          const completed = stepIndex >= idx;
                          return (
                            <div key={step.key} className="flex flex-col gap-1">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${completed
                                    ? "bg-gradient-to-r from-indigo-600 to-emerald-500"
                                    : "bg-slate-200"
                                  }`}
                              />
                              <span
                                className={`text-[10px] leading-tight sm:text-[11px] font-medium ${completed ? "font-semibold text-slate-900" : "text-slate-400"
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
                  ))}

                {/* Productos */}
                <div className="divide-y divide-slate-100 px-4 sm:px-5">
                  {order.items.map((item) => {
                    const isPaidOrder = ["PAID", "SHIPPED", "DELIVERED"].includes(
                      order.status
                    );
                    const canDownload =
                      item.isDigital && item.hasDigitalFile && isPaidOrder;
                    const showZodiacForm =
                      Boolean(item.needsPersonalization) && isPaidOrder;

                    return (
                      <div key={item.id} className="py-3.5 text-sm">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                          <div className="flex items-center justify-between gap-3 sm:justify-start">
                            <div className="flex min-w-0 items-center gap-3">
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
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="truncate font-medium text-slate-950">
                                    {item.productName}
                                  </p>
                                  {item.digitalType === "ZODIAC_PDF" ? (
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                                      <Sparkles className="h-2.5 w-2.5" />
                                      {item.customData?.zodiacName
                                        ? `Digital · ${item.customData.zodiacName}`
                                        : "Digital Personalizado"}
                                    </span>
                                  ) : item.isDigital ? (
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                      <FileText className="h-2.5 w-2.5" />
                                      Producto Digital
                                    </span>
                                  ) : null}
                                </div>
                                <p className="text-xs text-slate-500">
                                  Cantidad: {item.quantity} × {formatUsd(item.unitPrice)}
                                  {item.customData?.recipientName && (
                                    <span className="ml-1.5 font-medium text-violet-700">
                                      · Para: {item.customData.recipientName}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <p className="shrink-0 font-semibold text-slate-900 sm:hidden">
                              {formatUsd(item.unitPrice * item.quantity)}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            {canDownload && (
                              <a
                                href={`/api/orders/${order.id}/download/${item.productId}`}
                                download={item.digitalFileName || `${item.productName}.pdf`}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 sm:w-auto sm:py-1.5"
                              >
                                <Download className="h-3.5 w-3.5" />
                                {item.customData?.zodiacName
                                  ? `Descargar PDF (${item.customData.zodiacName})`
                                  : "Descargar PDF"}
                              </a>
                            )}
                            <p className="hidden shrink-0 font-semibold text-slate-900 sm:block">
                              {formatUsd(item.unitPrice * item.quantity)}
                            </p>
                          </div>
                        </div>

                        {showZodiacForm && (
                          <div className="mt-3.5">
                            <ZodiacPersonalizationCard
                              orderId={order.id}
                              productId={item.productId}
                              productName={item.productName}
                              defaultName={auth.currentUser?.displayName || ""}
                              defaultEmail={auth.currentUser?.email || ""}
                              onCompleted={({ customData }) => {
                                setOrders((prev) =>
                                  prev.map((o) =>
                                    o.id !== order.id
                                      ? o
                                      : {
                                        ...o,
                                        items: o.items.map((it) =>
                                          it.id !== item.id
                                            ? it
                                            : {
                                              ...it,
                                              needsPersonalization: false,
                                              hasDigitalFile: true,
                                              digitalFileName: customData.fileName,
                                              customData,
                                            }
                                        ),
                                      }
                                  )
                                );
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Total */}
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-3.5 sm:px-5">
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