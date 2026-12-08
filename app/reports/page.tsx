
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  RefreshCw,
  IndianRupee,
  ShoppingCart,
  Users,
  Package,
  FileText,
  AlertCircle,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import api from "@/lib/api";

type DashboardReport = {
  totalCustomers: number;
  activeProducts: number;
  totalInvoices: number;
  activeSalesMembers: number;
  invoicedAmount: number;
  invoicePaidAmount: number;
  outstandingAmount: number;
  recordedPayments: number;
  completedPaymentCount: number;
  recentInvoices: any[];
};

type SalesReport = {
  month: string;
  invoiceCount: number;
  salesAmount: number;
  paidAmount: number;
};

type ProductReport = {
  productId: string;
  productName: string;
  sku?: string;
  totalQuantity: number;
  salesAmount: number;
};

type PaymentsReport = {
  completed: {
    count: number;
    amount: number;
  };
  reversed: {
    count: number;
    amount: number;
  };
};

type ReportType =
  | "Sales Overview"
  | "Top Products"
  | "Payments"
  | "Dashboard";

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);

const COLORS = ["#10b981", "#ef4444"];

function getData(response: any) {
  return response?.data?.data;
}

export default function ReportsPage() {
  const [dashboard, setDashboard] = useState<DashboardReport | null>(null);
  const [sales, setSales] = useState<SalesReport[]>([]);
  const [products, setProducts] = useState<ProductReport[]>([]);
  const [payments, setPayments] = useState<PaymentsReport | null>(null);

  const [reportType, setReportType] =
    useState<ReportType>("Sales Overview");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const results = await Promise.allSettled([
        api.get("/reports/dashboard"),
        api.get("/reports/sales"),
        api.get("/reports/payments"),
        api.get("/reports/top-products"),
      ]);

      const errors: string[] = [];

      // Dashboard
      if (results[0].status === "fulfilled") {
        setDashboard(getData(results[0].value) ?? null);
      } else {
        errors.push("Dashboard report");
      }

      // Monthly sales
      if (results[1].status === "fulfilled") {
        const data = getData(results[1].value);
        setSales(Array.isArray(data) ? data : []);
      } else {
        errors.push("Sales report");
      }

      // Payment summary
      if (results[2].status === "fulfilled") {
        setPayments(getData(results[2].value) ?? null);
      } else {
        errors.push("Payments report");
      }

      // Top products
      if (results[3].status === "fulfilled") {
        const data = getData(results[3].value);
        setProducts(Array.isArray(data) ? data : []);
      } else {
        errors.push("Top products report");
      }

      if (errors.length) {
        setError(
          `Unable to load: ${errors.join(", ")}. Please check backend APIs.`
        );
      } else {
        setLastUpdated(new Date().toLocaleString("en-IN"));
      }
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          "Reports load nahi ho paaye. Backend connection check karein."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  // Calculate real sales totals
  const totalSales = useMemo(
    () => sales.reduce((sum, item) => sum + Number(item.salesAmount || 0), 0),
    [sales]
  );

  const totalOrders = useMemo(
    () => sales.reduce((sum, item) => sum + Number(item.invoiceCount || 0), 0),
    [sales]
  );

  const totalPaid = useMemo(
    () => sales.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0),
    [sales]
  );

  const averageOrderValue = totalOrders
    ? totalSales / totalOrders
    : 0;

  const paymentChart = [
    {
      name: "Completed",
      value: Number(payments?.completed?.amount || 0),
    },
    {
      name: "Reversed",
      value: Number(payments?.reversed?.amount || 0),
    },
  ].filter((item) => item.value > 0);

  // CSV Export
  function exportReport() {
    let headers: string[] = [];
    let rows: (string | number)[][] = [];

    if (reportType === "Sales Overview") {
      headers = ["Month", "Invoices", "Sales Amount", "Paid Amount"];

      rows = sales.map((item) => [
        item.month,
        item.invoiceCount,
        item.salesAmount,
        item.paidAmount,
      ]);
    }

    if (reportType === "Top Products") {
      headers = ["Product", "SKU", "Quantity Sold", "Sales Amount"];

      rows = products.map((item) => [
        item.productName,
        item.sku || "",
        item.totalQuantity,
        item.salesAmount,
      ]);
    }

    if (reportType === "Payments") {
      headers = ["Payment Status", "Count", "Amount"];

      rows = [
        [
          "Completed",
          payments?.completed?.count || 0,
          payments?.completed?.amount || 0,
        ],
        [
          "Reversed",
          payments?.reversed?.count || 0,
          payments?.reversed?.amount || 0,
        ],
      ];
    }

    if (reportType === "Dashboard" && dashboard) {
      headers = ["Metric", "Value"];

      rows = [
        ["Total Customers", dashboard.totalCustomers],
        ["Active Products", dashboard.activeProducts],
        ["Total Invoices", dashboard.totalInvoices],
        ["Active Sales Members", dashboard.activeSalesMembers],
        ["Invoiced Amount", dashboard.invoicedAmount],
        ["Paid Amount", dashboard.invoicePaidAmount],
        ["Outstanding Amount", dashboard.outstandingAmount],
        ["Recorded Payments", dashboard.recordedPayments],
      ];
    }

    if (!rows.length) {
      setError("Export ke liye report data available nahi hai.");
      return;
    }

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
    anchor.download = `distribuflow-${reportType
      .toLowerCase()
      .replace(/\s+/g, "-")}.csv`;

    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <Link
            href="/"
            className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50"
            aria-label="Back to dashboard"
          >
            <ArrowLeft size={19} />
          </Link>

          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
              DistribuFlow CRM
            </p>

            <h1 className="mt-1 text-xl font-bold sm:text-2xl">
              Reports & Analytics
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Real-time business reports from your CRM database.
            </p>
          </div>

          <button
            onClick={loadReports}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={exportReport}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Download size={17} />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        {/* Errors */}
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={19} className="shrink-0" />
            {error}
          </div>
        )}

        {loading && (
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-700">
            Loading reports from CRM backend...
          </div>
        )}

        {/* Report selector */}
        <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-bold">Analytics Overview</h2>
            <p className="mt-1 text-sm text-slate-500">
              Select report type to export actual database records.
            </p>
          </div>

          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm"
          >
            <option>Sales Overview</option>
            <option>Top Products</option>
            <option>Payments</option>
            <option>Dashboard</option>
          </select>
        </section>

        {/* Dashboard metrics */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="Total Customers"
            value={dashboard?.totalCustomers ?? 0}
            detail="Registered customers"
            icon={<Users size={21} />}
          />

          <MetricCard
            title="Active Products"
            value={dashboard?.activeProducts ?? 0}
            detail="Available products"
            icon={<Package size={21} />}
          />

          <MetricCard
            title="Total Invoices"
            value={dashboard?.totalInvoices ?? 0}
            detail="Non-cancelled invoices"
            icon={<FileText size={21} />}
          />

          <MetricCard
            title="Recorded Payments"
            value={money(dashboard?.recordedPayments ?? 0)}
            detail={`${dashboard?.completedPaymentCount ?? 0} completed payments`}
            icon={<IndianRupee size={21} />}
          />
        </section>

        {/* Sales KPI */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            title="Total Sales"
            value={money(totalSales)}
            detail="Current calendar year"
            icon={<IndianRupee size={21} />}
          />

          <MetricCard
            title="Invoices Issued"
            value={totalOrders}
            detail="Current calendar year"
            icon={<ShoppingCart size={21} />}
          />

          <MetricCard
            title="Average Invoice Value"
            value={money(averageOrderValue)}
            detail="Sales divided by invoices"
            icon={<FileText size={21} />}
          />

          <MetricCard
            title="Outstanding Amount"
            value={money(dashboard?.outstandingAmount ?? 0)}
            detail="Unpaid invoice balance"
            icon={<IndianRupee size={21} />}
          />
        </section>

        {/* Sales chart */}
        <section className="grid gap-6 xl:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 xl:col-span-2">
            <h2 className="font-bold">Monthly Sales Performance</h2>
            <p className="mt-1 text-sm text-slate-500">
              Real invoice sales from the current calendar year.
            </p>

            <div className="mt-5 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sales}>
                  <defs>
                    <linearGradient
                      id="salesGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                  />

                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis
                    tickFormatter={(value) => `₹${Number(value) / 1000}k`}
                    width={65}
                  />

                  <Tooltip
                    formatter={(value) => money(Number(value))}
                  />

                  <Legend />

                  <Area
                    type="monotone"
                    dataKey="salesAmount"
                    name="Sales"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    fill="url(#salesGradient)"
                  />

                  <Area
                    type="monotone"
                    dataKey="paidAmount"
                    name="Paid"
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Payments */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="font-bold">Payment Summary</h2>
            <p className="mt-1 text-sm text-slate-500">
              Actual payment status from database.
            </p>

            <div className="mt-5 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentChart}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {paymentChart.map((item, index) => (
                      <Cell
                        key={item.name}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>

                  <Tooltip
                    formatter={(value) => money(Number(value))}
                  />

                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span>Completed</span>
                <strong>
                  {payments?.completed?.count ?? 0} records
                </strong>
              </div>

              <div className="flex justify-between">
                <span>Reversed</span>
                <strong>
                  {payments?.reversed?.count ?? 0} records
                </strong>
              </div>

              <div className="border-t pt-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">Completed amount</span>
                  <strong className="text-emerald-600">
                    {money(payments?.completed?.amount ?? 0)}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Top products */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-5">
            <h2 className="font-bold">Top Selling Products</h2>
            <p className="mt-1 text-sm text-slate-500">
              Top 10 products based on invoice quantities.
            </p>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={products}
                margin={{ left: 5, right: 10, bottom: 10 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />

                <XAxis
                  dataKey="productName"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={65}
                />

                <YAxis />
                <Tooltip
                  formatter={(value) => money(Number(value))}
                />

                <Legend />

                <Bar
                  dataKey="salesAmount"
                  name="Sales Amount"
                  fill="#2563eb"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">SKU</th>
                  <th className="p-3">Quantity Sold</th>
                  <th className="p-3">Sales Amount</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {products.map((product, index) => (
                  <tr key={product.productId || index}>
                    <td className="p-3 font-medium">
                      {product.productName}
                    </td>
                    <td className="p-3">{product.sku || "—"}</td>
                    <td className="p-3">
                      {product.totalQuantity}
                    </td>
                    <td className="p-3 font-semibold">
                      {money(product.salesAmount)}
                    </td>
                  </tr>
                ))}

                {!loading && products.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      No product sales found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Recent invoices */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="font-bold">Recent Invoices</h2>
          <p className="mt-1 text-sm text-slate-500">
            Latest five invoices from your CRM.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Invoice</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Payment</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {(dashboard?.recentInvoices || []).map((invoice) => (
                  <tr key={invoice._id}>
                    <td className="p-3 font-semibold">
                      {invoice.invoiceNumber}
                    </td>
                    <td className="p-3">
                      {invoice.customer?.name || "—"}
                    </td>
                    <td className="p-3">
                      {money(invoice.totalAmount)}
                    </td>
                    <td className="p-3">{invoice.status}</td>
                    <td className="p-3">{invoice.paymentStatus}</td>
                  </tr>
                ))}

                {!loading &&
                  dashboard?.recentInvoices?.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500">
                        No recent invoices found.
                      </td>
                    </tr>
                  )}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-center text-xs text-slate-500">
          {lastUpdated
            ? `Last updated: ${lastUpdated}`
            : "Reports are loaded from the CRM backend."}
        </p>
      </div>
    </main>
  );
}

function MetricCard({
  title,
  value,
  detail,
  icon,
}: {
  title: string;
  value: string | number;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
          {icon}
        </div>
      </div>

      <p className="mt-4 text-2xl font-bold">{value}</p>
      <p className="mt-2 text-xs text-slate-500">{detail}</p>
    </div>
  );
}
