"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Search, Plus, IndianRupee, Wallet, Clock3,
  CheckCircle2, X, Eye, Download, RefreshCw,
} from "lucide-react";
import api from "@/lib/api";

type PaymentStatus = "Completed" | "Pending" | "Failed" | "Paid" | "Unpaid";
type PaymentMode = "Cash" | "UPI" | "Bank Transfer" | "Cheque" | "Other";

type CustomerOption = { _id: string; name: string; company?: string };
type InvoiceOption = {
  _id: string;
  invoiceNumber?: string;
  number?: string;
  customer?: string | { _id?: string; name?: string };
  customerName?: string;
  status?: string;
  paymentStatus?: string;
  totalAmount?: number;
  amountPaid?: number;
  balanceDue?: number;
};
type Payment = {
  _id: string;
  receipt: string;
  customer: string;
  invoice: string;
  amount: number;
  date: string;
  mode: PaymentMode;
  status: PaymentStatus;
  reference: string;
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);

const dateLabel = (date: string) => {
  if (!date) return "—";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
  });
};

function unwrapArray<T>(response: any): T[] {
  const body = response?.data;
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.payments)) return body.payments;
  if (Array.isArray(body?.customers)) return body.customers;
  if (Array.isArray(body?.invoices)) return body.invoices;
  if (Array.isArray(body?.results)) return body.results;
  return [];
}

function idOf(value: any): string {
  if (typeof value === "string") return value;
  return value?._id || value?.id || "";
}

