"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { auth, storage } from "@/lib/firebase/client";
import { ensureServerSession, loginWithGoogle } from "@/modules/auth/auth.service";
import { Navbar } from "@/components/layout/Navbar";
import {
  UsersPromotionsTab,
  type AdminUserItem,
  type AdminUsersStats,
  type PromotionCampaignItem,
} from "@/components/admin/UsersPromotionsTab";
import {
  Plus,
  Save,
  X,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Package,
  Upload,
  Image as ImageIcon,
  ShoppingBag,
  DollarSign,
  Truck,
  MapPin,
  Copy,
  CheckCircle2,
  Send,
  FileText,
  Users,
  Sparkles,
} from "lucide-react";

interface Product {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  imageUrl: string | null;
  images: string[];
  isDigital: boolean;
  digitalType?: string;
  digitalFileUrl: string | null;
  digitalFileName: string | null;
  active: boolean;
}

interface ShippingInfo {
  name: string | null;
  phone: string | null;
  state: string | null;
  city: string | null;
  address: string | null;
  notes: string | null;
}

interface AdminOrder {
  id: string;
  status: string;
  shippingStatus: string;
  carrier: string | null;
  trackingNumber: string | null;
  shippingAdminNote: string | null;
  shipping: ShippingInfo | null;
  totalAmount: number;
  currency: string;
  createdAt: string;
  user: { name: string | null; email: string };
  items: {
    id: string;
    quantity: number;
    unitPrice: number;
    product: { name: string; isDigital?: boolean };
  }[];
  transactions: { provider: string; externalRef: string | null; status: string }[];
}

interface ImageSlot {
  file: File | null;
  preview: string | null;
  existingUrl: string | null;
}

const EMPTY_SLOTS: ImageSlot[] = [
  { file: null, preview: null, existingUrl: null },
  { file: null, preview: null, existingUrl: null },
  { file: null, preview: null, existingUrl: null },
];

