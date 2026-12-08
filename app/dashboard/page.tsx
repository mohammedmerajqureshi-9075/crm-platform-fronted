"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CreditCard,
  FileText,
  Users,
  Package,
  Plus,
  Search,
  Bell,
  ArrowUpRight,
  Clock3,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

type ApiResponse<T> = {
  success: boolean;
  data: T;
  message?: string;
};

type DashboardSummary = {
  totalCustomers: number;
  activeProducts: number;
  totalInvoices: number;
  activeSalesMembers: number;
  invoicedAmount: number;
  invoicePaidAmount: number;
  outstandingAmount: number;
  recordedPayments: number;
  completedPaymentCount: number;
  recentInvoices: Invoice[];
};

type MonthlySale = {
  month: string;
  invoiceCount: number;
  salesAmount: number;
  paidAmount: number;
};

type CustomerRef =
  | string
  | {
      _id?: string;
      name?: string;
      company?: string;
    }
  | null;

type Invoice = {
  _id?: string;
  invoiceNumber?: string;
  customer?: CustomerRef;
  customerName?: string;
  totalAmount?: number;
  amountPaid?: number;
  paymentStatus?: "Unpaid" | "Partially Paid" | "Paid";
  status?: "Draft" | "Sent" | "Paid" | "Overdue" | "Cancelled";
  issueDate?: string;
  dueDate?: string;
};

type Product = {
  _id: string;
  name: string;
  sku?: string;
  stockQuantity: number;
  unit?: string;
  status?: "Active" | "Inactive";
};

const formatCurrency = (value: number | undefined | null) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(Number(value)) ? Number(value) : 0);

const formatDate = (value?: string) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const getCustomerName = (invoice: Invoice) => {
  if (invoice.customer && typeof invoice.customer === "object") {
    return (
      invoice.customer.company ||
      invoice.customer.name ||
      invoice.customerName ||
      "Customer"
    );
  }
  return invoice.customerName || "Customer";
};

const getInvoiceStatus = (invoice: Invoice) =>
  invoice.paymentStatus || invoice.status || "Unknown";