function normalisePayment(raw: any): Payment {
  const invoiceValue = raw.invoice || raw.invoiceId || raw.relatedInvoice;
  const customerValue = raw.customer || raw.customerId || invoiceValue?.customer;
  const rawStatus = String(raw.status || raw.paymentStatus || "Pending");
  const status: PaymentStatus =
    ["Completed", "Paid", "Success", "Successful"].includes(rawStatus) ? "Completed" :
    ["Failed", "Rejected"].includes(rawStatus) ? "Failed" : "Pending";
  const rawMode = String(raw.paymentMethod || raw.mode || raw.method || "Other");
  const mode = (["Cash", "UPI", "Bank Transfer", "Cheque"].includes(rawMode) ? rawMode : "Other") as PaymentMode;
  return {
    _id: String(raw._id || raw.id || raw.receiptNumber || `${Date.now()}-${Math.random()}`),
    receipt: String(raw.receiptNumber || raw.receipt || raw.paymentNumber || raw._id || raw.id || "Payment"),
    customer: typeof customerValue === "object"
      ? String(customerValue?.name || invoiceValue?.customerName || "Customer")
      : String(raw.customerName || invoiceValue?.customerName || "Customer"),
    invoice: typeof invoiceValue === "object"
      ? String(invoiceValue?.invoiceNumber || invoiceValue?.number || invoiceValue?._id || "Invoice")
      : String(raw.invoiceNumber || invoiceValue || "Invoice"),
    amount: Number(raw.amount ?? raw.amountPaid ?? raw.paymentAmount ?? 0),
    date: String(raw.paymentDate || raw.date || raw.createdAt || ""),
    mode,
    status,
    reference: String(raw.reference || raw.transactionId || raw.referenceNumber || "—"),
  };
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [modeFilter, setModeFilter] = useState("All");
  const [showForm, setShowForm] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [mode, setMode] = useState<PaymentMode>("UPI");
  const [reference, setReference] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [paymentRes, customerRes, invoiceRes] = await Promise.all([
        api.get("/payments"),
        api.get("/customers"),
        api.get("/invoices"),
      ]);
      setPayments(unwrapArray(paymentRes).map(normalisePayment));
      setCustomers(unwrapArray<CustomerOption>(customerRes));
      setInvoices(unwrapArray<InvoiceOption>(invoiceRes));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.response?.data?.error ||
        "Payment data load nahi hua. Backend API route aur server status check karein.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setDate(new Date().toISOString().slice(0, 10));
    void loadData();
  }, [loadData]);

  const eligibleInvoices = useMemo(() => invoices.filter((inv) => {
    const status = String(inv.status || "").toLowerCase();
    const paymentStatus = String(inv.paymentStatus || "").toLowerCase();
    return status === "issued" || status === "sent" ||
      (Boolean(status) && !["draft", "cancelled", "canceled"].includes(status) &&
        !["paid"].includes(paymentStatus));
  }), [invoices]);

  const selectedInvoice = invoices.find((inv) => inv._id === invoiceId);
  const selectedInvoiceCustomer = selectedInvoice
    ? (typeof selectedInvoice.customer === "object"
      ? selectedInvoice.customer?.name
      : selectedInvoice.customerName || customers.find(c => c._id === selectedInvoice.customer)?.name)
    : "";

  const filteredPayments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return payments.filter((payment) => {
      const matchesSearch = [payment.receipt, payment.customer, payment.invoice, payment.reference]
        .some((value) => value.toLowerCase().includes(query));
      const matchesStatus = statusFilter === "All" ||
        (statusFilter === "Completed" ? payment.status === "Completed" : payment.status === statusFilter);
      const matchesMode = modeFilter === "All" || payment.mode === modeFilter;
      return matchesSearch && matchesStatus && matchesMode;
    });
  }, [payments, search, statusFilter, modeFilter]);

  const completedTotal = payments.filter(p => p.status === "Completed").reduce((sum, p) => sum + p.amount, 0);
  const pendingTotal = payments.filter(p => p.status === "Pending").reduce((sum, p) => sum + p.amount, 0);
  const failedTotal = payments.filter(p => p.status === "Failed").reduce((sum, p) => sum + p.amount, 0);

  function resetForm() {
    setInvoiceId("");
    setAmount("");
    setDate(new Date().toISOString().slice(0, 10));
    setMode("UPI");
    setReference("");
    setError("");
    setNotice("");
  }

  async function addPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const parsedAmount = Number(amount);
    if (!invoiceId) { setError("Pehle invoice select karein."); return; }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Payment amount zero se zyada hona chahiye."); return;
    }
    if (selectedInvoice?.totalAmount != null && selectedInvoice.amountPaid != null &&
        parsedAmount > Math.max(0, selectedInvoice.totalAmount - selectedInvoice.amountPaid)) {
      setError("Payment amount invoice ke remaining balance se zyada hai."); return;
    }
    setSaving(true);
    try {
      // Backend should validate invoice eligibility and calculate the final payment state.
      const payload = {
        invoice: invoiceId,
        amount: parsedAmount,
        paymentMethod: mode,
        paymentDate: date,
        reference: reference.trim(),
      };
      await api.post("/payments", payload);
      setShowForm(false);
      resetForm();
      setNotice("Payment backend par save ho gaya.");
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.response?.data?.error ||
        "Payment save nahi hua. Backend ke payment controller ke required fields check karein.");
    } finally {
      setSaving(false);
    }
  }

  function exportCSV() {
    const headers = ["Receipt", "Customer", "Invoice", "Amount", "Date", "Mode", "Status", "Reference"];
    const rows = filteredPayments.map(p => [p.receipt, p.customer, p.invoice, p.amount, p.date, p.mode, p.status, p.reference]);
    const csv = [headers, ...rows].map(row =>
      row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")
    ).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "distribuflow-payments.csv";
    anchor.click();
    URL.revokeObjectURL(url);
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
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">Payments &amp; Collections</h1>
            <p className="mt-1 text-sm text-slate-500">Track customer collections and payment records.</p>
          </div>
          <button onClick={() => { resetForm(); setShowForm(true); }} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 sm:px-4">
            <Plus size={18} /><span className="hidden sm:inline">Record Payment</span><span className="sm:hidden">Record</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
        {error && !showForm && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard title="Total Records" value={String(payments.length)} detail="All payment entries" icon={<Wallet size={21} />} />
          <SummaryCard title="Collected" value={money(completedTotal)} detail="Completed records only" icon={<CheckCircle2 size={21} />} />
          <SummaryCard title="Pending" value={money(pendingTotal)} detail="Awaiting confirmation" icon={<Clock3 size={21} />} />
          <SummaryCard title="Failed" value={money(failedTotal)} detail="Not counted as collected" icon={<IndianRupee size={21} />} />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div><h2 className="font-bold">Collection Register</h2><p className="mt-1 text-sm text-slate-500">{filteredPayments.length} payment record(s)</p></div>
            <div className="flex gap-2">
              <button onClick={() => void loadData()} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"><RefreshCw size={16} /> Refresh</button>
              <button onClick={exportCSV} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"><Download size={17} /> Export CSV</button>
            </div>
          </div>
          <div className="grid gap-3 p-4 md:grid-cols-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3"><Search size={18} className="text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search receipt, customer..." className="min-w-0 flex-1 py-3 text-sm outline-none" /></div>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm">
              <option value="All">All statuses</option><option value="Completed">Completed</option><option value="Pending">Pending</option><option value="Failed">Failed</option>
            </select>
            <select value={modeFilter} onChange={e => setModeFilter(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm">
              <option value="All">All payment modes</option><option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Bank Transfer">Bank Transfer</option><option value="Cheque">Cheque</option><option value="Other">Other</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>
                <th className="px-5 py-4 font-semibold">Receipt</th><th className="px-5 py-4 font-semibold">Customer</th><th className="px-5 py-4 font-semibold">Invoice</th><th className="px-5 py-4 font-semibold">Date</th><th className="px-5 py-4 font-semibold">Mode</th><th className="px-5 py-4 font-semibold">Amount</th><th className="px-5 py-4 font-semibold">Status</th><th className="px-5 py-4 text-right font-semibold">Action</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-500">Loading payments…</td></tr> :
                  filteredPayments.map(payment => <tr key={payment._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-blue-700">{payment.receipt}</td>
                    <td className="whitespace-nowrap px-5 py-4 font-medium">{payment.customer}</td>
                    <td className="whitespace-nowrap px-5 py-4">{payment.invoice}</td>
                    <td className="whitespace-nowrap px-5 py-4">{dateLabel(payment.date)}</td>
                    <td className="whitespace-nowrap px-5 py-4">{payment.mode}</td>
                    <td className="whitespace-nowrap px-5 py-4 font-semibold">{money(payment.amount)}</td>
                    <td className="px-5 py-4"><StatusBadge status={payment.status} /></td>
                    <td className="px-5 py-4 text-right"><button title="View payment" onClick={() => setSelectedPayment(payment)} className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Eye size={17} /></button></td>
                  </tr>)}
                {!loading && filteredPayments.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-500">No payment records found.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500">Records are loaded from the CRM backend. This page records collections; it does not initiate an actual bank/UPI transaction.</div>
        </section>
      </div>

      {showForm && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
        <form onSubmit={addPayment} className="my-6 w-full max-w-xl rounded-2xl bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 p-5"><div><h2 className="text-lg font-bold">Record Customer Payment</h2><p className="mt-1 text-sm text-slate-500">Record a collection against an eligible invoice.</p></div><button type="button" onClick={() => setShowForm(false)} aria-label="Close" className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button></div>
          <div className="space-y-4 p-5">
            <Field label="Invoice">
              <select required value={invoiceId} onChange={e => setInvoiceId(e.target.value)} className="field">
                <option value="">Select an issued invoice</option>
                {eligibleInvoices.map(inv => <option key={inv._id} value={inv._id}>{inv.invoiceNumber || inv.number || inv._id} — {typeof inv.customer === "object" ? inv.customer?.name : inv.customerName || customers.find(c => c._id === inv.customer)?.name || "Customer"}{inv.totalAmount != null ? ` — ${money(Math.max(0, inv.totalAmount - Number(inv.amountPaid || 0)))}` : ""}</option>)}
              </select>
            </Field>
            {selectedInvoice && <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800"><p><strong>Customer:</strong> {selectedInvoiceCustomer || "—"}</p>{selectedInvoice.totalAmount != null && <p className="mt-1"><strong>Invoice balance:</strong> {money(Math.max(0, selectedInvoice.totalAmount - Number(selectedInvoice.amountPaid || 0)))}</p>}</div>}
            {eligibleInvoices.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Abhi koi eligible issued invoice nahi mila. Pehle invoice ko issue karein; draft/cancelled invoices par payment record nahi ki ja sakti.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Amount (₹)"><input type="number" required min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Enter amount" className="field" /></Field>
              <Field label="Payment Date"><input type="date" required value={date} onChange={e => setDate(e.target.value)} className="field" /></Field>
            </div>
            <Field label="Payment Mode"><select value={mode} onChange={e => setMode(e.target.value as PaymentMode)} className="field"><option value="Cash">Cash</option><option value="UPI">UPI</option><option value="Bank Transfer">Bank Transfer</option><option value="Cheque">Cheque</option><option value="Other">Other</option></select></Field>
            <Field label="Transaction / Reference ID (optional)"><input value={reference} onChange={e => setReference(e.target.value)} placeholder="e.g. UTR or transaction reference" className="field" /></Field>
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-100 p-5"><button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="submit" disabled={saving || eligibleInvoices.length === 0} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Saving…" : "Save Payment"}</button></div>
        </form>
      </div>}

      {selectedPayment && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
        <div className="my-6 w-full max-w-lg rounded-2xl bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 p-5"><div><p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Payment details</p><h2 className="mt-1 text-lg font-bold">{selectedPayment.receipt}</h2></div><button onClick={() => setSelectedPayment(null)} aria-label="Close details" className="rounded-lg p-2 hover:bg-slate-100"><X size={20} /></button></div>
          <div className="space-y-4 p-5">
            <Detail label="Customer" value={selectedPayment.customer} /><Detail label="Invoice" value={selectedPayment.invoice} /><Detail label="Payment date" value={dateLabel(selectedPayment.date)} /><Detail label="Payment mode" value={selectedPayment.mode} /><Detail label="Reference" value={selectedPayment.reference} />
            <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm text-slate-500">Payment amount</p><p className="mt-1 text-2xl font-bold">{money(selectedPayment.amount)}</p></div>
            <div className="flex items-center justify-between text-sm"><span className="text-slate-500">Status</span><StatusBadge status={selectedPayment.status} /></div>
          </div>
          <div className="flex justify-end border-t border-slate-100 p-5"><button onClick={() => setSelectedPayment(null)} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Close</button></div>
        </div>
      </div>}
    </main>
  );
}

function SummaryCard({ title, value, detail, icon }: { title: string; value: string; detail: string; icon: React.ReactNode }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500">{title}</p><div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">{icon}</div></div><p className="mt-4 text-2xl font-bold">{value}</p><p className="mt-2 text-xs text-slate-500">{detail}</p></div>;
}

function StatusBadge({ status }: { status: PaymentStatus }) {
  const normal = status === "Paid" ? "Completed" : status;
  const styles: Record<string, string> = {
    Completed: "bg-emerald-50 text-emerald-700",
    Pending: "bg-amber-50 text-amber-700",
    Failed: "bg-red-50 text-red-700",
    Unpaid: "bg-amber-50 text-amber-700",
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles[normal] || styles.Pending}`}>{normal}</span>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-slate-500">{label}</span><span className="text-right font-medium">{value}</span></div>;
}
