"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { ensureServerSession, loginWithGoogle } from "@/modules/auth/auth.service";
import { Navbar } from "@/components/layout/Navbar";
import { ZodiacPersonalizationCard } from "@/components/shop/ZodiacPersonalizationCard";
import { useCartStore } from "@/modules/cart/cart.store";
import { formatUsd, formatVes } from "@/lib/format";
import { useExchangeRate } from "@/lib/useExchangeRate";
import {
  CreditCard,
  Building2,
  Trash2,
  Plus,
  Minus,
  ArrowLeft,
  Copy,
  CheckCircle2,
  SearchX,
  Calendar,
  Tag,
  DollarSign,
  MapPin,
  Pencil,
  Save,
  FileText,
  Download,
  ShieldCheck,
  LogIn,
} from "lucide-react";

const PM_BANK = process.env.NEXT_PUBLIC_PM_BANK || "Banco Mercantil (0105)";
const PM_PHONE = process.env.NEXT_PUBLIC_PM_PHONE || "04243454032";
const PM_ID = process.env.NEXT_PUBLIC_PM_ID || "V-12345678";

const VE_STATES = [
  "Distrito Capital",
  "Miranda",
  "Aragua",
  "Carabobo",
  "Zulia",
  "Lara",
  "Anzoátegui",
  "Bolívar",
  "Táchira",
  "Mérida",
  "Nueva Esparta",
  "Falcón",
  "Monagas",
  "Sucre",
  "Barinas",
  "Portuguesa",
  "Yaracuy",
  "Trujillo",
  "Guárico",
  "Cojedes",
  "Apure",
  "La Guaira",
  "Delta Amacuro",
  "Amazonas",
];