const SHIPPING_STATUS_LABELS: Record<string, { label: string; badge: string }> = {
  PENDING: { label: "Por preparar", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  PREPARING: { label: "Preparando", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  SHIPPED: { label: "Enviado", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  DELIVERED: { label: "Entregado", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CANCELLED: { label: "Cancelado", badge: "bg-red-50 text-red-700 border-red-200" },
};

const COURIER_PRESETS = ["MRW", "Zoom", "Tealca", "Delivery"];

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<"PRODUCTS" | "ORDERS" | "USERS">("PRODUCTS");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [userStats, setUserStats] = useState<AdminUsersStats>({
    totalUsers: 0,
    newLast7Days: 0,
    activeLast30Days: 0,
    buyersCount: 0,
    optInCount: 0,
  });
  const [campaigns, setCampaigns] = useState<PromotionCampaignItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  // Estado de edición de producto
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isDigital, setIsDigital] = useState(false);
  const [digitalType, setDigitalType] = useState<"STATIC_PDF" | "ZODIAC_PDF">("STATIC_PDF");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("10");
  const [imageSlots, setImageSlots] = useState<ImageSlot[]>(EMPTY_SLOTS);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [existingPdfUrl, setExistingPdfUrl] = useState<string | null>(null);
  const [existingPdfName, setExistingPdfName] = useState<string | null>(null);

  // Gestión de envío (modal)
  const [managingOrder, setManagingOrder] = useState<AdminOrder | null>(null);
  const [shipFormStatus, setShipFormStatus] = useState("PENDING");
  const [orderFormStatus, setOrderFormStatus] = useState("PAID");
  const [shipFormCarrier, setShipFormCarrier] = useState("");
  const [shipFormTracking, setShipFormTracking] = useState("");
  const [shipFormNote, setShipFormNote] = useState("");
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [savingShipping, setSavingShipping] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setUnauthorized(false);
    try {
      const [prodRes, ordRes, usersRes] = await Promise.all([
        fetch("/api/admin/products"),
        fetch("/api/admin/orders"),
        fetch("/api/admin/users"),
      ]);

      if (
        [401, 403].includes(prodRes.status) ||
        [401, 403].includes(ordRes.status) ||
        [401, 403].includes(usersRes.status)
      ) {
        setUnauthorized(true);
        return;
      }

      if (prodRes.ok) {
        setProducts(await prodRes.json());
      }
      if (ordRes.ok) {
        setOrders(await ordRes.json());
      }
      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUsers(usersData.users || []);
        if (usersData.stats) setUserStats(usersData.stats);
        setCampaigns(usersData.campaigns || []);
      }
    } catch {
      setUnauthorized(true);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleUserOptIn = async (userId: string, nextValue: boolean) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, marketingOptIn: nextValue }),
    });
    if (!res.ok) {
      alert("No se pudo actualizar la suscripción del usuario.");
      return;
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, marketingOptIn: nextValue } : u))
    );
    setUserStats((prev) => ({
      ...prev,
      optInCount: prev.optInCount + (nextValue ? 1 : -1),
    }));
    showToast(
      nextValue
        ? "Usuario suscrito a promociones."
        : "Promociones pausadas para este usuario."
    );
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        await ensureServerSession(firebaseUser);
      }
      await fetchData();
    });
    return () => unsubscribe();
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const resetForm = () => {
    setEditingId(null);
    setIsDigital(false);
    setDigitalType("STATIC_PDF");
    setName("");
    setDescription("");
    setPrice("");
    setStock("10");
    setImageSlots([
      { file: null, preview: null, existingUrl: null },
      { file: null, preview: null, existingUrl: null },
      { file: null, preview: null, existingUrl: null },
    ]);
    setPdfFile(null);
    setExistingPdfUrl(null);
    setExistingPdfName(null);
    setUploadStatus("");
  };

  const startEditing = (product: Product) => {
    setEditingId(product.id);
    setIsDigital(Boolean(product.isDigital));
    setDigitalType(
      product.digitalType === "ZODIAC_PDF" ? "ZODIAC_PDF" : "STATIC_PDF"
    );
    setName(product.name);
    setDescription(product.description || "");
    setPrice(String(product.price));
    setStock(String(product.stock));
    setPdfFile(null);
    setExistingPdfUrl(product.digitalFileUrl || null);
    setExistingPdfName(product.digitalFileName || null);

    const currentImages =
      product.images && product.images.length > 0
        ? product.images
        : product.imageUrl
        ? [product.imageUrl]
        : [];

    setImageSlots(
      [0, 1, 2].map((idx) => ({
        file: null,
        preview: currentImages[idx] || null,
        existingUrl: currentImages[idx] || null,
      }))
    );
  };

  const handlePdfFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdfMime = file.type === "application/pdf";
    const isPdfExt = file.name.toLowerCase().endsWith(".pdf");
    if (!isPdfMime && !isPdfExt) {
      alert("Por favor selecciona un archivo PDF válido (.pdf).");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      alert("El archivo PDF debe pesar menos de 20 MB para poder enviarse por correo.");
      return;
    }

    setPdfFile(file);
  };

  const removePdfFile = () => {
    setPdfFile(null);
    setExistingPdfUrl(null);
    setExistingPdfName(null);
  };

  const handleSlotFileChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Por favor selecciona una imagen válida (JPG, PNG, WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert("Cada imagen debe pesar menos de 5 MB.");
      return;
    }

    setImageSlots((prev) =>
      prev.map((slot, i) =>
        i === index ? { file, preview: URL.createObjectURL(file), existingUrl: null } : slot
      )
    );
  };

  const removeSlotImage = (index: number) => {
    setImageSlots((prev) =>
      prev.map((slot, i) =>
        i === index ? { file: null, preview: null, existingUrl: null } : slot
      )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDigital && digitalType === "STATIC_PDF" && !pdfFile && !existingPdfUrl) {
      alert("Por favor sube el archivo PDF del producto digital.");
      return;
    }

    setSaving(true);
    setUploadStatus("");

    try {
      const finalUrls: string[] = [];

      for (let i = 0; i < imageSlots.length; i++) {
        const slot = imageSlots[i];
        if (slot.file) {
          setUploadStatus(
            isDigital && i === 0 ? "Subiendo portada..." : `Subiendo imagen ${i + 1}...`
          );
          const cleanName = slot.file.name.replace(/[^a-zA-Z0-9.]/g, "_");
          const storageRef = ref(storage, `ecommerce-products/${Date.now()}-${i}-${cleanName}`);
          const snapshot = await uploadBytes(storageRef, slot.file);
          const url = await getDownloadURL(snapshot.ref);
          finalUrls.push(url);
        } else if (slot.existingUrl) {
          finalUrls.push(slot.existingUrl);
        }
      }

      const isStaticPdf = isDigital && digitalType === "STATIC_PDF";
      let finalPdfUrl: string | null = isStaticPdf ? existingPdfUrl : null;
      let finalPdfName: string | null = isStaticPdf ? existingPdfName : null;

      if (isStaticPdf && pdfFile) {
        setUploadStatus("Subiendo archivo PDF...");
        const cleanPdfName = pdfFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const pdfStorageRef = ref(
          storage,
          `ecommerce-digital/${Date.now()}-${crypto.randomUUID()}-${cleanPdfName}`
        );
        const pdfSnapshot = await uploadBytes(pdfStorageRef, pdfFile, {
          contentType: "application/pdf",
        });
        finalPdfUrl = await getDownloadURL(pdfSnapshot.ref);
        finalPdfName = pdfFile.name;
      }

      setUploadStatus(editingId ? "Actualizando producto..." : "Guardando producto...");

      const payload = {
        name,
        description,
        price: parseFloat(price),
        stock: isDigital ? 999 : parseInt(stock, 10),
        images: finalUrls,
        isDigital,
        digitalType: isDigital ? digitalType : "STATIC_PDF",
        digitalFileUrl: finalPdfUrl,
        digitalFileName: finalPdfName,
      };

      if (editingId) {
        const res = await fetch(`/api/admin/products/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al actualizar producto");
        setProducts((prev) => prev.map((p) => (p.id === data.id ? data : p)));
        showToast("Producto actualizado correctamente.");
      } else {
        const res = await fetch("/api/admin/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            active: true,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al guardar producto");
        setProducts((prev) => [data, ...prev]);
        showToast(
          isDigital
            ? "Producto digital PDF publicado correctamente."
            : "Producto publicado correctamente."
        );
      }

      resetForm();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error inesperado al guardar");
    } finally {
      setSaving(false);
      setUploadStatus("");
    }
  };

  const toggleActive = async (product: Product) => {
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !product.active }),
    });
    if (res.ok) {
      const updated = await res.json();
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("¿Seguro que deseas eliminar este producto?")) return;
    const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error);
      return;
    }
    if (editingId === id) resetForm();
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    const res = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, status: newStatus, notifyCustomer: true }),
    });
    if (res.ok) {
      const data = await res.json();
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: data.status,
                shippingStatus: data.shippingStatus || o.shippingStatus,
              }
            : o
        )
      );
      showToast(
        data.emailSent
          ? "Estado actualizado y correo enviado al comprador."
          : "Estado actualizado."
      );
    } else {
      alert("No se pudo actualizar el estado de la orden.");
    }
  };

  const openShippingManager = (order: AdminOrder) => {
    setManagingOrder(order);
    setOrderFormStatus(order.status);
    setShipFormStatus(order.shippingStatus || "PENDING");
    setShipFormCarrier(order.carrier || "");
    setShipFormTracking(order.trackingNumber || "");
    setShipFormNote(order.shippingAdminNote || "");
    setNotifyCustomer(true);
  };

  const handleSaveShippingModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingOrder) return;
    setSavingShipping(true);

    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: managingOrder.id,
          status: orderFormStatus,
          shippingStatus: shipFormStatus,
          carrier: shipFormCarrier.trim() || null,
          trackingNumber: shipFormTracking.trim() || null,
          shippingAdminNote: shipFormNote.trim() || null,
          notifyCustomer,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error actualizando envío");

      setOrders((prev) =>
        prev.map((o) =>
          o.id === managingOrder.id
            ? {
                ...o,
                status: data.status,
                shippingStatus: data.shippingStatus,
                carrier: data.carrier,
                trackingNumber: data.trackingNumber,
                shippingAdminNote: data.shippingAdminNote,
              }
            : o
        )
      );

      setManagingOrder(null);
      showToast(
        data.emailSent
          ? "Envío actualizado y notificación enviada al comprador."
          : "Envío actualizado correctamente."
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Error inesperado");
    } finally {
      setSavingShipping(false);
    }
  };

  const handleCopyAddress = async (order: AdminOrder) => {
    if (!order.shipping) return;
    const lines = [
      `Orden #${order.id.slice(-8)}`,
      `Recibe: ${order.shipping.name || order.user.name || ""}`,
      `Teléfono: ${order.shipping.phone || ""}`,
      `Destino: ${[order.shipping.city, order.shipping.state].filter(Boolean).join(", ")}`,
      `Dirección: ${order.shipping.address || ""}`,
      order.shipping.notes ? `Referencia: ${order.shipping.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    await navigator.clipboard.writeText(lines);
    setCopiedOrderId(order.id);
    setTimeout(() => setCopiedOrderId(null), 1500);
  };

  const totalRevenue = orders
    .filter((o) => ["PAID", "SHIPPED", "DELIVERED"].includes(o.status))
    .reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-50/50 via-slate-50 to-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-3 py-6 sm:px-4 sm:py-10">
        {toastMsg && (
          <div className="fixed bottom-4 left-3 right-3 z-50 flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-xl sm:bottom-5 sm:left-auto sm:right-5 sm:text-sm">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-950 to-indigo-700 text-white shadow-sm">
              <Package className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">
                Panel de Administración
              </h1>
              <p className="text-xs text-slate-500">
                Gestiona inventario, envíos y promociones
              </p>
            </div>
          </div>

          <div className="grid w-full grid-cols-3 gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-sm md:flex md:w-auto">
            <button
              onClick={() => setActiveTab("PRODUCTS")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition sm:px-4 sm:py-1.5 sm:text-sm ${
                activeTab === "PRODUCTS"
                  ? "bg-slate-950 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Package className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate">Inventario ({products.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("ORDERS")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition sm:px-4 sm:py-1.5 sm:text-sm ${
                activeTab === "ORDERS"
                  ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate sm:hidden">Ventas ({orders.length})</span>
              <span className="hidden sm:inline">Ventas y Envíos ({orders.length})</span>
            </button>
            <button
              onClick={() => setActiveTab("USERS")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition sm:px-4 sm:py-1.5 sm:text-sm ${
                activeTab === "USERS"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
              <span className="truncate sm:hidden">Usuarios ({userStats.totalUsers})</span>
              <span className="hidden sm:inline">
                Usuarios y Promos ({userStats.totalUsers})
              </span>
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-slate-500">Verificando permisos y cargando datos...</p>
        ) : unauthorized ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700">
            <p>
              Acceso denegado. Inicia sesión con el correo configurado en{" "}
              <code className="font-mono">ADMIN_EMAILS</code>.
            </p>
            <button
              type="button"
              onClick={async () => {
                const user = await loginWithGoogle();
                if (user) {
                  await ensureServerSession(user, true);
                  await fetchData();
                }
              }}
              className="mt-4 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600"
            >
              Iniciar sesión con Google
            </button>
          </div>
        ) : activeTab === "PRODUCTS" ? (
          <div className="grid gap-8 lg:grid-cols-3">
            {/* Formulario */}
            <div className="h-fit rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-1">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-950">
                  {editingId ? "Editar Producto" : "Nuevo Producto"}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancelar
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Selector de tipo de producto */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Tipo de Producto
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsDigital(false);
                        setDigitalType("STATIC_PDF");
                      }}
                      className={`flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-semibold transition ${
                        !isDigital
                          ? "bg-white text-slate-950 shadow-xs"
                          : "text-slate-600 hover:text-slate-950"
                      }`}
                    >
                      <Package className="h-3.5 w-3.5 shrink-0" />
                      Físico
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDigital(true);
                        setDigitalType("STATIC_PDF");
                        setStock("999");
                      }}
                      className={`flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-semibold transition ${
                        isDigital && digitalType === "STATIC_PDF"
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-950"
                      }`}
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" />
                      PDF Fijo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDigital(true);
                        setDigitalType("ZODIAC_PDF");
                        setStock("999");
                      }}
                      className={`flex items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-semibold transition ${
                        isDigital && digitalType === "ZODIAC_PDF"
                          ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-950"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      Zodiacal
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    {isDigital
                      ? "Portada y vistas previas (hasta 3)"
                      : "Imágenes del Producto (hasta 3)"}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {imageSlots.map((slot, index) => (
                      <div key={index} className="relative">
                        {slot.preview ? (
                          <div className="group relative h-24 w-full overflow-hidden rounded-xl border border-slate-200 bg-white">
                            <img
                              src={slot.preview}
                              alt={`Foto ${index + 1}`}
                              className="h-full w-full object-contain p-1"
                            />
                            <button
                              type="button"
                              onClick={() => removeSlotImage(index)}
                              title="Quitar imagen"
                              className="absolute right-1 top-1 rounded-full bg-slate-950/75 p-1 text-white transition hover:bg-red-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                            {index === 0 && (
                              <span className="absolute bottom-1 left-1 rounded bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-medium text-white">
                                {isDigital ? "Portada" : "Principal"}
                              </span>
                            )}
                          </div>
                        ) : (
                          <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-2 text-center text-slate-500 transition hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-600">
                            <Upload className="mb-1 h-4 w-4" />
                            <span className="text-[10px] font-medium">
                              {index === 0
                                ? isDigital
                                  ? "Portada *"
                                  : "Foto 1 *"
                                : `Foto ${index + 1}`}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleSlotFileChange(index, e)}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cargador de PDF o info de generación automática zodiacal */}
                {isDigital && digitalType === "ZODIAC_PDF" ? (
                  <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-3.5 text-xs text-violet-950">
                    <div className="flex items-start gap-2">
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                      <div>
                        <p className="font-bold text-violet-900">
                          PDF Zodiacal Personalizado Automático
                        </p>
                        <p className="mt-1 leading-relaxed text-violet-800">
                          No necesitas subir ningún PDF. Al verificarse el pago, la tienda
                          pedirá al cliente su <strong>Nombre</strong> y{" "}
                          <strong>Fecha de nacimiento</strong>, calculará su signo zodiacal y
                          generará + enviará por correo un PDF de 8 páginas con su pronóstico mes
                          por mes (Enero a Diciembre).
                        </p>
                      </div>
                    </div>
                  </div>
                ) : isDigital && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Archivo PDF descargable *
                    </label>
                    {pdfFile || existingPdfUrl ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2.5 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                          <span className="truncate font-semibold text-indigo-950">
                            {pdfFile ? pdfFile.name : existingPdfName || "Archivo PDF cargado"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={removePdfFile}
                          title="Quitar PDF"
                          className="rounded-lg p-1 text-indigo-700 transition hover:bg-red-100 hover:text-red-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/30 px-4 py-5 text-center text-indigo-700 transition hover:border-indigo-400 hover:bg-indigo-50/70">
                        <FileText className="mb-1.5 h-6 w-6" />
                        <span className="text-xs font-semibold">
                          Haz clic para subir el archivo PDF
                        </span>
                        <span className="mt-0.5 text-[11px] text-slate-500">
                          Formato .pdf · Máximo 20 MB
                        </span>
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={handlePdfFileChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                  <input
                    required
                    placeholder="Ej. Cafetera Espresso Digital"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Descripción
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Características principales..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Precio (USD) *
                    </label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="49.99"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      {isDigital ? "Disponibilidad" : "Stock *"}
                    </label>
                    {isDigital ? (
                      <div className="flex h-[38px] items-center gap-1.5 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 text-xs font-semibold text-indigo-700">
                        <FileText className="h-3.5 w-3.5" />
                        Descarga ilimitada
                      </div>
                    ) : (
                      <input
                        required
                        type="number"
                        min="0"
                        value={stock}
                        onChange={(e) => setStock(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />
                    )}
                  </div>
                </div>

                <button
                  disabled={saving}
                  type="submit"
                  className={`flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white shadow-sm transition disabled:opacity-50 ${
                    editingId
                      ? "bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700"
                      : "bg-slate-950 hover:bg-indigo-600"
                  }`}
                >
                  {editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {saving
                    ? uploadStatus || "Procesando..."
                    : editingId
                    ? "Guardar Cambios"
                    : "Publicar Producto"}
                </button>
              </form>
            </div>

            {/* Tabla / Tarjetas de Inventario */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6 lg:col-span-2">
              <h2 className="mb-4 text-lg font-semibold text-slate-950">
                Inventario ({products.length})
              </h2>

              {products.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No hay productos todavía. Crea el primero usando el formulario de la izquierda.
                </p>
              ) : (
                <>
                  {/* Vista móvil en tarjetas */}
                  <div className="space-y-3 md:hidden">
                    {products.map((p) => {
                      const photoCount = p.images?.length || (p.imageUrl ? 1 : 0);
                      return (
                        <div
                          key={p.id}
                          className={`rounded-xl border p-3.5 ${
                            editingId === p.id
                              ? "border-indigo-300 bg-indigo-50/50"
                              : "border-slate-200/80 bg-slate-50/40"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {p.imageUrl ? (
                              <img
                                src={p.imageUrl}
                                alt={p.name}
                                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1"
                              />
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                                <ImageIcon className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-semibold text-slate-950">
                                  {p.name}
                                </p>
                                {p.isDigital && (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                    <FileText className="h-2.5 w-2.5" />
                                    PDF
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 truncate text-xs text-slate-400">
                                {p.isDigital
                                  ? p.digitalFileName || "Archivo PDF"
                                  : `${photoCount} ${photoCount === 1 ? "foto" : "fotos"}`}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-bold text-slate-900">
                                  ${p.price.toFixed(2)}
                                </span>
                                <span className="text-slate-400">•</span>
                                <span className="text-slate-600">
                                  {p.isDigital ? "Digital" : `${p.stock} uds.`}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    p.active
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-slate-200 text-slate-600"
                                  }`}
                                >
                                  {p.active ? "Activo" : "Oculto"}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-200/70 pt-2.5">
                            <button
                              onClick={() => startEditing(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </button>
                            <button
                              onClick={() => toggleActive(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                            >
                              {p.active ? (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" />
                                  Ocultar
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3.5 w-3.5" />
                                  Mostrar
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => handleDelete(p.id)}
                              aria-label="Eliminar producto"
                              className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
                        <th className="pb-3">Producto</th>
                        <th className="pb-3">Precio</th>
                        <th className="pb-3">Stock</th>
                        <th className="pb-3">Estado</th>
                        <th className="pb-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products.map((p) => {
                        const photoCount = p.images?.length || (p.imageUrl ? 1 : 0);
                        return (
                          <tr
                            key={p.id}
                            className={`transition hover:bg-slate-50/80 ${
                              editingId === p.id ? "bg-indigo-50/60" : ""
                            }`}
                          >
                            <td className="py-3">
                              <div className="flex items-center gap-3">
                                {p.imageUrl ? (
                                  <img
                                    src={p.imageUrl}
                                    alt={p.name}
                                    className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-contain p-0.5"
                                  />
                                ) : (
                                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                                    <ImageIcon className="h-4 w-4" />
                                  </div>
                                )}
                                <div>
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-medium text-slate-950">{p.name}</p>
                                    {p.isDigital && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                        <FileText className="h-2.5 w-2.5" />
                                        PDF
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-400">
                                    {p.isDigital
                                      ? p.digitalFileName || "Archivo PDF"
                                      : `${photoCount} ${photoCount === 1 ? "foto" : "fotos"}`}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 font-medium text-slate-900">
                              ${p.price.toFixed(2)}
                            </td>
                            <td className="py-3 text-slate-700">
                              {p.isDigital ? (
                                <span className="text-xs font-semibold text-indigo-600">
                                  Digital
                                </span>
                              ) : (
                                `${p.stock} uds.`
                              )}
                            </td>
                            <td className="py-3">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  p.active
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {p.active ? "Activo" : "Oculto"}
                              </span>
                            </td>
                            <td className="py-3 text-right">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  onClick={() => startEditing(p)}
                                  title="Editar producto"
                                  className="rounded-lg p-1.5 text-indigo-600 transition hover:bg-indigo-50"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => toggleActive(p)}
                                  title={p.active ? "Ocultar de tienda" : "Mostrar en tienda"}
                                  className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100"
                                >
                                  {p.active ? (
                                    <EyeOff className="h-4 w-4" />
                                  ) : (
                                    <Eye className="h-4 w-4" />
                                  )}
                                </button>
                                <button
                                  onClick={() => handleDelete(p.id)}
                                  title="Eliminar"
                                  className="rounded-lg p-1.5 text-red-500 transition hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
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
        ) : activeTab === "ORDERS" ? (
          /* Pestaña de Ventas / Órdenes y Envíos */
          <div className="space-y-6">
            {/* Tarjetas de Resumen */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold uppercase">Ingresos Confirmados</span>
                  <span className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
                    <DollarSign className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-950">
                  ${totalRevenue.toFixed(2)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold uppercase">Total de Órdenes</span>
                  <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                    <ShoppingBag className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-950">{orders.length}</p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-semibold uppercase">Por Despachar</span>
                  <span className="rounded-lg bg-amber-50 p-2 text-amber-600">
                    <Truck className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-950">
                  {
                    orders.filter(
                      (o) =>
                        o.status === "PAID" &&
                        ["PENDING", "PREPARING"].includes(o.shippingStatus)
                    ).length
                  }
                </p>
              </div>
            </div>

            {/* Tabla / Tarjetas de Órdenes */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6">
              <h2 className="mb-4 text-lg font-semibold text-slate-950">
                Órdenes Recibidas ({orders.length})
              </h2>

              {orders.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Aún no se han registrado compras en la tienda.
                </p>
              ) : (
                <>
                  {/* Vista móvil en tarjetas */}
                  <div className="space-y-3.5 md:hidden">
                    {orders.map((order) => {
                      const tx = order.transactions[0];
                      const shipInfo =
                        SHIPPING_STATUS_LABELS[order.shippingStatus] || {
                          label: order.shippingStatus,
                          badge: "bg-slate-100 text-slate-700 border-slate-200",
                        };

                      return (
                        <div
                          key={order.id}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-2.5">
                            <div>
                              <p className="font-mono font-bold text-slate-950">
                                #{order.id.slice(-8)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {new Date(order.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-bold text-slate-950">
                                ${order.totalAmount.toFixed(2)}
                              </p>
                              <span
                                className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${shipInfo.badge}`}
                              >
                                {shipInfo.label}
                              </span>
                            </div>
                          </div>

                          <div className="mt-2.5 space-y-2 text-slate-700">
                            <div>
                              <p className="font-semibold text-slate-950">
                                {order.user.name || "Cliente"}
                              </p>
                              <p className="truncate text-slate-500">{order.user.email}</p>
                            </div>

                            <ul className="rounded-lg bg-white px-2.5 py-2 text-slate-700">
                              {order.items.map((item) => (
                                <li key={item.id}>
                                  <strong>{item.quantity}x</strong> {item.product.name}
                                </li>
                              ))}
                            </ul>

                            {order.shipping?.address ? (
                              <div className="rounded-lg border border-slate-200/70 bg-white p-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1 font-semibold text-slate-900">
                                    <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                                    {order.shipping.name} ({order.shipping.phone})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyAddress(order)}
                                    className="rounded-md bg-slate-100 p-1 text-slate-600"
                                  >
                                    {copiedOrderId === order.id ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </div>
                                <p className="mt-1 text-slate-600">{order.shipping.address}</p>
                                <p className="font-medium text-indigo-700">
                                  {order.shipping.city}, {order.shipping.state}
                                </p>
                              </div>
                            ) : order.items.every((i) => i.product.isDigital) ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
                                <FileText className="h-3 w-3" />
                                Entrega Digital (PDF)
                              </span>
                            ) : null}

                            {tx && (
                              <p className="truncate text-[11px] text-slate-500">
                                <strong>{tx.provider}</strong>
                                {tx.externalRef ? ` · ${tx.externalRef}` : ""}
                              </p>
                            )}
                          </div>

                          <div className="mt-3 flex items-center gap-2 border-t border-slate-200/70 pt-3">
                            <select
                              value={order.status}
                              onChange={(e) => handleStatusChange(order.id, e.target.value)}
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none"
                            >
                              <option value="PENDING">PENDING</option>
                              <option value="PAID">PAID</option>
                              <option value="SHIPPED">SHIPPED</option>
                              <option value="DELIVERED">DELIVERED</option>
                              <option value="CANCELLED">CANCELLED</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => openShippingManager(order)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white"
                            >
                              <Truck className="h-3.5 w-3.5" />
                              Gestionar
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
                        <th className="pb-3">Orden</th>
                        <th className="pb-3">Cliente</th>
                        <th className="pb-3">Dirección de Envío</th>
                        <th className="pb-3">Productos</th>
                        <th className="pb-3">Pago</th>
                        <th className="pb-3">Estado</th>
                        <th className="pb-3 text-right">Envío</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.map((order) => {
                        const tx = order.transactions[0];
                        const shipInfo =
                          SHIPPING_STATUS_LABELS[order.shippingStatus] || {
                            label: order.shippingStatus,
                            badge: "bg-slate-100 text-slate-700 border-slate-200",
                          };

                        return (
                          <tr key={order.id} className="align-top transition hover:bg-slate-50/80">
                            <td className="py-3.5">
                              <p className="font-mono text-xs font-semibold text-slate-950">
                                #{order.id.slice(-8)}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {new Date(order.createdAt).toLocaleDateString()}
                              </p>
                              <p className="mt-1 font-semibold text-slate-900">
                                ${order.totalAmount.toFixed(2)}
                              </p>
                            </td>
                            <td className="py-3.5">
                              <p className="font-medium text-slate-950">
                                {order.user.name || "Cliente"}
                              </p>
                              <p className="text-xs text-slate-500">{order.user.email}</p>
                            </td>
                            <td className="py-3.5 max-w-[230px]">
                              {order.shipping?.address ? (
                                <div className="space-y-0.5 text-xs text-slate-600">
                                  <div className="flex items-center gap-1 font-semibold text-slate-900">
                                    <MapPin className="h-3 w-3 shrink-0 text-indigo-600" />
                                    <span className="truncate">{order.shipping.name}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyAddress(order)}
                                      title="Copiar dirección completa"
                                      className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-800"
                                    >
                                      {copiedOrderId === order.id ? (
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                      ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </div>
                                  <p>{order.shipping.phone}</p>
                                  <p className="line-clamp-2 text-slate-700">
                                    {order.shipping.address}
                                  </p>
                                  <p className="font-medium text-indigo-700">
                                    {order.shipping.city}, {order.shipping.state}
                                  </p>
                                </div>
                              ) : order.items.every((i) => i.product.isDigital) ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                                  <FileText className="h-3 w-3" />
                                  Entrega Digital (PDF)
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">Sin dirección</span>
                              )}
                            </td>
                            <td className="py-3.5">
                              <ul className="space-y-0.5 text-xs text-slate-700">
                                {order.items.map((item) => (
                                  <li key={item.id}>
                                    {item.quantity}x {item.product.name}
                                  </li>
                                ))}
                              </ul>
                            </td>
                            <td className="py-3.5 text-xs">
                              {tx ? (
                                <>
                                  <p className="font-medium text-slate-800">{tx.provider}</p>
                                  {tx.externalRef && (
                                    <p className="max-w-[110px] truncate font-mono text-[11px] text-slate-500">
                                      {tx.externalRef}
                                    </p>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-400">Sin registro</span>
                              )}
                            </td>
                            <td className="py-3.5">
                              <select
                                value={order.status}
                                onChange={(e) => handleStatusChange(order.id, e.target.value)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none transition focus:border-indigo-500"
                              >
                                <option value="PENDING">PENDING</option>
                                <option value="PAID">PAID</option>
                                <option value="SHIPPED">SHIPPED</option>
                                <option value="DELIVERED">DELIVERED</option>
                                <option value="CANCELLED">CANCELLED</option>
                              </select>
                            </td>
                            <td className="py-3.5 text-right">
                              <div className="flex flex-col items-end gap-1.5">
                                <span
                                  className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${shipInfo.badge}`}
                                >
                                  {shipInfo.label}
                                </span>
                                {order.trackingNumber && (
                                  <span className="font-mono text-[10px] text-slate-500">
                                    {order.carrier ? `${order.carrier}: ` : ""}
                                    {order.trackingNumber}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openShippingManager(order)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                                >
                                  <Truck className="h-3.5 w-3.5" />
                                  Gestionar
                                </button>
                              </div>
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
        ) : activeTab === "USERS" ? (
          <UsersPromotionsTab
            users={users}
            stats={userStats}
            campaigns={campaigns}
            onToggleOptIn={handleToggleUserOptIn}
            onCampaignSent={(campaign) =>
              setCampaigns((prev) => [campaign, ...prev])
            }
            onShowToast={showToast}
          />
        ) : null}
      </main>

      {/* Modal de Gestión de Envío y Notificación */}
      {managingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-950">
                  Gestionar Envío #{managingOrder.id.slice(-8)}
                </h3>
                <p className="text-xs text-slate-500">
                  Comprador: {managingOrder.user.name || managingOrder.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagingOrder(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {managingOrder.shipping?.address && (
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  {managingOrder.shipping.name} — {managingOrder.shipping.phone}
                </p>
                <p className="mt-0.5">{managingOrder.shipping.address}</p>
                <p className="font-medium text-indigo-700">
                  {managingOrder.shipping.city}, {managingOrder.shipping.state}
                </p>
              </div>
            )}

            <form onSubmit={handleSaveShippingModal} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Estado del Envío
                  </label>
                  <select
                    value={shipFormStatus}
                    onChange={(e) => setShipFormStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="PENDING">Por preparar</option>
                    <option value="PREPARING">Preparando</option>
                    <option value="SHIPPED">Enviado</option>
                    <option value="DELIVERED">Entregado</option>
                    <option value="CANCELLED">Cancelado</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                    Estado de Orden
                  </label>
                  <select
                    value={orderFormStatus}
                    onChange={(e) => setOrderFormStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="PAID">PAID</option>
                    <option value="SHIPPED">SHIPPED</option>
                    <option value="DELIVERED">DELIVERED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-bold uppercase text-slate-600">
                    Empresa / Courier
                  </label>
                  <div className="flex gap-1">
                    {COURIER_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setShipFormCarrier(c)}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-indigo-100 hover:text-indigo-700"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={shipFormCarrier}
                  onChange={(e) => setShipFormCarrier(e.target.value)}
                  placeholder="Ej. MRW, Zoom, Tealca, Delivery"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  N.° de Guía / Tracking
                </label>
                <input
                  type="text"
                  value={shipFormTracking}
                  onChange={(e) => setShipFormTracking(e.target.value)}
                  placeholder="Ej. 800123456789"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-600">
                  Nota de actividad para el comprador
                </label>
                <textarea
                  rows={2}
                  value={shipFormNote}
                  onChange={(e) => setShipFormNote(e.target.value)}
                  placeholder="Ej. Despachado hoy a las 2:00 PM hacia la agencia indicada."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2.5 text-xs font-medium text-indigo-950">
                <input
                  type="checkbox"
                  checked={notifyCustomer}
                  onChange={(e) => setNotifyCustomer(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Enviar correo automático de actividad al comprador
              </label>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setManagingOrder(null)}
                  className="w-1/3 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingShipping}
                  className="flex w-2/3 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-700 hover:to-violet-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {savingShipping ? "Guardando..." : "Guardar y Notificar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}