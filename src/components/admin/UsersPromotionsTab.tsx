"use client";

import { useMemo, useState } from "react";
import {
  Users,
  UserPlus,
  ShoppingBag,
  Mail,
  Send,
  Search,
  Download,
  Clock,
  CheckCircle2,
  Megaphone,
} from "lucide-react";

export interface AdminUserItem {
  id: string;
  name: string | null;
  email: string;
  photoUrl: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  marketingOptIn: boolean;
  loginCount: number;
  lastLoginAt: string | null;
  createdAt: string;
  ordersCount: number;
  totalSpent: number;
}

export interface AdminUsersStats {
  totalUsers: number;
  newLast7Days: number;
  activeLast30Days: number;
  buyersCount: number;
  optInCount: number;
}

export interface PromotionCampaignItem {
  id: string;
  subject: string;
  message: string;
  audience: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
}

interface UsersPromotionsTabProps {
  users: AdminUserItem[];
  stats: AdminUsersStats;
  campaigns: PromotionCampaignItem[];
  onToggleOptIn: (userId: string, nextValue: boolean) => Promise<void>;
  onCampaignSent: (campaign: PromotionCampaignItem) => void;
  onShowToast: (msg: string) => void;
}

const AUDIENCE_LABELS: Record<string, string> = {
  ALL: "Todos los suscritos",
  BUYERS: "Solo compradores",
  NON_BUYERS: "Registrados sin compras",
  SELECTED: "Seleccionados",
};