export default function CheckoutPage() {
  const { items, removeItem, updateQuantity, totalAmount, clearCart } = useCartStore();
  const [method, setMethod] = useState<"STRIPE" | "BANK">("BANK");
  const [loading, setLoading] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dirección de envío (se carga guardada del usuario)
  const [shippingName, setShippingName] = useState("");
  const [shippingPhone, setShippingPhone] = useState("");
  const [shippingState, setShippingState] = useState("");
  const [shippingCity, setShippingCity] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [shippingNotes, setShippingNotes] = useState("");
  const [hasSavedShipping, setHasSavedShipping] = useState(false);
  const [editingShipping, setEditingShipping] = useState(true);
  const [savingShipping, setSavingShipping] = useState(false);
  const [shippingSavedMsg, setShippingSavedMsg] = useState(false);
  const [shippingError, setShippingError] = useState<string | null>(null);

  // Campos de Pago Móvil Mercantil
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [trxDate, setTrxDate] = useState("");
  const [ciType, setCiType] = useState("V");
  const [ciNumber, setCiNumber] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [reference, setReference] = useState("");

  // Tasa de cambio BCV (tiempo real, compartida)
  const exchangeRate = useExchangeRate();

  const loadSavedShipping = async () => {
    try {
      const res = await fetch("/api/profile/shipping");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.shipping) {
        setShippingName((prev) => prev || data.shipping.name || "");
        setShippingPhone((prev) => prev || data.shipping.phone || "");
        setShippingState((prev) => prev || data.shipping.state || "");
        setShippingCity((prev) => prev || data.shipping.city || "");
        setShippingAddress((prev) => prev || data.shipping.address || "");
        setShippingNotes((prev) => prev || data.shipping.notes || "");

        if (data.shipping.phone) {
          setPayerPhone((prev) => prev || data.shipping.phone);
        }
        if (data.hasAddress) {
          setHasSavedShipping(true);
          setEditingShipping(false);
        }
      }
    } catch {
      // Silencioso si no hay sesión aún
    }
  };

  useEffect(() => {
    setTrxDate(new Date().toISOString().split("T")[0]);

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setCurrentUser(firebaseUser);
      setAuthChecking(false);
      if (firebaseUser) {
        setAuthError(null);
        setPayerName((prev) => prev || firebaseUser.displayName || "");
        setPayerEmail((prev) => prev || firebaseUser.email || "");
        setShippingName((prev) => prev || firebaseUser.displayName || "");
        const synced = await ensureServerSession(firebaseUser);
        if (synced) {
          await loadSavedShipping();
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const user = await loginWithGoogle();
      if (user) {
        setCurrentUser(user);
        await ensureServerSession(user, true);
        await loadSavedShipping();
      }
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "No se pudo iniciar sesión con Google. Intenta nuevamente."
      );
    } finally {
      setSigningIn(false);
    }
  };

  const isAllDigital = items.length > 0 && items.every((i) => Boolean(i.isDigital));

  const totalVes = exchangeRate ? totalAmount() * exchangeRate : null;

  const [copied, setCopied] = useState(false);
  const [errorModal, setErrorModal] = useState<{
    open: boolean;
    ref: string;
    date: string;
    amount: string;
    message: string;
  } | null>(null);
  const [successModal, setSuccessModal] = useState<{
    open: boolean;
    orderId: string;
    bankReference: string;
    digitalDownloads?: {
      productId: string;
      name: string;
      fileName: string;
      downloadUrl: string;
    }[];
    personalizableItems?: {
      productId: string;
      name: string;
      digitalType: string;
    }[];
  } | null>(null);

  const payloadItems = items.map((i) => ({
    productId: i.productId,
    quantity: i.quantity,
  }));

  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopyField = async (label: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleCopyPaymentData = async () => {
    const montoText =
      totalVes !== null ? formatVes(totalVes) : `${formatUsd(totalAmount())} USD`;

    const text = [
      "Pago Móvil",
      `Banco: ${PM_BANK}`,
      `Teléfono: ${PM_PHONE}`,
      `Cédula/RIF: ${PM_ID}`,
      `Monto: ${montoText}`,
    ].join("\n");

    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const validateShipping = (): boolean => {
    setShippingError(null);
    if (isAllDigital) return true;
    if (
      shippingName.trim().length < 2 ||
      shippingPhone.trim().length < 7 ||
      shippingState.trim().length < 2 ||
      shippingCity.trim().length < 2 ||
      shippingAddress.trim().length < 5
    ) {
      setEditingShipping(true);
      setShippingError(
        "Por favor completa todos los datos obligatorios de tu dirección de envío."
      );
      return false;
    }
    return true;
  };

  const getShippingPayload = () => {
    if (isAllDigital) return undefined;
    return {
      name: shippingName.trim(),
      phone: shippingPhone.trim(),
      state: shippingState.trim(),
      city: shippingCity.trim(),
      address: shippingAddress.trim(),
      notes: shippingNotes.trim(),
    };
  };

  const handleSaveShippingOnly = async () => {
    if (!validateShipping()) return;
    setSavingShipping(true);
    setShippingSavedMsg(false);
    try {
      if (auth.currentUser) {
        await ensureServerSession(auth.currentUser);
      }
      const res = await fetch("/api/profile/shipping", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(getShippingPayload()),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo guardar la dirección");
      setHasSavedShipping(true);
      setEditingShipping(false);
      setShippingSavedMsg(true);
      setTimeout(() => setShippingSavedMsg(false), 2500);
    } catch (err: unknown) {
      setShippingError(
        err instanceof Error ? err.message : "Inicia sesión para guardar tu dirección"
      );
    } finally {
      setSavingShipping(false);
    }
  };

  const handleStripeCheckout = async () => {
    setPaymentError(null);
    if (!validateShipping()) return;

    setLoading(true);
    try {
      if (auth.currentUser) {
        await ensureServerSession(auth.currentUser);
      }
      const res = await fetch("/api/payments/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: payloadItems,
          shipping: getShippingPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "Error con Stripe"
        );
      }
      if (data.checkoutUrl) window.location.href = data.checkoutUrl;
    } catch (err: unknown) {
      setPaymentError(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  };

  const handleBankCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaymentError(null);
    if (!validateShipping()) return;

    setLoading(true);
    try {
      if (auth.currentUser) {
        await ensureServerSession(auth.currentUser);
      }
      const res = await fetch("/api/payments/bank/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: payloadItems,
          payerName,
          payerEmail,
          payerId: `${ciType}-${ciNumber}`,
          payerPhone,
          trxDate,
          reference,
          shipping: getShippingPayload(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setPaymentError(
          data.message ||
            data.error ||
            "No pudimos validar tu pago. Verifica los datos e intenta nuevamente."
        );
        return;
      }

      if (data.approved) {
        clearCart();
        setSuccessModal({
          open: true,
          orderId: data.orderId,
          bankReference: data.bankReference,
          digitalDownloads: Array.isArray(data.digitalDownloads)
            ? data.digitalDownloads
            : [],
          personalizableItems: Array.isArray(data.personalizableItems)
            ? data.personalizableItems
            : [],
        });
      } else {
        setErrorModal({
          open: true,
          ref: reference,
          date: trxDate,
          amount: totalVes !== null ? totalVes.toFixed(2) : totalAmount().toFixed(2),
          message: data.message || "El banco no encontró coincidencias.",
        });
      }
    } catch (err: unknown) {
      setPaymentError(
        err instanceof Error ? err.message : "Ocurrió un error inesperado al validar el pago."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-50/60 via-slate-50 to-slate-50">
      <Navbar />
      <main className="mx-auto max-w-5xl px-3 py-6 sm:px-4 sm:py-10">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
              Finalizar Compra
            </h1>
            <p className="text-xs text-slate-500 sm:text-sm">
              Confirma tu dirección de envío y elige tu pasarela preferida.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:border-indigo-200 hover:text-indigo-700 sm:py-1.5 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            Seguir comprando
          </Link>
        </div>

        {items.length === 0 && !successModal?.open ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-sm">
            <p className="mb-4 text-slate-500">Tu carrito está vacío.</p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600"
            >
              Ver catálogo
            </Link>
          </div>
        ) : authChecking && !successModal?.open ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
            Verificando tu sesión...
          </div>
        ) : !currentUser && !successModal?.open ? (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-950">
              Inicia sesión para continuar
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              Para proteger tu compra, guardar tus datos de envío y enviarte tu comprobante o
              descarga PDF al correo, necesitas autenticarte con tu cuenta de Google.
            </p>

            <div className="my-5 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 text-left text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>Artículos en tu carrito:</span>
                <strong className="text-slate-950">
                  {items.reduce((acc, i) => acc + i.quantity, 0)}
                </strong>
              </div>
              <div className="mt-1.5 flex items-center justify-between">
                <span>Total estimado:</span>
                <strong className="text-sm text-slate-950">
                  {formatUsd(totalAmount())}
                  {totalVes !== null && (
                    <span className="ml-1.5 font-semibold text-emerald-700">
                      ({formatVes(totalVes)})
                    </span>
                  )}
                </strong>
              </div>
            </div>

            {authError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-600 active:scale-[0.99] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {signingIn ? "Conectando con Google..." : "Continuar con Google"}
            </button>

            <p className="mt-3 text-[11px] text-slate-400">
              Tu carrito permanecerá guardado automáticamente al iniciar sesión.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:gap-8 lg:grid-cols-2">
            {/* Columna izquierda: Resumen + Dirección de envío */}
            <div className="space-y-5 sm:space-y-6">
              {/* Resumen del Carrito */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
                <h2 className="mb-4 text-base font-semibold text-slate-950">Resumen de Orden</h2>
                <div className="space-y-3.5 sm:space-y-4">
                  {items.map((item) => (
                    <div
                      key={item.productId}
                      className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3 sm:flex-nowrap"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate font-medium text-slate-900">{item.name}</p>
                          {item.isDigital && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              <FileText className="h-2.5 w-2.5" />
                              PDF
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatUsd(item.price)} c/u
                          {exchangeRate && (
                            <span className="ml-1.5 inline-block font-medium text-emerald-700">
                              ({formatVes(item.price * exchangeRate)})
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                          aria-label="Disminuir cantidad"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-semibold text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                          aria-label="Aumentar cantidad"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          aria-label="Eliminar producto"
                          className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-red-500 transition hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-200/80 pt-4">
                  <span className="text-base font-bold text-slate-950">Total a pagar:</span>
                  <div className="text-right">
                    <span className="block text-xl font-bold text-slate-950">
                      {formatUsd(totalAmount())}
                    </span>
                    {totalVes !== null && (
                      <span className="mt-0.5 inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        {formatVes(totalVes)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Tarjeta de Dirección de Envío o Entrega Digital */}
              {isAllDigital ? (
                <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 to-white p-6 shadow-sm">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                      <FileText className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-slate-950">
                        Entrega Digital Inmediata (PDF)
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        Este pedido solo contiene productos digitales en PDF, por lo que no
                        necesitas ingresar dirección física. Al verificarse tu pago podrás{" "}
                        <strong>descargar el archivo al instante</strong> y también lo recibirás
                        adjunto en tu correo electrónico.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div>
                      <h2 className="text-base font-semibold text-slate-950">
                        Dirección de Envío
                      </h2>
                      <p className="text-xs text-slate-500">
                        Se guarda automáticamente para tus próximas compras
                      </p>
                    </div>
                  </div>

                  {hasSavedShipping && !editingShipping && (
                    <button
                      type="button"
                      onClick={() => setEditingShipping(true)}
                      className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <Pencil className="h-3 w-3" />
                      Cambiar
                    </button>
                  )}
                </div>

                {shippingSavedMsg && (
                  <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Dirección guardada para tus próximas compras.
                  </div>
                )}

                {shippingError && (
                  <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {shippingError}
                  </div>
                )}

                {hasSavedShipping && !editingShipping ? (
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 text-sm text-slate-700">
                    <p className="font-semibold text-slate-950">{shippingName}</p>
                    <p className="mt-0.5 text-xs text-slate-600">Tel: {shippingPhone}</p>
                    <p className="mt-2 text-sm text-slate-800">{shippingAddress}</p>
                    <p className="text-xs font-medium text-indigo-700">
                      {shippingCity}, {shippingState}
                    </p>
                    {shippingNotes && (
                      <p className="mt-1.5 text-xs text-slate-500">
                        Nota: {shippingNotes}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                          Quién recibe *
                        </label>
                        <input
                          type="text"
                          value={shippingName}
                          onChange={(e) => setShippingName(e.target.value)}
                          placeholder="Nombre y apellido"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                          Teléfono / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          value={shippingPhone}
                          onChange={(e) =>
                            setShippingPhone(e.target.value.replace(/[^0-9+]/g, ""))
                          }
                          placeholder="04141234567"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                          Estado *
                        </label>
                        <input
                          type="text"
                          list="ve-states-list"
                          value={shippingState}
                          onChange={(e) => setShippingState(e.target.value)}
                          placeholder="Ej. Miranda"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                        />
                        <datalist id="ve-states-list">
                          {VE_STATES.map((st) => (
                            <option key={st} value={st} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                          Ciudad / Municipio *
                        </label>
                        <input
                          type="text"
                          value={shippingCity}
                          onChange={(e) => setShippingCity(e.target.value)}
                          placeholder="Ej. Maracay"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                        Dirección exacta o Agencia (MRW / Zoom / Tealca) *
                      </label>
                      <textarea
                        rows={2}
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="Ej. Av. Bolívar, Edif. Centro, Piso 2 — o Agencia MRW Las Delicias"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                        Punto de referencia / Notas (opcional)
                      </label>
                      <input
                        type="text"
                        value={shippingNotes}
                        onChange={(e) => setShippingNotes(e.target.value)}
                        placeholder="Ej. Portón gris, llamar al llegar"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingShipping}
                        onClick={handleSaveShippingOnly}
                        className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingShipping ? "Guardando..." : "Guardar dirección"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
              )}
            </div>

            {/* Columna derecha: Selector de Pasarela */}
            <div className="h-fit rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-4 text-base font-semibold text-slate-950">Método de Pago</h2>

              <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100/80 p-1.5 sm:mb-6 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setMethod("BANK")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition sm:gap-2 sm:text-sm ${
                    method === "BANK"
                      ? "bg-slate-950 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <Building2 className="h-4 w-4 shrink-0" />
                  <span>Pago Móvil</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod("STRIPE")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2.5 text-xs font-semibold transition sm:gap-2 sm:text-sm ${
                    method === "STRIPE"
                      ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  <CreditCard className="h-4 w-4 shrink-0" />
                  <span>Tarjeta (Stripe)</span>
                </button>
              </div>

              {method === "STRIPE" ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-sm text-indigo-950">
                    Serás redirigido a la pasarela encriptada de <strong>Stripe</strong> para pagar
                    con tarjeta de crédito o débito internacional en USD. Tu dirección quedará
                    guardada automáticamente.
                  </div>

                  {paymentError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {paymentError}
                    </div>
                  )}

                  <button
                    disabled={loading}
                    onClick={handleStripeCheckout}
                    className="w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-3.5 font-semibold text-white shadow-md shadow-indigo-600/20 transition hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50"
                  >
                    {loading ? "Redirigiendo a Stripe..." : "Pagar con Stripe"}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Caja de datos bancarios */}
                  <div className="rounded-xl border border-emerald-200/70 bg-gradient-to-br from-slate-50 to-emerald-50/30 p-4 text-sm">
                    <div className="space-y-2 text-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold text-slate-900">Banco:</span> {PM_BANK}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyField("bank", PM_BANK)}
                          title="Copiar Banco"
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900"
                        >
                          {copiedField === "bank" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold text-slate-900">Teléfono:</span> {PM_PHONE}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyField("phone", PM_PHONE)}
                          title="Copiar Teléfono"
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900"
                        >
                          {copiedField === "phone" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold text-slate-900">Cédula / RIF:</span> {PM_ID}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyField("id", PM_ID)}
                          title="Copiar Cédula / RIF"
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900"
                        >
                          {copiedField === "id" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold text-slate-900">Monto:</span>{" "}
                          <span className="font-bold text-emerald-700">
                            {totalVes !== null ? formatVes(totalVes) : formatUsd(totalAmount())}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyField(
                              "amount",
                              totalVes !== null
                                ? totalVes.toFixed(2)
                                : totalAmount().toFixed(2)
                            )
                          }
                          title="Copiar Monto"
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-slate-900"
                        >
                          {copiedField === "amount" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyPaymentData}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-2 text-xs font-bold uppercase tracking-wider text-slate-700 shadow-xs transition hover:border-emerald-300 hover:text-emerald-700"
                    >
                      {copied ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          Datos Copiados
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          Copiar Todo
                        </>
                      )}
                    </button>
                  </div>

                  {/* Formulario Pago Móvil */}
                  <form onSubmit={handleBankCheckout} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                        Nombre Completo
                      </label>
                      <input
                        type="text"
                        required
                        value={payerName}
                        onChange={(e) => setPayerName(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="block text-xs font-bold uppercase text-slate-600">
                          Fecha de la Transacción
                        </label>
                        <button
                          type="button"
                          onClick={() => setTrxDate(new Date().toISOString().split("T")[0])}
                          className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700 transition hover:bg-indigo-100"
                        >
                          Hoy
                        </button>
                      </div>
                      <input
                        type="date"
                        required
                        value={trxDate}
                        onChange={(e) => setTrxDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                          Cédula
                        </label>
                        <div className="flex">
                          <select
                            value={ciType}
                            onChange={(e) => setCiType(e.target.value)}
                            className="rounded-l-xl border border-r-0 border-slate-200 bg-slate-100 px-3 text-base font-bold text-slate-700 outline-none sm:px-2.5 sm:text-sm"
                          >
                            <option value="V">V</option>
                            <option value="J">J</option>
                            <option value="E">E</option>
                          </select>
                          <input
                            type="tel"
                            required
                            maxLength={9}
                            value={ciNumber}
                            onChange={(e) => setCiNumber(e.target.value.replace(/[^0-9]/g, ""))}
                            placeholder="12345678"
                            className="w-full min-w-0 rounded-r-xl border border-slate-200 px-3 py-2.5 text-base outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:py-2 sm:text-sm"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                          Teléfono
                        </label>
                        <input
                          type="tel"
                          required
                          maxLength={11}
                          value={payerPhone}
                          onChange={(e) => setPayerPhone(e.target.value.replace(/[^0-9]/g, ""))}
                          placeholder="04141234567"
                          className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 sm:py-2 sm:text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                        Correo Electrónico
                      </label>
                      <input
                        type="email"
                        required
                        value={payerEmail}
                        onChange={(e) => setPayerEmail(e.target.value)}
                        placeholder="correo@ejemplo.com"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    </div>

                    <div className="border-t border-slate-100 pt-3">
                      <div className="mb-2.5 rounded-xl border border-emerald-200/70 bg-emerald-50/70 p-2.5 text-center text-xs font-semibold text-emerald-900">
                        Monto a transferir:{" "}
                        <span className="font-bold text-emerald-700">
                          {totalVes !== null
                            ? `Bs. ${totalVes.toFixed(2)} (Tasa: ${exchangeRate?.toFixed(2)})`
                            : `$${totalAmount().toFixed(2)} USD`}
                        </span>
                      </div>

                      <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                        Referencia (últimos 6 dígitos)
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={12}
                        value={reference}
                        onChange={(e) => setReference(e.target.value.replace(/[^0-9]/g, ""))}
                        placeholder="001234"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-center font-mono text-lg tracking-widest outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>

                    {paymentError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <p className="font-semibold">No se pudo confirmar el pago</p>
                        <p className="mt-0.5 text-xs text-red-600">{paymentError}</p>
                      </div>
                    )}

                    <button
                      disabled={loading}
                      type="submit"
                      className="w-full rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 py-3.5 font-bold text-white shadow-md shadow-emerald-600/20 transition hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50"
                    >
                      {loading ? "Verificando con Banco Mercantil..." : "Verificar Pago"}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Modal de Pago No Encontrado */}
      {errorModal?.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex flex-col items-center text-center">
              <div className="mb-3 rounded-full bg-red-100 p-3 text-red-600">
                <SearchX className="h-8 w-8" />
              </div>
              <h3 className="text-xl font-bold text-slate-950">Pago No Encontrado</h3>
              <p className="mt-1 text-sm text-slate-500">{errorModal.message}</p>
            </div>

            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <p className="mb-1 font-bold uppercase text-slate-500">Datos enviados:</p>
              <div className="flex justify-between py-0.5">
                <span>Referencia:</span>
                <strong className="font-mono">{errorModal.ref}</strong>
              </div>
              <div className="flex justify-between py-0.5">
                <span>Fecha:</span>
                <strong>{errorModal.date}</strong>
              </div>
              <div className="flex justify-between py-0.5">
                <span>Monto:</span>
                <strong>{errorModal.amount}</strong>
              </div>
            </div>

            <div className="mb-5 space-y-2 text-xs text-slate-600">
              <p className="font-bold uppercase text-red-600">Verifica lo siguiente:</p>
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0 text-red-500" />
                La fecha debe ser la del comprobante.
              </p>
              <p className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 shrink-0 text-red-500" />
                El monto debe ser exacto (sin comisiones).
              </p>
              <p className="flex items-center gap-2">
                <Tag className="h-4 w-4 shrink-0 text-red-500" />
                Usa los últimos 6 dígitos de la referencia.
              </p>
            </div>

            <button
              onClick={() => setErrorModal(null)}
              className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
            >
              Corregir Datos
            </button>
          </div>
        </div>
      )}

      {/* Modal de Compra Exitosa */}
      {successModal?.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div
            className={`max-h-[90dvh] w-full overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 text-center shadow-2xl sm:p-6 ${
              successModal.personalizableItems &&
              successModal.personalizableItems.length > 0
                ? "max-w-lg"
                : "max-w-sm"
            }`}
          >
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mb-1.5 text-2xl font-bold text-slate-950">¡Pago Verificado!</h2>
            <p className="mb-4 text-sm text-slate-500">
              {successModal.personalizableItems &&
              successModal.personalizableItems.length > 0
                ? "Completa tu nombre y fecha de nacimiento para generar y enviarte tu PDF personalizado al instante."
                : successModal.digitalDownloads && successModal.digitalDownloads.length > 0
                ? "Tu pago ha sido verificado con Banco Mercantil. Ya puedes descargar tu archivo PDF y también te lo enviamos a tu correo."
                : "Tu pago ha sido verificado con Banco Mercantil y tu dirección quedó guardada."}
            </p>
            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <p>
                Orden: <strong className="font-mono">#{successModal.orderId.slice(-8)}</strong>
              </p>
              <p className="mt-1">
                Referencia: <strong className="font-mono">{successModal.bankReference}</strong>
              </p>
            </div>

            {successModal.personalizableItems &&
              successModal.personalizableItems.length > 0 && (
                <div className="mb-4 space-y-3">
                  {successModal.personalizableItems.map((item) => (
                    <ZodiacPersonalizationCard
                      key={item.productId}
                      orderId={successModal.orderId}
                      productId={item.productId}
                      productName={item.name}
                      defaultName={payerName || currentUser?.displayName || ""}
                      defaultEmail={payerEmail || currentUser?.email || ""}
                    />
                  ))}
                </div>
              )}

            {successModal.digitalDownloads && successModal.digitalDownloads.length > 0 && (
              <div className="mb-4 space-y-2">
                {successModal.digitalDownloads.map((dl) => (
                  <a
                    key={dl.productId}
                    href={dl.downloadUrl}
                    download={dl.fileName}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/20 transition hover:from-indigo-700 hover:to-violet-700"
                  >
                    <Download className="h-4 w-4" />
                    Descargar {dl.name} (PDF)
                  </a>
                ))}
              </div>
            )}
            <Link
              href="/orders"
              className="block w-full rounded-xl bg-slate-950 py-3 text-sm font-bold text-white transition hover:bg-indigo-600"
            >
              Ver Mis Compras
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}