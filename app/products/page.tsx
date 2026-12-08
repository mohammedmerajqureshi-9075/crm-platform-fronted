"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Package,
  AlertTriangle,
  Boxes,
  Download,
  Pencil,
  Trash2,
  X,
  ArrowLeft,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

type ProductStatus = "Active" | "Inactive";

type Product = {
  _id: string;
  name: string;
  sku: string;
  category?: string;
  description?: string;
  price: number;
  costPrice?: number;
  stockQuantity: number;
  unit?: string;
  status: ProductStatus;
  createdAt?: string;
  updatedAt?: string;
};

type ProductForm = {
  name: string;
  sku: string;
  category: string;
  description: string;
  price: string;
  costPrice: string;
  stockQuantity: string;
  unit: string;
  status: ProductStatus;
};

type ApiResult<T> = {
  success: boolean;
  data: T;
  message?: string;
  count?: number;
};

const emptyForm: ProductForm = {
  name: "",
  sku: "",
  category: "",
  description: "",
  price: "",
  costPrice: "0",
  stockQuantity: "0",
  unit: "piece",
  status: "Active",
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);

function getErrorMessage(error: unknown, fallback: string) {
  const e = error as {
    response?: { data?: { message?: string }; status?: number };
    message?: string;
  };
  return (
    e?.response?.data?.message ||
    e?.message ||
    fallback
  );
}