export function UsersPromotionsTab({
  users,
  stats,
  campaigns,
  onToggleOptIn,
  onCampaignSent,
  onShowToast,
}: UsersPromotionsTabProps) {
  const [search, setSearch] = useState("");
  const [userFilter, setUserFilter] = useState<"ALL" | "BUYERS" | "NON_BUYERS">("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Formulario de promoción
  const [audience, setAudience] = useState<"ALL" | "BUYERS" | "NON_BUYERS" | "SELECTED">("ALL");
  const [subject, setSubject] = useState("");
  const [headline, setHeadline] = useState("");
  const [message, setMessage] = useState("");
  const [ctaLabel, setCtaLabel] = useState("Ver ofertas en la tienda");
  const [ctaUrl, setCtaUrl] = useState("");
  const [sending, setSending] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === "BUYERS" && u.ordersCount === 0) return false;
      if (userFilter === "NON_BUYERS" && u.ordersCount > 0) return false;
      if (!q) return true;
      return (
        (u.name?.toLowerCase().includes(q) ?? false) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone?.toLowerCase().includes(q) ?? false) ||
        (u.city?.toLowerCase().includes(q) ?? false) ||
        (u.state?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [users, search, userFilter]);

  const targetCount = useMemo(() => {
    const subscribed = users.filter((u) => u.marketingOptIn);
    if (audience === "ALL") return subscribed.length;
    if (audience === "BUYERS") return subscribed.filter((u) => u.ordersCount > 0).length;
    if (audience === "NON_BUYERS") return subscribed.filter((u) => u.ordersCount === 0).length;
    return subscribed.filter((u) => selectedIds.includes(u.id)).length;
  }, [users, audience, selectedIds]);

  const toggleSelectUser = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allFilteredSelected =
    filteredUsers.length > 0 &&
    filteredUsers.every((u) => selectedIds.includes(u.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredUsers.map((u) => u.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredUsers.map((u) => u.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleToggleMarketing = async (user: AdminUserItem) => {
    setTogglingId(user.id);
    try {
      await onToggleOptIn(user.id, !user.marketingOptIn);
    } finally {
      setTogglingId(null);
    }
  };

  const handleSendPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (targetCount === 0) {
      alert("No hay destinatarios suscritos para la audiencia seleccionada.");
      return;
    }

    const ok = confirm(
      `¿Seguro que deseas enviar esta promoción por correo a ${targetCount} ${
        targetCount === 1 ? "usuario" : "usuarios"
      }?`
    );
    if (!ok) return;

    setSending(true);
    try {
      const res = await fetch("/api/admin/promotions/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          headline,
          message,
          ctaLabel,
          ctaUrl: ctaUrl.trim(),
          audience,
          userIds: audience === "SELECTED" ? selectedIds : [],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo enviar la promoción.");
      }

      if (data.campaign) {
        onCampaignSent(data.campaign);
      }

      setSubject("");
      setHeadline("");
      setMessage("");
      setCtaUrl("");
      onShowToast(
        `Promoción enviada a ${data.sentCount} de ${data.recipientCount} usuarios.`
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error enviando la promoción");
    } finally {
      setSending(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Nombre",
      "Email",
      "Telefono",
      "Ciudad",
      "Estado",
      "Fecha Registro",
      "Ultimo Acceso",
      "Total Accesos",
      "Compras Pagadas",
      "Total Gastado USD",
      "Suscrito Promociones",
    ];

    const escapeCsv = (val: string | number | null | undefined) => {
      const str = String(val ?? "");
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = filteredUsers.map((u) => [
      escapeCsv(u.name || "Sin nombre"),
      escapeCsv(u.email),
      escapeCsv(u.phone || ""),
      escapeCsv(u.city || ""),
      escapeCsv(u.state || ""),
      escapeCsv(new Date(u.createdAt).toLocaleString("es-VE")),
      escapeCsv(u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("es-VE") : ""),
      escapeCsv(u.loginCount),
      escapeCsv(u.ordersCount),
      escapeCsv(u.totalSpent.toFixed(2)),
      escapeCsv(u.marketingOptIn ? "Si" : "No"),
    ]);

    const csvContent =
      "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `usuarios-mitienda-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Tarjetas de métricas */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Total Registrados</span>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-950">{stats.totalUsers}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {stats.activeLast30Days} activos últimos 30 días
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Nuevos (7 días)</span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <UserPlus className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-950">{stats.newLast7Days}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Registros recientes</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Con Compras</span>
            <span className="rounded-lg bg-violet-50 p-2 text-violet-600">
              <ShoppingBag className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-950">{stats.buyersCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {Math.max(0, stats.totalUsers - stats.buyersCount)} registrados sin comprar
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Suscritos Promos</span>
            <span className="rounded-lg bg-amber-50 p-2 text-amber-600">
              <Mail className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-950">{stats.optInCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">Listos para campañas</p>
        </div>
      </div>

      {/* Contenido principal: Enviar Promoción + Tabla de Usuarios */}
      <div className="grid gap-8 lg:grid-cols-3">
        {/* Columna izquierda: Redactar Promoción + Historial */}
        <div className="space-y-6 lg:col-span-1">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Megaphone className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-950">
                  Enviar Promoción
                </h2>
                <p className="text-xs text-slate-500">
                  Campaña directa al correo de tus usuarios
                </p>
              </div>
            </div>

            <form onSubmit={handleSendPromotion} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Audiencia
                </label>
                <select
                  value={audience}
                  onChange={(e) =>
                    setAudience(
                      e.target.value as "ALL" | "BUYERS" | "NON_BUYERS" | "SELECTED"
                    )
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="ALL">Todos los suscritos ({stats.optInCount})</option>
                  <option value="BUYERS">Solo compradores</option>
                  <option value="NON_BUYERS">Registrados sin compras</option>
                  <option value="SELECTED">
                    Seleccionados manualmente ({selectedIds.length})
                  </option>
                </select>
                <p className="mt-1 text-[11px] font-medium text-indigo-700">
                  Destinatarios elegibles: <strong>{targetCount}</strong>
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Asunto del correo *
                </label>
                <input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej. 20% OFF este fin de semana"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Título destacado (opcional)
                </label>
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Ej. ¡Oferta exclusiva para ti!"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Mensaje *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Cuéntales los detalles de la promoción, cupones o nuevos productos digitales..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Texto del botón
                  </label>
                  <input
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="Ver catálogo"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Enlace (opcional)
                  </label>
                  <input
                    type="url"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="Por defecto tu tienda"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={sending || targetCount === 0}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {sending
                  ? "Enviando campaña..."
                  : `Enviar a ${targetCount} ${targetCount === 1 ? "usuario" : "usuarios"}`}
              </button>
            </form>
          </div>

          {/* Historial de campañas enviadas */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold text-slate-950">
              Campañas Enviadas ({campaigns.length})
            </h3>
            {campaigns.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no has enviado campañas promocionales.
              </p>
            ) : (
              <ul className="space-y-3">
                {campaigns.slice(0, 6).map((c) => (
                  <li
                    key={c.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <p className="font-semibold text-slate-900">{c.subject}</p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>{AUDIENCE_LABELS[c.audience] || c.audience}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        {c.sentCount}/{c.recipientCount} enviados
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {new Date(c.createdAt).toLocaleString("es-VE", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Columna derecha: Lista de usuarios registrados */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">
                Usuarios Registrados ({filteredUsers.length})
              </h2>
              <p className="text-xs text-slate-500">
                Cada persona que inicia sesión queda registrada automáticamente
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredUsers.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </button>
          </div>

          {/* Buscador y filtros */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, correo, teléfono o ciudad..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: "ALL", label: "Todos" },
                  { id: "BUYERS", label: "Compradores" },
                  { id: "NON_BUYERS", label: "Sin compras" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                    userFilter === f.id
                      ? "bg-slate-950 text-white"
                      : "text-slate-600 hover:text-slate-950"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs text-indigo-900">
              <span>
                <strong>{selectedIds.length}</strong>{" "}
                {selectedIds.length === 1 ? "usuario seleccionado" : "usuarios seleccionados"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAudience("SELECTED")}
                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                >
                  Usar en campaña
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="text-[11px] font-semibold text-indigo-700 hover:underline"
                >
                  Limpiar
                </button>
              </div>
            </div>
          )}

          {filteredUsers.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No hay usuarios registrados que coincidan con tu búsqueda.
            </p>
          ) : (
            <>
              {/* Vista móvil en tarjetas */}
              <div className="space-y-3 md:hidden">
                {filteredUsers.map((u) => {
                  const initial = (u.name?.[0] || u.email[0] || "U").toUpperCase();
                  const isChecked = selectedIds.includes(u.id);
                  const lastAccess = u.lastLoginAt || u.createdAt;

                  return (
                    <div
                      key={u.id}
                      className={`rounded-xl border p-3.5 text-xs ${
                        isChecked
                          ? "border-indigo-300 bg-indigo-50/40"
                          : "border-slate-200/80 bg-slate-50/40"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectUser(u.id)}
                          aria-label={`Seleccionar ${u.email}`}
                          className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600"
                        />
                        {u.photoUrl ? (
                          <img
                            src={u.photoUrl}
                            alt={u.name || u.email}
                            className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                            {initial}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-950">
                            {u.name || "Usuario"}
                          </p>
                          <p className="truncate text-slate-500">{u.email}</p>
                          {(u.phone || u.city) && (
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {[u.phone, u.city].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                        <div className="space-y-0.5 text-[11px] text-slate-500">
                          <p>
                            Últ.{" "}
                            {new Date(lastAccess).toLocaleDateString("es-VE", {
                              day: "2-digit",
                              month: "short",
                            })}{" "}
                            · <strong>{u.loginCount}</strong>{" "}
                            {u.loginCount === 1 ? "acceso" : "accesos"}
                          </p>
                          <p>
                            {u.ordersCount > 0 ? (
                              <span className="font-semibold text-emerald-700">
                                {u.ordersCount} compras · ${u.totalSpent.toFixed(2)}
                              </span>
                            ) : (
                              "Sin compras"
                            )}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={togglingId === u.id}
                          onClick={() => handleToggleMarketing(u)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                            u.marketingOptIn
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-100 text-slate-500"
                          }`}
                        >
                          {u.marketingOptIn ? "Suscrito" : "Pausado"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Vista escritorio en tabla */}
              <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="w-8 pb-3">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        aria-label="Seleccionar todos"
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                    </th>
                    <th className="pb-3">Usuario</th>
                    <th className="pb-3">Registro / Accesos</th>
                    <th className="pb-3">Compras</th>
                    <th className="pb-3 text-right">Promociones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const initial = (u.name?.[0] || u.email[0] || "U").toUpperCase();
                    const isChecked = selectedIds.includes(u.id);
                    const lastAccess = u.lastLoginAt || u.createdAt;

                    return (
                      <tr
                        key={u.id}
                        className={`transition hover:bg-slate-50/80 ${
                          isChecked ? "bg-indigo-50/40" : ""
                        }`}
                      >
                        <td className="py-3.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectUser(u.id)}
                            aria-label={`Seleccionar ${u.email}`}
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                          />
                        </td>
                        <td className="py-3.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            {u.photoUrl ? (
                              <img
                                src={u.photoUrl}
                                alt={u.name || u.email}
                                className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
                              />
                            ) : (
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                                {initial}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-950">
                                {u.name || "Usuario"}
                              </p>
                              <p className="truncate text-xs text-slate-500">{u.email}</p>
                              {(u.phone || u.city) && (
                                <p className="text-[11px] text-slate-400">
                                  {[u.phone, u.city].filter(Boolean).join(" · ")}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 pr-3 text-xs">
                          <p className="font-medium text-slate-800">
                            {new Date(u.createdAt).toLocaleDateString("es-VE", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                            <Clock className="h-3 w-3 text-slate-400" />
                            Últ.{" "}
                            {new Date(lastAccess).toLocaleDateString("es-VE", {
                              day: "2-digit",
                              month: "short",
                            })}{" "}
                            · <strong>{u.loginCount}</strong>{" "}
                            {u.loginCount === 1 ? "acceso" : "accesos"}
                          </p>
                        </td>
                        <td className="py-3.5 pr-3 text-xs">
                          {u.ordersCount > 0 ? (
                            <>
                              <p className="font-semibold text-emerald-700">
                                ${u.totalSpent.toFixed(2)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {u.ordersCount}{" "}
                                {u.ordersCount === 1 ? "compra" : "compras"}
                              </p>
                            </>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                              Sin compras
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 text-right">
                          <button
                            type="button"
                            disabled={togglingId === u.id}
                            onClick={() => handleToggleMarketing(u)}
                            title="Cambiar estado de suscripción a promociones"
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                              u.marketingOptIn
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200"
                            }`}
                          >
                            {u.marketingOptIn ? "Suscrito" : "Pausado"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
