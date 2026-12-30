"use client";

import { useMemo, useState } from "react";
import { Sparkles, Download, CheckCircle2, Mail, Calendar, User } from "lucide-react";
import { getZodiacSignFromBirthDate } from "@/lib/zodiac/zodiac-data";

export interface ZodiacCustomResult {
  recipientName: string;
  birthDate: string;
  zodiacName: string;
  zodiacSymbol?: string;
  zodiacElement?: string;
  forecastYear: number;
  fileName: string;
}

interface ZodiacPersonalizationCardProps {
  orderId: string;
  productId: string;
  productName: string;
  defaultName?: string;
  defaultEmail?: string;
  onCompleted?: (result: {
    customData: ZodiacCustomResult;
    downloadUrl: string;
    emailSent: boolean;
    sentToEmail?: string;
  }) => void;
}

export function ZodiacPersonalizationCard({
  orderId,
  productId,
  productName,
  defaultName = "",
  defaultEmail = "",
  onCompleted,
}: ZodiacPersonalizationCardProps) {
  const currentYear = new Date().getFullYear();
  const [recipientName, setRecipientName] = useState(defaultName);
  const [birthDate, setBirthDate] = useState("");
  const [forecastYear, setForecastYear] = useState<number>(currentYear);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState<{
    customData: ZodiacCustomResult;
    downloadUrl: string;
    emailSent: boolean;
    sentToEmail?: string;
  } | null>(null);

  const detectedSign = useMemo(
    () => (birthDate ? getZodiacSignFromBirthDate(birthDate) : null),
    [birthDate]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (recipientName.trim().length < 2) {
      setError("Por favor ingresa tu nombre completo.");
      return;
    }
    if (!birthDate || !detectedSign) {
      setError("Selecciona una fecha de nacimiento válida.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/orders/${orderId}/personalize/${productId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipientName: recipientName.trim(),
            birthDate,
            forecastYear,
            email: defaultEmail || undefined,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo generar tu PDF personalizado.");
      }

      const result = {
        customData: data.customData as ZodiacCustomResult,
        downloadUrl: data.downloadUrl as string,
        emailSent: Boolean(data.emailSent),
        sentToEmail: data.sentToEmail as string | undefined,
      };
      setCompleted(result);
      onCompleted?.(result);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Ocurrió un error generando tu PDF personalizado."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (completed) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 to-white p-4 text-left sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-950">
              ¡Tu PDF de {completed.customData.zodiacName} está listo!
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Preparado para <strong>{completed.customData.recipientName}</strong> (Año{" "}
              {completed.customData.forecastYear}).{" "}
              {completed.emailSent && completed.sentToEmail ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                  <Mail className="inline h-3.5 w-3.5" />
                  También enviado a {completed.sentToEmail}.
                </span>
              ) : (
                "Ya puedes descargarlo aquí mismo."
              )}
            </p>
          </div>
        </div>

        <a
          href={completed.downloadUrl}
          download={completed.customData.fileName}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-indigo-600/20 transition hover:from-violet-700 hover:to-indigo-700"
        >
          <Download className="h-4 w-4" />
          Descargar mi PDF ({completed.customData.zodiacName})
        </a>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/40 p-4 text-left sm:p-5">
      <div className="mb-3.5 flex items-start gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm">
          <Sparkles className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-bold text-slate-950">
            Personaliza tu {productName}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Ingresa tu nombre y fecha de nacimiento para generar tu pronóstico mes por mes y
            enviártelo en PDF a tu correo.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase text-slate-600">
            <User className="h-3 w-3 text-violet-600" />
            Nombre completo *
          </label>
          <input
            type="text"
            required
            value={recipientName}
            onChange={(e) => setRecipientName(e.target.value)}
            placeholder="Ej. María Fernanda Pérez"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-950 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 sm:py-2 sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase text-slate-600">
              <Calendar className="h-3 w-3 text-violet-600" />
              Fecha de nacimiento *
            </label>
            <input
              type="date"
              required
              max={new Date().toISOString().split("T")[0]}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-950 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 sm:py-2 sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">
              Año del pronóstico
            </label>
            <select
              value={forecastYear}
              onChange={(e) => setForecastYear(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base font-medium text-slate-950 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 sm:py-2 sm:text-sm"
            >
              <option value={currentYear}>{currentYear}</option>
              <option value={currentYear + 1}>{currentYear + 1}</option>
            </select>
          </div>
        </div>

        {/* Vista previa en vivo del signo detectado */}
        {detectedSign && (
          <div className="flex items-center justify-between rounded-xl border border-violet-200/80 bg-white/90 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-lg leading-none">{detectedSign.symbol}</span>
              <div>
                <p className="font-bold text-violet-950">
                  Signo detectado: {detectedSign.name}
                </p>
                <p className="text-[11px] text-slate-500">
                  Elemento {detectedSign.element} · Regente {detectedSign.ruler}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
              12 meses
            </span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-md shadow-violet-600/20 transition hover:from-violet-700 hover:to-indigo-700 disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" />
          {submitting
            ? "Generando tu PDF y enviando al correo..."
            : "Generar mi PDF y enviar a mi correo"}
        </button>
      </form>
    </div>
  );
}