export default function ProductsPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isAdmin = user?.role === "Admin";

  const loadProducts = useCallback(async () => {
    setPageError("");
    setLoadingData(true);
    try {
      const response = await api.get<ApiResult<Product[]>>("/products");
      if (!response.data?.success || !Array.isArray(response.data.data)) {
        throw new Error(
          response.data?.message || "Unexpected products API response."
        );
      }
      setProducts(response.data.data);
    } catch (e) {
      const status = (
        e as { response?: { status?: number } }
      )?.response?.status;
      if (status === 401) {
        logout();
        return;
      }
      setPageError(
        getErrorMessage(
          e,
          "Could not load products. Check the backend connection."
        )
      );
    } finally {
      setLoadingData(false);
    }
  }, [logout]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoadingData(false);
      return;
    }
    void loadProducts();
  }, [authLoading, user, loadProducts]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          products
            .map((product) => product.category?.trim())
            .filter((category): category is string => Boolean(category))
        )
      ).sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch = [
        product.name,
        product.sku,
        product.category || "",
        product.description || "",
        product.unit || "",
      ].some((value) => value.toLowerCase().includes(query));
      const matchesCategory =
        categoryFilter === "All" || product.category === categoryFilter;
      const matchesStatus =
        statusFilter === "All" || product.status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [products, search, categoryFilter, statusFilter]);

  const activeCount = products.filter(
    (product) => product.status === "Active"
  ).length;
  const inactiveCount = products.length - activeCount;
  const totalUnits = products.reduce(
    (sum, product) => sum + Number(product.stockQuantity || 0),
    0
  );
  const outOfStockCount = products.filter(
    (product) => Number(product.stockQuantity || 0) === 0
  ).length;

  function openAdd() {
    if (!isAdmin) return;
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(product: Product) {
    if (!isAdmin) return;
    setEditingId(product._id);
    setForm({
      name: product.name || "",
      sku: product.sku || "",
      category: product.category || "",
      description: product.description || "",
      price: String(product.price ?? ""),
      costPrice: String(product.costPrice ?? 0),
      stockQuantity: String(product.stockQuantity ?? 0),
      unit: product.unit || "piece",
      status: product.status || "Active",
    });
    setError("");
    setModalOpen(true);
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!isAdmin) {
      setError("Only Admin can create or update products.");
      return;
    }

    const price = Number(form.price);
    const costPrice = Number(form.costPrice || 0);
    const stockQuantity = Number(form.stockQuantity);

    if (
      !Number.isFinite(price) ||
      !Number.isFinite(costPrice) ||
      !Number.isInteger(stockQuantity) ||
      price < 0 ||
      costPrice < 0 ||
      stockQuantity < 0
    ) {
      setError(
        "Selling price and cost price must be non-negative numbers; stock must be a non-negative whole number."
      );
      return;
    }

    if (!form.name.trim() || !form.sku.trim()) {
      setError("Product name and SKU are required.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim().toUpperCase(),
      category: form.category.trim(),
      description: form.description.trim(),
      price,
      costPrice,
      stockQuantity,
      unit: form.unit.trim() || "piece",
      status: form.status,
    };

    setSaving(true);
    try {
      const response = editingId
        ? await api.put<ApiResult<Product>>(
            `/products/${editingId}`,
            payload
          )
        : await api.post<ApiResult<Product>>("/products", payload);

      if (!response.data?.success || !response.data.data) {
        throw new Error(
          response.data?.message || "Product could not be saved."
        );
      }

      const saved = response.data.data;
      setProducts((current) =>
        editingId
          ? current.map((product) =>
              product._id === editingId ? saved : product
            )
          : [saved, ...current.filter((product) => product._id !== saved._id)]
      );
      setModalOpen(false);
      setEditingId(null);
      setForm(emptyForm);
    } catch (e) {
      setError(getErrorMessage(e, "Unable to save product."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(product: Product) {
    if (!isAdmin) return;
    if (
      !window.confirm(
        `Delete ${product.name} (${product.sku}) from the product catalogue?`
      )
    ) {
      return;
    }

    setDeletingId(product._id);
    setPageError("");
    try {
      const response = await api.delete<ApiResult<unknown>>(
        `/products/${product._id}`
      );
      if (response.data?.success === false) {
        throw new Error(
          response.data.message || "Product could not be deleted."
        );
      }
      setProducts((current) =>
        current.filter((item) => item._id !== product._id)
      );
    } catch (e) {
      setPageError(getErrorMessage(e, "Unable to delete product."));
    } finally {
      setDeletingId(null);
    }
  }

  function exportCSV() {
    const headers = [
      "Product",
      "SKU",
      "Category",
      "Description",
      "Selling Price",
      "Cost Price",
      "Stock Quantity",
      "Unit",
      "Status",
    ];
    const rows = filteredProducts.map((product) => [
      product.name,
      product.sku,
      product.category || "",
      product.description || "",
      product.price,
      product.costPrice ?? 0,
      product.stockQuantity,
      product.unit || "piece",
      product.status,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\r\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;",
      })
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "distribuflow-products.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (authLoading || (user && loadingData)) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 text-sm text-slate-500">
        <span className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        Loading products...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 p-6 text-center">
        <div>
          <p className="font-semibold text-slate-800">
            Please log in to view products.
          </p>
          <Link
            href="/login"
            className="mt-3 inline-block text-sm font-semibold text-blue-600"
          >
            Go to login
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <Link
            href="/dashboard"
            aria-label="Back to dashboard"
            className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"
          >
            <ArrowLeft size={19} />
          </Link>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              DistribuFlow CRM
            </p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">
              Products &amp; Inventory
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage products, prices and available stock.
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={openAdd}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 sm:px-4"
            >
              <Plus size={18} />
              <span className="hidden sm:inline">Add Product</span>
              <span className="sm:hidden">Add</span>
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        {pageError && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex items-center gap-2">
              <AlertCircle size={18} />
              {pageError}
            </span>
            <button
              onClick={() => void loadProducts()}
              className="font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            title="Total Products"
            value={String(products.length)}
            detail="Live records from the backend"
            icon={<Package size={21} />}
          />
          <SummaryCard
            title="Active Products"
            value={String(activeCount)}
            detail="Status: Active"
            icon={<Boxes size={21} />}
          />
          <SummaryCard
            title="Total Stock Units"
            value={totalUnits.toLocaleString("en-IN")}
            detail="Sum of recorded stock quantities"
            icon={<Boxes size={21} />}
          />
          <SummaryCard
            title="Out of Stock"
            value={String(outOfStockCount)}
            detail="Products with zero recorded stock"
            icon={<AlertTriangle size={21} />}
          />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="font-bold">Product Catalogue</h2>
              <p className="mt-1 text-sm text-slate-500">
                {filteredProducts.length} product(s) found
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => void loadProducts()}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"
              >
                <RefreshCw size={16} />
                Refresh
              </button>
              <button
                onClick={exportCSV}
                className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"
              >
                <Download size={17} />
                Export CSV
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 p-4 sm:flex-row">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3">
              <Search size={18} className="shrink-0 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products, SKU or category..."
                className="min-w-0 flex-1 py-3 text-sm outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
            >
              <option value="All">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
            >
              <option value="All">All statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Product</th>
                  <th className="px-5 py-4 font-semibold">SKU</th>
                  <th className="px-5 py-4 font-semibold">Category</th>
                  <th className="px-5 py-4 font-semibold">Unit Price</th>
                  <th className="px-5 py-4 font-semibold">Stock</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((product) => {
                  const outOfStock = Number(product.stockQuantity || 0) === 0;
                  return (
                    <tr key={product._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                            <Package size={20} />
                          </div>
                          <div>
                            <p className="font-semibold">{product.name}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {product.description || "No description"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-medium">{product.sku}</td>
                      <td className="px-5 py-4">{product.category || "—"}</td>
                      <td className="whitespace-nowrap px-5 py-4 font-semibold">
                        {money(product.price)}
                      </td>
                      <td className="px-5 py-4 font-semibold">
                        {Number(product.stockQuantity || 0).toLocaleString("en-IN")}{" "}
                        <span className="font-normal text-slate-500">
                          {product.unit || "piece"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            product.status === "Active"
                              ? outOfStock
                                ? "bg-amber-50 text-amber-700"
                                : "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {product.status === "Inactive"
                            ? "Inactive"
                            : outOfStock
                              ? "Out of stock"
                              : "Active"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          {isAdmin && (
                            <>
                              <button
                                onClick={() => openEdit(product)}
                                title="Edit product"
                                className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                              >
                                <Pencil size={17} />
                              </button>
                              <button
                                disabled={deletingId === product._id}
                                onClick={() => void deleteProduct(product)}
                                title="Delete product"
                                className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              >
                                <Trash2 size={17} />
                              </button>
                            </>
                          )}
                          {!isAdmin && (
                            <span className="px-2 py-2 text-xs text-slate-400">
                              View only
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loadingData && filteredProducts.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-12 text-center text-slate-500"
                    >
                      {pageError
                        ? "Product list could not be loaded."
                        : "No products found. Try a different search or add a product."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500">
            Product data is loaded from your DistribuFlow backend. Stock is
            shown using the unit recorded for each product.
          </div>
        </section>
      </div>

      {modalOpen && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
          <form
            onSubmit={saveProduct}
            className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold">
                  {editingId ? "Edit Product" : "Add New Product"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter the product details stored by the backend.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close form"
                className="rounded-lg p-2 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Product Name">
                <input
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="field"
                  placeholder="Enter product name"
                />
              </Field>
              <Field label="SKU">
                <input
                  required
                  maxLength={100}
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value.toUpperCase() })}
                  className="field"
                  placeholder="e.g. COLA-750"
                />
              </Field>
              <Field label="Category">
                <input
                  maxLength={100}
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="field"
                  placeholder="e.g. Carbonated"
                />
              </Field>
              <Field label="Unit">
                <input
                  maxLength={40}
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="field"
                  placeholder="e.g. bottle, case, piece"
                />
              </Field>
              <Field label="Selling Price (₹)">
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                  className="field"
                  placeholder="0.00"
                />
              </Field>
              <Field label="Cost Price (₹)">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.costPrice}
                  onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                  className="field"
                  placeholder="0.00"
                />
              </Field>
              <Field label="Stock Quantity">
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={form.stockQuantity}
                  onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                  className="field"
                  placeholder="0"
                />
              </Field>
              <Field label="Status">
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as ProductStatus })}
                  className="field"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="Description">
                  <textarea
                    maxLength={1000}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="field min-h-20"
                    placeholder="Optional product description"
                  />
                </Field>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="mx-5 rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <div className="flex justify-end gap-3 border-t border-slate-100 p-5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : "Add Product"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

function SummaryCard({
  title,
  value,
  detail,
  icon,
}: {
  title: string;
  value: string;
  detail: string;
  icon: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">{icon}</div>
      </div>
      <p className="mt-4 text-2xl font-bold">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      {children}
    </label>
  );
}
