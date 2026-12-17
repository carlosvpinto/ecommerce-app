"use client";

import { useEffect, useState } from "react";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "@/lib/firebase/client";
import { Navbar } from "@/components/layout/Navbar";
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
  active: boolean;
}

interface AdminOrder {
  id: string;
  status: string;
  totalAmount: number;
  currency: string;
  createdAt: string;
  user: { name: string | null; email: string };
  items: { id: string; quantity: number; unitPrice: number; product: { name: string } }[];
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

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<"PRODUCTS" | "ORDERS">("PRODUCTS");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");

  // Estado de edición de producto
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("10");
  const [imageSlots, setImageSlots] = useState<ImageSlot[]>(EMPTY_SLOTS);

  const fetchData = async () => {
    setLoading(true);
    const [prodRes, ordRes] = await Promise.all([
      fetch("/api/admin/products"),
      fetch("/api/admin/orders"),
    ]);

    if (prodRes.status === 403 || ordRes.status === 403) {
      setUnauthorized(true);
      setLoading(false);
      return;
    }

    if (prodRes.ok) {
      setProducts(await prodRes.json());
    }
    if (ordRes.ok) {
      setOrders(await ordRes.json());
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setPrice("");
    setStock("10");
    setImageSlots([
      { file: null, preview: null, existingUrl: null },
      { file: null, preview: null, existingUrl: null },
      { file: null, preview: null, existingUrl: null },
    ]);
    setUploadStatus("");
  };

  const startEditing = (product: Product) => {
    setEditingId(product.id);
    setName(product.name);
    setDescription(product.description || "");
    setPrice(String(product.price));
    setStock(String(product.stock));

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
    setSaving(true);
    setUploadStatus("");

    try {
      const finalUrls: string[] = [];

      for (let i = 0; i < imageSlots.length; i++) {
        const slot = imageSlots[i];
        if (slot.file) {
          setUploadStatus(`Subiendo imagen ${i + 1}...`);
          const cleanName = slot.file.name.replace(/[^a-zA-Z0-9.]/g, "_");
          const storageRef = ref(storage, `ecommerce-products/${Date.now()}-${i}-${cleanName}`);
          const snapshot = await uploadBytes(storageRef, slot.file);
          const url = await getDownloadURL(snapshot.ref);
          finalUrls.push(url);
        } else if (slot.existingUrl) {
          finalUrls.push(slot.existingUrl);
        }
      }

      setUploadStatus(editingId ? "Actualizando producto..." : "Guardando producto...");

      if (editingId) {
        const res = await fetch(`/api/admin/products/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description,
            price: parseFloat(price),
            stock: parseInt(stock, 10),
            images: finalUrls,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al actualizar producto");
        setProducts((prev) => prev.map((p) => (p.id === data.id ? data : p)));
      } else {
        const res = await fetch("/api/admin/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            description,
            price: parseFloat(price),
            stock: parseInt(stock, 10),
            images: finalUrls,
            active: true,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error al guardar producto");
        setProducts((prev) => [data, ...prev]);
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
      body: JSON.stringify({ orderId, status: newStatus }),
    });
    if (res.ok) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
      );
    } else {
      alert("No se pudo actualizar el estado de la orden.");
    }
  };

  const totalRevenue = orders
    .filter((o) => ["PAID", "SHIPPED", "DELIVERED"].includes(o.status))
    .reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Package className="h-6 w-6 text-slate-900" />
            <h1 className="text-2xl font-bold text-slate-900">Panel de Administración</h1>
          </div>

          <div className="flex rounded-lg border bg-white p-1 shadow-sm">
            <button
              onClick={() => setActiveTab("PRODUCTS")}
              className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition ${
                activeTab === "PRODUCTS"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Package className="h-4 w-4" />
              Inventario ({products.length})
            </button>
            <button
              onClick={() => setActiveTab("ORDERS")}
              className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition ${
                activeTab === "ORDERS"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ShoppingBag className="h-4 w-4" />
              Ventas ({orders.length})
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-slate-500">Verificando permisos y cargando datos...</p>
        ) : unauthorized ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
            Acceso denegado. Inicia sesión con el correo configurado en{" "}
            <code className="font-mono">ADMIN_EMAILS</code>.
          </div>
        ) : activeTab === "PRODUCTS" ? (
          <div className="grid gap-8 lg:grid-cols-3">
            {/* Formulario */}
            <div className="rounded-xl border bg-white p-6 shadow-sm lg:col-span-1">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingId ? "Editar Producto" : "Nuevo Producto"}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                    Cancelar
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Imágenes del Producto (hasta 3)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {imageSlots.map((slot, index) => (
                      <div key={index} className="relative">
                        {slot.preview ? (
                          <div className="group relative h-24 w-full overflow-hidden rounded-lg border bg-white">
                            <img
                              src={slot.preview}
                              alt={`Foto ${index + 1}`}
                              className="h-full w-full object-contain p-1"
                            />
                            <button
                              type="button"
                              onClick={() => removeSlotImage(index)}
                              title="Quitar imagen"
                              className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white hover:bg-red-600"
                            >
                              <X className="h-3 w-3" />
                            </button>
                            {index === 0 && (
                              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] text-white">
                                Principal
                              </span>
                            )}
                          </div>
                        ) : (
                          <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-2 text-center text-slate-500 transition hover:border-slate-400 hover:bg-slate-100">
                            <Upload className="mb-1 h-4 w-4" />
                            <span className="text-[10px] font-medium">
                              {index === 0 ? "Foto 1 *" : `Foto ${index + 1}`}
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

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nombre *</label>
                  <input
                    required
                    placeholder="Ej. Cafetera Espresso Digital"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Descripción</label>
                  <textarea
                    rows={2}
                    placeholder="Características principales..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Precio (USD) *</label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="49.99"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Stock *</label>
                    <input
                      required
                      type="number"
                      min="0"
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      className="w-full rounded-lg border px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <button
                  disabled={saving}
                  type="submit"
                  className={`flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium text-white disabled:opacity-50 ${
                    editingId
                      ? "bg-indigo-600 hover:bg-indigo-700"
                      : "bg-slate-900 hover:bg-slate-800"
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

            {/* Tabla de Inventario */}
            <div className="rounded-xl border bg-white p-6 shadow-sm lg:col-span-2">
              <h2 className="mb-4 text-lg font-semibold text-slate-900">
                Inventario ({products.length})
              </h2>

              {products.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No hay productos todavía. Crea el primero usando el formulario de la izquierda.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b text-xs uppercase text-slate-500">
                      <tr>
                        <th className="pb-3">Producto</th>
                        <th className="pb-3">Precio</th>
                        <th className="pb-3">Stock</th>
                        <th className="pb-3">Estado</th>
                        <th className="pb-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {products.map((p) => {
                        const photoCount = p.images?.length || (p.imageUrl ? 1 : 0);
                        return (
                          <tr
                            key={p.id}
                            className={editingId === p.id ? "bg-indigo-50/50" : undefined}
                          >
                            <td className="py-3">
                              <div className="flex items-center gap-3">
                                {p.imageUrl ? (
                                  <img
                                    src={p.imageUrl}
                                    alt={p.name}
                                    className="h-10 w-10 rounded-lg border bg-white object-contain p-0.5"
                                  />
                                ) : (
                                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                    <ImageIcon className="h-4 w-4" />
                                  </div>
                                )}
                                <div>
                                  <p className="font-medium text-slate-900">{p.name}</p>
                                  <p className="text-xs text-slate-400">
                                    {photoCount} {photoCount === 1 ? "foto" : "fotos"}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3">${p.price.toFixed(2)}</td>
                            <td className="py-3">{p.stock} uds.</td>
                            <td className="py-3">
                              <span
                                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                  p.active
                                    ? "bg-emerald-100 text-emerald-700"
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
                                  className="rounded p-1.5 text-indigo-600 hover:bg-indigo-50"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => toggleActive(p)}
                                  title={p.active ? "Ocultar de tienda" : "Mostrar en tienda"}
                                  className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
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
                                  className="rounded p-1.5 text-red-500 hover:bg-red-50"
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
              )}
            </div>
          </div>
        ) : (
          /* Pestaña de Ventas / Órdenes */
          <div className="space-y-6">
            {/* Tarjetas de Resumen */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium uppercase">Ingresos Confirmados</span>
                  <DollarSign className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  ${totalRevenue.toFixed(2)}
                </p>
              </div>
              <div className="rounded-xl border bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium uppercase">Total de Órdenes</span>
                  <ShoppingBag className="h-4 w-4 text-indigo-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">{orders.length}</p>
              </div>
              <div className="rounded-xl border bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium uppercase">Productos Activos</span>
                  <Package className="h-4 w-4 text-slate-600" />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {products.filter((p) => p.active).length}
                </p>
              </div>
            </div>

            {/* Tabla de Órdenes */}
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-semibold text-slate-900">
                Órdenes Recibidas ({orders.length})
              </h2>

              {orders.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Aún no se han registrado compras en la tienda.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b text-xs uppercase text-slate-500">
                      <tr>
                        <th className="pb-3">Orden</th>
                        <th className="pb-3">Cliente</th>
                        <th className="pb-3">Productos</th>
                        <th className="pb-3">Pago</th>
                        <th className="pb-3">Total</th>
                        <th className="pb-3">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {orders.map((order) => {
                        const tx = order.transactions[0];
                        return (
                          <tr key={order.id}>
                            <td className="py-3">
                              <p className="font-mono text-xs font-medium text-slate-900">
                                #{order.id.slice(-8)}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {new Date(order.createdAt).toLocaleDateString()}
                              </p>
                            </td>
                            <td className="py-3">
                              <p className="font-medium text-slate-900">
                                {order.user.name || "Cliente"}
                              </p>
                              <p className="text-xs text-slate-500">{order.user.email}</p>
                            </td>
                            <td className="py-3">
                              <ul className="space-y-0.5 text-xs text-slate-700">
                                {order.items.map((item) => (
                                  <li key={item.id}>
                                    {item.quantity}x {item.product.name}
                                  </li>
                                ))}
                              </ul>
                            </td>
                            <td className="py-3 text-xs">
                              {tx ? (
                                <>
                                  <p className="font-medium text-slate-800">{tx.provider}</p>
                                  {tx.externalRef && (
                                    <p className="font-mono text-[11px] text-slate-500">
                                      {tx.externalRef}
                                    </p>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-400">Sin registro</span>
                              )}
                            </td>
                            <td className="py-3 font-semibold text-slate-900">
                              ${order.totalAmount.toFixed(2)}
                            </td>
                            <td className="py-3">
                              <select
                                value={order.status}
                                onChange={(e) => handleStatusChange(order.id, e.target.value)}
                                className="rounded-lg border px-2 py-1 text-xs font-medium text-slate-700"
                              >
                                <option value="PENDING">PENDING</option>
                                <option value="PAID">PAID</option>
                                <option value="SHIPPED">SHIPPED</option>
                                <option value="DELIVERED">DELIVERED</option>
                                <option value="CANCELLED">CANCELLED</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