const statusClass = (status: string) => {
  switch (status) {
    case "Paid":
      return "bg-emerald-50 text-emerald-700";
    case "Partially Paid":
    case "Sent":
    case "Draft":
      return "bg-amber-50 text-amber-700";
    case "Overdue":
    case "Cancelled":
      return "bg-red-50 text-red-700";
    case "Unpaid":
      return "bg-orange-50 text-orange-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
};

export default function DashboardPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const router = useRouter();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [monthlySales, setMonthlySales] = useState<MonthlySale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const [salesError, setSalesError] = useState("");
  const [productsError, setProductsError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!user) return;

    setRefreshing(true);
    setDashboardError("");
    setSalesError("");
    setProductsError("");

    const [summaryResult, salesResult, productsResult] =
      await Promise.allSettled([
        api.get<ApiResponse<DashboardSummary>>("/reports/dashboard"),
        api.get<{
          success: boolean;
          year: number;
          data: MonthlySale[];
          message?: string;
        }>("/reports/sales"),
        api.get<ApiResponse<Product[]>>("/products"),
      ]);

    if (summaryResult.status === "fulfilled") {
      const response = summaryResult.value.data;
      if (response?.success && response.data) {
        setSummary(response.data);
      } else {
        setDashboardError(
          response?.message || "Dashboard summary could not be loaded."
        );
      }
    } else {
      const status = (summaryResult.reason as { response?: { status?: number } })
        ?.response?.status;
      if (status === 401 || status === 403) {
        logout();
        return;
      }
      setDashboardError(
        "Dashboard summary load nahi hua. Backend connection aur API response check karein."
      );
    }

    if (salesResult.status === "fulfilled") {
      const response = salesResult.value.data;
      if (response?.success && Array.isArray(response.data)) {
        setMonthlySales(response.data);
      } else {
        setSalesError(response?.message || "Sales report is unavailable.");
      }
    } else {
      setSalesError("Monthly sales report load nahi ho paayi.");
    }

    if (productsResult.status === "fulfilled") {
      const response = productsResult.value.data;
      if (response?.success && Array.isArray(response.data)) {
        setProducts(response.data);
      } else {
        setProductsError(response?.message || "Product list is unavailable.");
      }
    } else {
      setProductsError("Products load nahi ho paaye.");
    }

    setLoadingData(false);
    setRefreshing(false);
  }, [user, logout]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    void loadDashboard();
  }, [authLoading, user, router, loadDashboard]);

  const stats = useMemo(() => {
    if (!summary) return [];
    return [
      {
        title: "Total Invoiced",
        value: formatCurrency(summary.invoicedAmount),
        detail: `${summary.totalInvoices} invoices`,
        positive: true,
        icon: CreditCard,
      },
      {
        title: "Outstanding Dues",
        value: formatCurrency(summary.outstandingAmount),
        detail: `${formatCurrency(summary.invoicePaidAmount)} received against invoices`,
        positive: false,
        icon: FileText,
      },
      {
        title: "Total Customers",
        value: summary.totalCustomers.toLocaleString("en-IN"),
        detail: "Live customer records",
        positive: true,
        icon: Users,
      },
      {
        title: "Active Products",
        value: summary.activeProducts.toLocaleString("en-IN"),
        detail: "Active catalogue items",
        positive: true,
        icon: Package,
      },
    ];
  }, [summary]);

  const inventorySnapshot = useMemo(
    () =>
      [...products]
        .filter((product) => product.status !== "Inactive")
        .sort(
          (a, b) =>
            Number(a.stockQuantity || 0) - Number(b.stockQuantity || 0)
        )
        .slice(0, 3),
    [products]
  );

  const [currentDate, setCurrentDate] = useState("");

  useEffect(() => {
    setCurrentDate(
      new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(new Date())
    );
  }, []);

  if (authLoading || (!user && loadingData)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          Checking your session...
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-8">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Dashboard</h1>
          <p className="mt-1 hidden text-sm text-slate-500 sm:block">
            Welcome back! Here&apos;s your business overview.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 md:flex">
            <Search size={17} className="text-slate-400" />
            <input
              aria-label="Search dashboard"
              placeholder="Search anything..."
              className="w-36 bg-transparent text-sm outline-none"
            />
          </div>

          <button
            type="button"
            aria-label="Refresh dashboard"
            onClick={() => void loadDashboard()}
            disabled={refreshing}
            className="rounded-lg border border-slate-200 p-2.5 disabled:opacity-50"
            title="Refresh dashboard data"
          >
            <RefreshCw size={18} className={refreshing ? "animate-spin" : ""} />
          </button>

          <button
            type="button"
            aria-label="Notifications"
            className="relative rounded-lg border border-slate-200 p-2.5"
          >
            <Bell size={19} />
          </button>

          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold">{user.name || user.email}</p>
            <p className="text-xs text-slate-500">{user.role}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-7 p-4 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm text-slate-500">{currentDate}</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">
              Business Overview
            </h2>
          </div>

          <Link
            href="/invoices"
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus size={18} />
            Create New Invoice
          </Link>
        </div>

        {dashboardError && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex items-center gap-2">
              <AlertCircle size={18} />
              {dashboardError}
            </span>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {loadingData && !summary
            ? Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                />
              ))
            : stats.map((stat) => (
                <div
                  key={stat.title}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-500">
                      {stat.title}
                    </p>
                    <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
                      <stat.icon size={20} />
                    </div>
                  </div>
                  <p className="mt-4 text-2xl font-bold tracking-tight">
                    {stat.value}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                    {stat.positive ? (
                      <ArrowUpRight size={15} className="text-emerald-600" />
                    ) : (
                      <Clock3 size={14} className="text-amber-600" />
                    )}
                    <span
                      className={
                        stat.positive
                          ? "font-semibold text-emerald-600"
                          : "text-amber-700"
                      }
                    >
                      {stat.detail}
                    </span>
                  </div>
                </div>
              ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold">Sales Overview</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Monthly invoiced sales for the current calendar year
                </p>
              </div>
              <span className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600">
                {new Date().getFullYear()}
              </span>
            </div>

            {salesError && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {salesError}
              </p>
            )}

            <div className="mt-6 h-64 w-full">
              {loadingData && monthlySales.length === 0 ? (
                <div className="h-full animate-pulse rounded-lg bg-slate-100" />
              ) : monthlySales.length === 0 ? (
                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                  No monthly sales data available.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlySales}>
                    <defs>
                      <linearGradient
                        id="salesFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#2563eb"
                          stopOpacity={0.22}
                        />
                        <stop
                          offset="95%"
                          stopColor="#2563eb"
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      stroke="#e2e8f0"
                      strokeDasharray="4 4"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      tickFormatter={(month: string) => month.slice(0, 3)}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94a3b8", fontSize: 12 }}
                      tickFormatter={(value: number) =>
                        `₹${value / 1000}k`
                      }
                      width={48}
                    />
                    <Tooltip
                      formatter={(value) => [
                        formatCurrency(Number(value)),
                        "Invoiced sales",
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="salesAmount"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      fill="url(#salesFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="font-bold">Quick Actions</h3>
            <p className="mt-1 text-sm text-slate-500">Common tasks</p>
            <div className="mt-5 space-y-3">
              {[
                { label: "Add New Customer", href: "/customers", icon: Users },
                { label: "View Products", href: "/products", icon: Package },
                { label: "Create Invoice", href: "/invoices", icon: FileText },
                { label: "Record Payment", href: "/payments", icon: CreditCard },
              ].map((action) => (
                <Link
                  key={action.label}
                  href={action.href}
                  className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm font-medium transition hover:border-blue-300 hover:bg-blue-50"
                >
                  <span className="rounded-lg bg-slate-100 p-2 text-slate-600">
                    <action.icon size={18} />
                  </span>
                  {action.label}
                  <span className="ml-auto text-slate-400">→</span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h3 className="font-bold">Recent Invoices</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Latest billing activity from your database
                </p>
              </div>
              <Link
                href="/invoices"
                className="text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                View all
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-medium">Invoice</th>
                    <th className="px-5 py-3 font-medium">Customer</th>
                    <th className="px-5 py-3 font-medium">Amount</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(summary?.recentInvoices || []).map((invoice, index) => {
                    const status = getInvoiceStatus(invoice);
                    return (
                      <tr
                        key={invoice._id || invoice.invoiceNumber || index}
                        className="hover:bg-slate-50"
                      >
                        <td className="whitespace-nowrap px-5 py-4 font-semibold text-blue-700">
                          {invoice.invoiceNumber || "Invoice"}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <p className="font-medium">{getCustomerName(invoice)}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            {formatDate(invoice.issueDate)}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-semibold">
                          {formatCurrency(invoice.totalAmount)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(status)}`}
                          >
                            {status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {!loadingData &&
                    !dashboardError &&
                    (summary?.recentInvoices || []).length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-5 py-10 text-center text-sm text-slate-500"
                        >
                          No invoices found yet.
                        </td>
                      </tr>
                    )}
                  {loadingData && !summary && (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-5 py-10 text-center text-sm text-slate-500"
                      >
                        Loading invoices...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold">Inventory Snapshot</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Active products with the lowest stock quantities
                </p>
              </div>
              <Package className="text-amber-500" size={20} />
            </div>

            {productsError && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {productsError}
              </p>
            )}

            <div className="mt-5 space-y-4">
              {inventorySnapshot.map((product) => (
                <div
                  key={product._id}
                  className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {product.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {Number(product.stockQuantity || 0).toLocaleString("en-IN")}{" "}
                      {product.unit || "piece"} in stock
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${
                      Number(product.stockQuantity || 0) === 0
                        ? "bg-red-50 text-red-600"
                        : Number(product.stockQuantity || 0) <= 10
                          ? "bg-amber-50 text-amber-700"
                          : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {Number(product.stockQuantity || 0) === 0
                      ? "Out of stock"
                      : Number(product.stockQuantity || 0) <= 10
                        ? "Low stock"
                        : "In stock"}
                  </span>
                </div>
              ))}
              {!loadingData && !productsError && inventorySnapshot.length === 0 && (
                <p className="py-6 text-sm text-slate-500">
                  No active products found.
                </p>
              )}
              {loadingData && products.length === 0 && (
                <div className="space-y-3">
                  <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                </div>
              )}
            </div>

            <Link
              href="/products"
              className="mt-3 block w-full rounded-lg border border-slate-200 py-2.5 text-center text-sm font-semibold hover:bg-slate-50"
            >
              View Inventory
            </Link>
          </section>
        </div>

        <footer className="pb-2 text-center text-xs text-slate-400">
          DistribuFlow CRM · Developed by GenAlliance
        </footer>
      </main>
    </div>
  );
}
