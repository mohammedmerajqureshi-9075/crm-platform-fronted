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
  ArrowLeft,
  Plus,
  Search,
  FileText,
  IndianRupee,
  Clock3,
  CheckCircle2,
  X,
  Printer,
  Eye,
  RefreshCw,
  AlertCircle,
  Send,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

type Customer = {
  _id: string;
  name: string;
  company?: string;
  email?: string;
  address?: string;
  phone?: string;
  status?: "Active" | "Inactive";
};

type Product = {
  _id: string;
  name: string;
  sku: string;
  price: number;
  stockQuantity: number;
  unit?: string;
  status: "Active" | "Inactive";
};

type InvoiceItem = {
  product: string | { _id: string; name?: string; sku?: string };
  productName: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

type InvoiceStatus = "Draft" | "Sent" | "Paid" | "Overdue" | "Cancelled";
type PaymentStatus = "Unpaid" | "Partially Paid" | "Paid";

type Invoice = {
  _id: string;
  invoiceNumber: string;
  customer: string | Customer;
  customerName: string;
  customerEmail?: string;
  customerAddress?: string;
  items: InvoiceItem[];
  subtotal: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  paymentStatus: PaymentStatus;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  notes?: string;
  createdAt?: string;
};

type ApiResult<T> = {
  success: boolean;
  data: T;
  message?: string;
  count?: number;
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(amount)) ? Number(amount) : 0);

