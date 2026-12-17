"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { Navbar } from "@/components/layout/Navbar";
import { useCartStore } from "@/modules/cart/cart.store";
import { formatUsd, formatVes } from "@/lib/format";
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
} from "lucide-react";

const PM_BANK = process.env.NEXT_PUBLIC_PM_BANK || "Banco Mercantil (0105)";
const PM_PHONE = process.env.NEXT_PUBLIC_PM_PHONE || "04243454032";
const PM_ID = process.env.NEXT_PUBLIC_PM_ID || "V-12345678";

export default function CheckoutPage() {
  const { items, removeItem, updateQuantity, totalAmount, clearCart } = useCartStore();
  const [method, setMethod] = useState<"STRIPE" | "BANK">("BANK");
  const [loading, setLoading] = useState(false);

  // CAMBIO 1: paymentError movido AQUÍ dentro de CheckoutPage()
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Campos de Pago Móvil Mercantil
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [trxDate, setTrxDate] = useState("");
  const [ciType, setCiType] = useState("V");
  const [ciNumber, setCiNumber] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [reference, setReference] = useState("");

  // Tasa de cambio BCV (tiempo real)
  const [exchangeRate, setExchangeRate] = useState<number | null>(null);

  useEffect(() => {
    // 1. Pre-cargar fecha de hoy en formato YYYY-MM-DD (sin error de prerender)
    setTrxDate(new Date().toISOString().split("T")[0]);

    // 2. Obtener tasa de cambio BCV en tiempo real
    fetch("/api/exchange-rate")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.rate) setExchangeRate(data.rate);
      })
      .catch(() => {});

    // 3. Autocompletar nombre y correo desde la sesión de Google
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        setPayerName((prev) => prev || firebaseUser.displayName || "");
        setPayerEmail((prev) => prev || firebaseUser.email || "");
      }
    });

    return () => unsubscribe();
  }, []);

  const totalVes = exchangeRate ? totalAmount() * exchangeRate : null;

  // Modales y Toast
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

  const handleStripeCheckout = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/payments/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payloadItems }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error con Stripe");
      if (data.checkoutUrl) window.location.href = data.checkoutUrl;
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  };

  const handleBankCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    // CAMBIO 2: Limpiar el error previo antes de consultar de nuevo
    setPaymentError(null);

    try {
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
        }),
      });

      const data = await res.json();

      // Manejar errores HTTP (como 409 referencia duplicada o 500) sin usar alert()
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
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Finalizar Compra</h1>
          <Link
            href="/"
            className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Seguir comprando
          </Link>
        </div>

        {items.length === 0 && !successModal?.open ? (
          <div className="rounded-xl border bg-white p-8 text-center">
            <p className="mb-4 text-slate-500">Tu carrito está vacío.</p>
            <Link
              href="/"
              className="inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Ver catálogo
            </Link>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-2">
            {/* Resumen del Carrito */}
            <div className="rounded-xl border bg-white p-6 shadow-sm h-fit">
              <h2 className="mb-4 font-semibold text-slate-900">Resumen de Orden</h2>
              <div className="space-y-4">
                {items.map((item) => (
                  <div key={item.productId} className="flex items-center justify-between border-b pb-3">
                    <div>
                      <p className="font-medium text-slate-800">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {formatUsd(item.price)} c/u
                        {exchangeRate && (
                          <span className="ml-1.5 text-slate-400">
                            ({formatVes(item.price * exchangeRate)})
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                        className="rounded border p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center text-sm font-medium">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                        className="rounded border p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        className="ml-2 text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between border-t pt-3">
                <span className="text-lg font-bold text-slate-900">Total:</span>
                <div className="text-right">
                  <span className="block text-lg font-bold text-slate-900">
                    {formatUsd(totalAmount())}
                  </span>
                  {totalVes !== null && (
                    <span className="block text-sm font-medium text-slate-500">
                      {formatVes(totalVes)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Selector de Pasarela */}
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="mb-4 font-semibold text-slate-900">Método de Pago</h2>

              <div className="mb-6 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMethod("BANK")}
                  className={`flex items-center justify-center gap-2 rounded-lg border p-3 text-sm font-medium ${
                    method === "BANK"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Building2 className="h-4 w-4" />
                  Pago Móvil
                </button>
                <button
                  type="button"
                  onClick={() => setMethod("STRIPE")}
                  className={`flex items-center justify-center gap-2 rounded-lg border p-3 text-sm font-medium ${
                    method === "STRIPE"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <CreditCard className="h-4 w-4" />
                  Tarjeta (Stripe)
                </button>
              </div>

              {method === "STRIPE" ? (
                <button
                  disabled={loading}
                  onClick={handleStripeCheckout}
                  className="w-full rounded-lg bg-indigo-600 py-3 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading ? "Redirigiendo a Stripe..." : "Pagar con Stripe"}
                </button>
              ) : (
                <div className="space-y-4">
                  {/* Caja de datos bancarios */}
                  <div className="rounded-xl border bg-slate-50 p-4 text-sm">
                    <div className="space-y-2 text-slate-700">
                      {/* Banco */}
                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold">Banco:</span> {PM_BANK}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyField("bank", PM_BANK)}
                          title="Copiar Banco"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                        >
                          {copiedField === "bank" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {/* Teléfono */}
                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold">Teléfono:</span> {PM_PHONE}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyField("phone", PM_PHONE)}
                          title="Copiar Teléfono"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                        >
                          {copiedField === "phone" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {/* Cédula / RIF */}
                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold">Cédula / RIF:</span> {PM_ID}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleCopyField("id", PM_ID)}
                          title="Copiar Cédula / RIF"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                        >
                          {copiedField === "id" ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {/* Monto */}
                      <div className="flex items-center justify-between gap-2">
                        <p>
                          <span className="font-semibold">Monto:</span>{" "}
                          <span className="font-bold text-slate-900">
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
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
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
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border bg-white py-2 text-xs font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-100"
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
                        className="w-full rounded-lg border px-3 py-2 text-sm"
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
                          className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 hover:bg-slate-300"
                        >
                          Hoy
                        </button>
                      </div>
                      <input
                        type="date"
                        required
                        value={trxDate}
                        onChange={(e) => setTrxDate(e.target.value)}
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                          Cédula
                        </label>
                        <div className="flex">
                          <select
                            value={ciType}
                            onChange={(e) => setCiType(e.target.value)}
                            className="rounded-l-lg border border-r-0 bg-slate-100 px-2 text-sm font-bold"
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
                            placeholder="123456"
                            className="w-full rounded-r-lg border px-3 py-2 text-sm"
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
                          className="w-full rounded-lg border px-3 py-2 text-sm"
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
                        className="w-full rounded-lg border px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="border-t pt-3">
                      <div className="mb-2 rounded-lg bg-slate-100 p-2 text-center text-xs font-bold text-slate-700">
                        Monto a transferir:{" "}
                        <span className="text-slate-900">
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
                        className="w-full rounded-lg border px-3 py-2.5 text-center font-mono text-lg tracking-widest"
                      />
                    </div>

                    {/* CAMBIO 3: Banner profesional de error integrado encima del botón */}
                    {paymentError && (
                      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <p className="font-semibold">No se pudo confirmar el pago</p>
                        <p className="mt-0.5 text-xs text-red-600">{paymentError}</p>
                      </div>
                    )}

                    <button
                      disabled={loading}
                      type="submit"
                      className="w-full rounded-lg bg-emerald-600 py-3 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex flex-col items-center text-center">
              <div className="mb-3 rounded-full bg-red-100 p-3 text-red-600">
                <SearchX className="h-8 w-8" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">Pago No Encontrado</h3>
              <p className="mt-1 text-sm text-slate-500">{errorModal.message}</p>
            </div>

            <div className="mb-4 rounded-lg border bg-slate-50 p-3 text-xs text-slate-700">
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
                <Calendar className="h-4 w-4 text-red-500 shrink-0" />
                La fecha debe ser la del comprobante.
              </p>
              <p className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-red-500 shrink-0" />
                El monto debe ser exacto (sin comisiones).
              </p>
              <p className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-red-500 shrink-0" />
                Usa los últimos 6 dígitos de la referencia.
              </p>
            </div>

            <button
              onClick={() => setErrorModal(null)}
              className="w-full rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700"
            >
              Corregir Datos
            </button>
          </div>
        </div>
      )}

      {/* Modal de Compra Exitosa */}
      {successModal?.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <h2 className="mb-2 text-2xl font-bold text-slate-900">¡Compra Exitosa!</h2>
            <p className="mb-4 text-sm text-slate-500">
              Tu pago ha sido verificado con Banco Mercantil y tu orden ya fue registrada.
            </p>
            <div className="mb-6 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              <p>Orden: <strong className="font-mono">#{successModal.orderId.slice(-8)}</strong></p>
              <p className="mt-1">Referencia: <strong className="font-mono">{successModal.bankReference}</strong></p>
            </div>
            <Link
              href="/orders"
              className="block w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800"
            >
              Ver Mis Compras
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