function dateLabel(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getErrorMessage(error: unknown, fallback: string) {
  const e = error as {
    response?: { data?: { message?: string }; status?: number };
    message?: string;
  };
  return e?.response?.data?.message || e?.message || fallback;
}

function customerLabel(customer: string | Customer | undefined, fallback?: string) {
  if (customer && typeof customer === "object") {
    return customer.company || customer.name || fallback || "Customer";
  }
  return fallback || "Customer";
}

function productLabel(item: InvoiceItem) {
  return item.productName || (typeof item.product === "object" ? item.product.name : "") || "Product";
}

function invoiceTotal(invoice: Invoice) {
  return Number(invoice.totalAmount || 0);
}

function getDisplayStatus(invoice: Invoice): InvoiceStatus {
  if (
    invoice.status === "Sent" &&
    invoice.paymentStatus !== "Paid" &&
    invoice.dueDate &&
    new Date(invoice.dueDate).getTime() < new Date().setHours(0, 0, 0, 0)
  ) {
    return "Overdue";
  }
  return invoice.status;
}

export default function InvoicesPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [customerId, setCustomerId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [discount, setDiscount] = useState("0");
  const [taxPercent, setTaxPercent] = useState("0");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [issuingId, setIssuingId] = useState<string | null>(null);

  const isAdmin = user?.role === "Admin";

  const loadData = useCallback(async () => {
    setPageError("");
    setLoadingData(true);
    try {
      const [invoiceResponse, customerResponse, productResponse] = await Promise.all([
        api.get<ApiResult<Invoice[]>>("/invoices"),
        api.get<ApiResult<Customer[]>>("/customers"),
        api.get<ApiResult<Product[]>>("/products"),
      ]);

      if (
        !invoiceResponse.data?.success ||
        !Array.isArray(invoiceResponse.data.data)
      ) {
        throw new Error(invoiceResponse.data?.message || "Unexpected invoices API response.");
      }
      if (!customerResponse.data?.success || !Array.isArray(customerResponse.data.data)) {
        throw new Error(customerResponse.data?.message || "Unexpected customers API response.");
      }
      if (!productResponse.data?.success || !Array.isArray(productResponse.data.data)) {
        throw new Error(productResponse.data?.message || "Unexpected products API response.");
      }

      setInvoices(invoiceResponse.data.data);
      setCustomers(customerResponse.data.data);
      setProducts(productResponse.data.data);

      setCustomerId((current) =>
        customerResponse.data.data.some((item) => item._id === current)
          ? current
          : customerResponse.data.data.find((item) => item.status !== "Inactive")?._id || ""
      );
      setSelectedProductId((current) =>
        productResponse.data.data.some((item) => item._id === current && item.status === "Active")
          ? current
          : productResponse.data.data.find((item) => item.status === "Active")?._id || ""
      );
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 401) {
        logout();
        return;
      }
      setPageError(getErrorMessage(e, "Could not load invoices and required customer/product data."));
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
    void loadData();
  }, [authLoading, user, loadData]);

  const filteredInvoices = useMemo(() => {
    const query = search.trim().toLowerCase();
    return invoices.filter((invoice) => {
      const matchesSearch =
        (invoice.invoiceNumber || "").toLowerCase().includes(query) ||
        customerLabel(invoice.customer, invoice.customerName).toLowerCase().includes(query);
      const status = getDisplayStatus(invoice);
      return matchesSearch && (statusFilter === "All" || status === statusFilter);
    });
  }, [invoices, search, statusFilter]);

  const totalBilled = invoices
    .filter((invoice) => invoice.status !== "Cancelled")
    .reduce((sum, invoice) => sum + invoiceTotal(invoice), 0);
  const collected = invoices
    .filter((invoice) => invoice.status !== "Cancelled")
    .reduce((sum, invoice) => sum + Number(invoice.amountPaid || 0), 0);
  const outstanding = Math.max(0, totalBilled - collected);

  const activeCustomers = customers.filter((customer) => customer.status !== "Inactive");
  const activeProducts = products.filter((product) => product.status === "Active");
  const selectedProduct = activeProducts.find((product) => product._id === selectedProductId);
  const qty = Number(quantity) || 0;
  const subtotal = (selectedProduct ? Number(selectedProduct.price) : 0) * qty;
  const discountValue = Number(discount) || 0;
  const taxValue = Number(taxPercent) || 0;
  const taxableAmount = Math.max(0, subtotal - discountValue);
  const estimatedTax = taxableAmount * (taxValue / 100);
  const estimatedTotal = taxableAmount + estimatedTax;

  function resetForm() {
    setCustomerId(activeCustomers[0]?._id || "");
    setDueDate("");
    setSelectedProductId(activeProducts[0]?._id || "");
    setQuantity("1");
    setDiscount("0");
    setTaxPercent("0");
    setNotes("");
    setError("");
  }

  function openCreateModal() {
    resetForm();
    setModalOpen(true);
  }

  async function createInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!customerId || !selectedProductId || !dueDate) {
      setError("Select an active customer, an active product and a due date.");
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      setError("Quantity must be a positive whole number.");
      return;
    }
    if (!Number.isFinite(discountValue) || discountValue < 0 || discountValue > subtotal) {
      setError("Discount must be between zero and the subtotal.");
      return;
    }
    if (!Number.isFinite(taxValue) || taxValue < 0 || taxValue > 100) {
      setError("Tax percentage must be between 0 and 100.");
      return;
    }

    const payload = {
      customer: customerId,
      items: [{ product: selectedProductId, quantity: qty }],
      discountAmount: discountValue,
      taxPercent: taxValue,
      dueDate,
      notes: notes.trim(),
    };

    setSaving(true);
    try {
      const response = await api.post<ApiResult<Invoice>>("/invoices", payload);
      if (!response.data?.success || !response.data.data) {
        throw new Error(response.data?.message || "Invoice could not be created.");
      }
      setInvoices((current) => [response.data.data, ...current.filter((item) => item._id !== response.data.data._id)]);
      setModalOpen(false);
      resetForm();
    } catch (e) {
      setError(getErrorMessage(e, "Unable to create invoice."));
    } finally {
      setSaving(false);
    }
  }

  async function issueInvoice(invoice: Invoice) {
    if (!isAdmin || invoice.status !== "Draft") return;
    if (!window.confirm(`Issue invoice ${invoice.invoiceNumber}? A draft invoice will become issued.`)) return;
    setIssuingId(invoice._id);
    setPageError("");
    try {
      const response = await api.patch<ApiResult<Invoice>>(`/invoices/${invoice._id}/issue`);
      if (!response.data?.success || !response.data.data) {
        throw new Error(response.data?.message || "Invoice could not be issued.");
      }
      setInvoices((current) => current.map((item) => item._id === invoice._id ? response.data.data : item));
      setViewInvoice((current) => current?._id === invoice._id ? response.data.data : current);
    } catch (e) {
      setPageError(getErrorMessage(e, "Unable to issue invoice."));
    } finally {
      setIssuingId(null);
    }
  }

  function exportCSV() {
    const headers = ["Invoice", "Customer", "Invoice Date", "Due Date", "Subtotal", "Discount", "Tax", "Total", "Amount Paid", "Outstanding", "Payment Status", "Status"];
    const rows = filteredInvoices.map((invoice) => [
      invoice.invoiceNumber,
      customerLabel(invoice.customer, invoice.customerName),
      invoice.issueDate,
      invoice.dueDate,
      invoice.subtotal,
      invoice.discountAmount,
      invoice.taxAmount,
      invoice.totalAmount,
      invoice.amountPaid,
      Math.max(0, invoice.totalAmount - invoice.amountPaid),
      invoice.paymentStatus,
      getDisplayStatus(invoice),
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "distribuflow-invoices.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function printInvoice(invoice: Invoice) {
    const printWindow = window.open("", "_blank", "width=800,height=700");
    if (!printWindow) {
      window.alert("Please allow pop-ups to print the invoice.");
      return;
    }
    const escapeHtml = (value: unknown) =>
      String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
      })[character] || character);
    const rows = (invoice.items || []).map((item) => `
      <tr>
        <td>${escapeHtml(productLabel(item))}</td>
        <td>${escapeHtml(item.sku || "")}</td>
        <td>${item.quantity}</td>
        <td>${money(item.unitPrice)}</td>
        <td>${money(item.lineTotal)}</td>
      </tr>`).join("");

    printWindow.document.write(`<!DOCTYPE html>
      <html><head><title>${escapeHtml(invoice.invoiceNumber)}</title>
      <style>
        body{font-family:Arial,sans-serif;padding:36px;color:#1e293b}
        h1{color:#2563eb} .meta{line-height:1.8;margin-bottom:28px}
        table{width:100%;border-collapse:collapse;margin-top:20px}
        th,td{padding:12px;border-bottom:1px solid #e2e8f0;text-align:left}
        .total{margin-top:24px;text-align:right;font-size:20px;font-weight:bold}
        .muted{color:#64748b;font-size:12px}
      </style></head><body>
      <h1>DistribuFlow</h1><h2>Sales Invoice</h2>
      <div class="meta">
        <strong>Invoice:</strong> ${escapeHtml(invoice.invoiceNumber)}<br/>
        <strong>Customer:</strong> ${escapeHtml(customerLabel(invoice.customer, invoice.customerName))}<br/>
        <strong>Invoice date:</strong> ${escapeHtml(dateLabel(invoice.issueDate))}<br/>
        <strong>Due date:</strong> ${escapeHtml(dateLabel(invoice.dueDate))}<br/>
        <strong>Status:</strong> ${escapeHtml(getDisplayStatus(invoice))}<br/>
        <strong>Payment status:</strong> ${escapeHtml(invoice.paymentStatus)}
      </div>
      <table><thead><tr><th>Product</th><th>SKU</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <p style="text-align:right">Subtotal: ${money(invoice.subtotal)}</p>
      <p style="text-align:right">Discount: -${money(invoice.discountAmount)}</p>
      <p style="text-align:right">Tax (${Number(invoice.taxPercent || 0)}%): ${money(invoice.taxAmount)}</p>
      <div class="total">Total: ${money(invoice.totalAmount)}</div>
      <p style="text-align:right">Paid: ${money(invoice.amountPaid)}</p>
      <p style="text-align:right">Outstanding: ${money(Math.max(0, invoice.totalAmount - invoice.amountPaid))}</p>
      ${invoice.notes ? `<p><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</p>` : ""}
      <p class="muted">Generated from DistribuFlow CRM.</p>
      <script>window.onload = () => window.print();</script>
      </body></html>`);
    printWindow.document.close();
  }

  if (authLoading || (user && loadingData)) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 text-sm text-slate-500">
        <span className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        Loading invoices...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 p-6 text-center">
        <div>
          <p className="font-semibold text-slate-800">Please log in to view invoices.</p>
          <Link href="/login" className="mt-3 inline-block text-sm font-semibold text-blue-600">Go to login</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <Link href="/dashboard" aria-label="Back to dashboard" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50">
            <ArrowLeft size={19} />
          </Link>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">DistribuFlow CRM</p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">Billing &amp; Invoices</h1>
            <p className="mt-1 text-sm text-slate-500">Create invoices and track customer payments.</p>
          </div>
          <button onClick={openCreateModal} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 sm:px-4">
            <Plus size={18} /><span className="hidden sm:inline">Create Invoice</span><span className="sm:hidden">Create</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        {pageError && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2"><AlertCircle size={18} />{pageError}</span>
            <button onClick={() => void loadData()} className="font-semibold underline">Try again</button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard title="Total Invoices" value={String(invoices.length)} detail="Live invoice records" icon={<FileText size={21} />} />
          <SummaryCard title="Total Billed" value={money(totalBilled)} detail="Excludes cancelled invoices" icon={<IndianRupee size={21} />} />
          <SummaryCard title="Collected" value={money(collected)} detail="Recorded completed payments" icon={<CheckCircle2 size={21} />} />
          <SummaryCard title="Outstanding" value={money(outstanding)} detail="Billed less recorded payments" icon={<Clock3 size={21} />} />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="font-bold">Invoice Register</h2>
              <p className="mt-1 text-sm text-slate-500">{filteredInvoices.length} invoice(s) found</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => void loadData()} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50">
                <RefreshCw size={16} /> Refresh
              </button>
              <button onClick={exportCSV} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50">
                <FileText size={17} /> Export CSV
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 p-4 sm:flex-row">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3">
              <Search size={18} className="shrink-0 text-slate-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice number or customer..." className="min-w-0 flex-1 py-3 text-sm outline-none" />
            </div>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm">
              <option value="All">All statuses</option>
              <option value="Draft">Draft</option>
              <option value="Sent">Sent</option>
              <option value="Paid">Paid</option>
              <option value="Overdue">Overdue</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Invoice</th>
                  <th className="px-5 py-4 font-semibold">Customer</th>
                  <th className="px-5 py-4 font-semibold">Invoice Date</th>
                  <th className="px-5 py-4 font-semibold">Due Date</th>
                  <th className="px-5 py-4 font-semibold">Amount</th>
                  <th className="px-5 py-4 font-semibold">Payment</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((invoice) => {
                  const status = getDisplayStatus(invoice);
                  return (
                    <tr key={invoice._id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-blue-700">{invoice.invoiceNumber}</td>
                      <td className="whitespace-nowrap px-5 py-4 font-medium">{customerLabel(invoice.customer, invoice.customerName)}</td>
                      <td className="whitespace-nowrap px-5 py-4">{dateLabel(invoice.issueDate)}</td>
                      <td className="whitespace-nowrap px-5 py-4">{dateLabel(invoice.dueDate)}</td>
                      <td className="whitespace-nowrap px-5 py-4 font-semibold">{money(invoice.totalAmount)}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${invoice.paymentStatus === "Paid" ? "bg-emerald-50 text-emerald-700" : invoice.paymentStatus === "Partially Paid" ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>
                          {invoice.paymentStatus || "Unpaid"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === "Paid" ? "bg-emerald-50 text-emerald-700" : status === "Overdue" || status === "Cancelled" ? "bg-red-50 text-red-700" : status === "Draft" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700"}`}>
                          {status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <button title="View invoice" onClick={() => setViewInvoice(invoice)} className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Eye size={17} /></button>
                          <button title="Print invoice" onClick={() => printInvoice(invoice)} className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Printer size={17} /></button>
                          {isAdmin && invoice.status === "Draft" && (
                            <button disabled={issuingId === invoice._id} title="Issue invoice" onClick={() => void issueInvoice(invoice)} className="rounded-md p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"><Send size={17} /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loadingData && filteredInvoices.length === 0 && (
                  <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-500">{pageError ? "Invoice list could not be loaded." : "No invoices found."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500">Invoice records are loaded from your DistribuFlow backend. Payment status comes from recorded payments.</div>
        </section>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
          <form onSubmit={createInvoice} className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div><h2 className="text-lg font-bold">Create New Invoice</h2><p className="mt-1 text-sm text-slate-500">Choose an active customer and product.</p></div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button>
            </div>
            <div className="space-y-4 p-5">
              {activeCustomers.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Add an active customer before creating an invoice.</p>}
              {activeProducts.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Add an active product before creating an invoice.</p>}
              <Field label="Customer">
                <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="field" disabled={activeCustomers.length === 0}>
                  <option value="">Select customer</option>
                  {activeCustomers.map((customer) => <option key={customer._id} value={customer._id}>{customer.company ? `${customer.company} — ${customer.name}` : customer.name}</option>)}
                </select>
              </Field>
              <Field label="Due Date">
                <input type="date" required min={new Date().toISOString().slice(0, 10)} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="field" />
              </Field>
              <Field label="Product">
                <select required value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} className="field" disabled={activeProducts.length === 0}>
                  <option value="">Select product</option>
                  {activeProducts.map((product) => <option key={product._id} value={product._id}>{product.name} ({product.sku}) — {money(product.price)}</option>)}
                </select>
              </Field>
              {selectedProduct && <p className="text-xs text-slate-500">Current recorded stock: {selectedProduct.stockQuantity} {selectedProduct.unit || "piece"}. The backend validates product status and calculates the invoice total.</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Quantity">
                  <input type="number" required min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="field" />
                </Field>
                <Field label="Discount (₹)">
                  <input type="number" required min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} className="field" />
                </Field>
              </div>
              <Field label="Tax (%)">
                <input type="number" required min="0" max="100" step="0.01" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} className="field" />
              </Field>
              <Field label="Notes (optional)">
                <textarea maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} className="field min-h-20" placeholder="Payment terms or delivery notes..." />
              </Field>
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="flex justify-between text-sm text-slate-600"><span>Subtotal estimate</span><span>{money(subtotal)}</span></div>
                <div className="mt-2 flex justify-between text-sm text-slate-600"><span>Discount</span><span>- {money(discountValue)}</span></div>
                <div className="mt-2 flex justify-between text-sm text-slate-600"><span>Tax estimate ({taxValue}%)</span><span>{money(estimatedTax)}</span></div>
                <div className="mt-3 flex justify-between border-t border-slate-200 pt-3 font-bold"><span>Estimated Total</span><span className="text-blue-700">{money(estimatedTotal)}</span></div>
                <p className="mt-2 text-xs text-slate-500">Final amounts are calculated and validated by the backend.</p>
              </div>
            </div>
            {error && <p role="alert" className="mx-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-3 border-t border-slate-100 p-5">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving || activeCustomers.length === 0 || activeProducts.length === 0} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? "Creating..." : "Create Invoice"}</button>
            </div>
          </form>
        </div>
      )}

      {viewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
          <div className="my-6 w-full max-w-lg rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div><h2 className="text-lg font-bold">{viewInvoice.invoiceNumber}</h2><p className="mt-1 text-sm text-slate-500">{customerLabel(viewInvoice.customer, viewInvoice.customerName)}</p></div>
              <button onClick={() => setViewInvoice(null)} aria-label="Close details" className="rounded-lg p-2 hover:bg-slate-100"><X size={19} /></button>
            </div>
            <div className="space-y-4 p-5">
              <div className="flex justify-between gap-4 text-sm"><span className="text-slate-500">Invoice date</span><span>{dateLabel(viewInvoice.issueDate)}</span></div>
              <div className="flex justify-between gap-4 text-sm"><span className="text-slate-500">Due date</span><span>{dateLabel(viewInvoice.dueDate)}</span></div>
              <div className="flex justify-between gap-4 text-sm"><span className="text-slate-500">Status</span><strong>{getDisplayStatus(viewInvoice)}</strong></div>
              <div className="flex justify-between gap-4 text-sm"><span className="text-slate-500">Payment status</span><strong>{viewInvoice.paymentStatus}</strong></div>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {(viewInvoice.items || []).map((item, index) => (
                  <div key={`${viewInvoice._id}-${index}`} className="flex justify-between gap-3 p-3 text-sm">
                    <div><p className="font-medium">{productLabel(item)}</p><p className="mt-1 text-xs text-slate-500">{item.quantity} × {money(item.unitPrice)}</p></div>
                    <p className="font-semibold">{money(item.lineTotal)}</p>
                  </div>
                ))}
              </div>
              <div className="space-y-2 border-t border-slate-200 pt-4 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span>{money(viewInvoice.subtotal)}</span></div>
                <div className="flex justify-between"><span>Discount</span><span>- {money(viewInvoice.discountAmount)}</span></div>
                <div className="flex justify-between"><span>Tax</span><span>{money(viewInvoice.taxAmount)}</span></div>
                <div className="flex justify-between font-bold"><span>Total</span><span>{money(viewInvoice.totalAmount)}</span></div>
                <div className="flex justify-between"><span>Amount paid</span><span>{money(viewInvoice.amountPaid)}</span></div>
                <div className="flex justify-between font-semibold"><span>Outstanding</span><span>{money(Math.max(0, viewInvoice.totalAmount - viewInvoice.amountPaid))}</span></div>
              </div>
              {viewInvoice.notes && <p className="rounded-lg bg-slate-50 p-3 text-sm"><strong>Notes:</strong> {viewInvoice.notes}</p>}
              {isAdmin && viewInvoice.status === "Draft" && (
                <button disabled={issuingId === viewInvoice._id} onClick={() => void issueInvoice(viewInvoice)} className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2.5 font-semibold text-white disabled:opacity-60">
                  <Send size={17} />{issuingId === viewInvoice._id ? "Issuing..." : "Issue Invoice"}
                </button>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 p-5">
              <button onClick={() => printInvoice(viewInvoice)} className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold"><Printer size={17} /> Print</button>
              <button onClick={() => setViewInvoice(null)} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Close</button>
            </div>
          </div>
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      {children}
    </label>
  );
}
