"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft, Search, Plus, Users, Download, Eye, Pencil, Trash2, X,
  Store, Phone, MapPin, RefreshCw, AlertCircle, Mail,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

type CustomerType = "Retailer" | "Wholesaler" | "Distributor";
type CustomerStatus = "Active" | "Inactive";

type Customer = {
  _id: string;
  name: string;
  company?: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  customerType: CustomerType;
  status: CustomerStatus;
  createdAt?: string;
};

type CustomerForm = {
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  customerType: CustomerType;
  status: CustomerStatus;
};

type ApiResult<T> = {
  success: boolean;
  data: T;
  message?: string;
  count?: number;
};

const emptyForm: CustomerForm = {
  name: "",
  company: "",
  phone: "",
  email: "",
  address: "",
  city: "",
  customerType: "Retailer",
  status: "Active",
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

function getErrorMessage(error: unknown, fallback: string) {
  const e = error as { response?: { data?: { message?: string } }; message?: string };
  return e?.response?.data?.message || e?.message || fallback;
}

export default function CustomersPage() {
  const { user, loading: authLoading, logout } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadCustomers = useCallback(async () => {
    setPageError("");
    try {
      const response = await api.get<ApiResult<Customer[]>>("/customers");
      if (!response.data?.success || !Array.isArray(response.data.data)) {
        throw new Error(response.data?.message || "Unexpected customers API response.");
      }
      setCustomers(response.data.data);
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      if (status === 401) {
        logout();
        return;
      }
      setPageError(getErrorMessage(e, "Could not load customers. Check the backend connection."));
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
    void loadCustomers();
  }, [authLoading, user, loadCustomers]);

  const filteredCustomers = useMemo(() => {
    const query = search.toLowerCase().trim();
    return customers.filter((customer) => {
      const matchesSearch = [
        customer.name,
        customer.company || "",
        customer.phone,
        customer.email || "",
        customer.city || "",
      ].some((value) => value.toLowerCase().includes(query));
      const matchesType = typeFilter === "All" || customer.customerType === typeFilter;
      const matchesStatus = statusFilter === "All" || customer.status === statusFilter;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [customers, search, typeFilter, statusFilter]);

  const activeCount = customers.filter((customer) => customer.status === "Active").length;
  const inactiveCount = customers.length - activeCount;

  function openAddModal() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEditModal(customer: Customer) {
    setEditingId(customer._id);
    setForm({
      name: customer.name || "",
      company: customer.company || "",
      phone: customer.phone || "",
      email: customer.email || "",
      address: customer.address || "",
      city: customer.city || "",
      customerType: customer.customerType || "Retailer",
      status: customer.status || "Active",
    });
    setError("");
    setModalOpen(true);
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!/^\d{10}$/.test(form.phone.trim())) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      company: form.company.trim(),
      phone: form.phone.trim(),
      email: form.email.trim().toLowerCase(),
      address: form.address.trim(),
      city: form.city.trim(),
      customerType: form.customerType,
      status: form.status,
    };

    if (!payload.name || !payload.phone) {
      setError("Contact person and phone number are required.");
      return;
    }

    setSaving(true);
    try {
      const response = editingId
        ? await api.put<ApiResult<Customer>>(`/customers/${editingId}`, payload)
        : await api.post<ApiResult<Customer>>("/customers", payload);

      if (!response.data?.success || !response.data.data) {
        throw new Error(response.data?.message || "Customer could not be saved.");
      }

      const saved = response.data.data;
      setCustomers((current) =>
        editingId
          ? current.map((customer) => customer._id === editingId ? saved : customer)
          : [saved, ...current.filter((customer) => customer._id !== saved._id)]
      );
      if (selected?._id === saved._id) setSelected(saved);
      setModalOpen(false);
      setForm(emptyForm);
      setEditingId(null);
    } catch (e) {
      setError(getErrorMessage(e, "Unable to save customer."));
    } finally {
      setSaving(false);
    }
  }

  async function deleteCustomer(customer: Customer) {
    if (user?.role !== "Admin") return;
    if (!window.confirm(`Delete ${customer.company || customer.name} from the customer list?`)) return;

    setDeletingId(customer._id);
    setPageError("");
    try {
      const response = await api.delete<ApiResult<unknown>>(`/customers/${customer._id}`);
      if (response.data?.success === false) {
        throw new Error(response.data.message || "Customer could not be deleted.");
      }
      setCustomers((current) => current.filter((item) => item._id !== customer._id));
      if (selected?._id === customer._id) setSelected(null);
    } catch (e) {
      setPageError(getErrorMessage(e, "Unable to delete customer."));
    } finally {
      setDeletingId(null);
    }
  }

  function exportCSV() {
    const headers = ["Contact Person", "Company", "Phone", "Email", "Address", "City", "Customer Type", "Status"];
    const rows = filteredCustomers.map((customer) => [
      customer.name, customer.company || "", customer.phone, customer.email || "",
      customer.address || "", customer.city || "", customer.customerType, customer.status,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "distribuflow-customers.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (authLoading || (user && loadingData)) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 text-sm text-slate-500">
        <span className="mr-3 h-5 w-5 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        Loading customers...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center bg-slate-50 p-6 text-center">
        <div>
          <p className="font-semibold text-slate-800">Please log in to view customers.</p>
          <Link href="/login" className="mt-3 inline-block text-sm font-semibold text-blue-600">Go to login</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800">
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl items-center gap-3">
          <Link href="/dashboard" className="rounded-lg border border-slate-200 p-2 hover:bg-slate-50" aria-label="Back to dashboard">
            <ArrowLeft size={19} />
          </Link>
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">DistribuFlow CRM</p>
            <h1 className="mt-1 text-xl font-bold sm:text-2xl">Customers</h1>
            <p className="mt-1 text-sm text-slate-500">Manage your shops and customer records.</p>
          </div>
          <button onClick={openAddModal} className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 sm:px-4">
            <Plus size={18} /><span className="hidden sm:inline">Add Customer</span><span className="sm:hidden">Add</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        {pageError && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2"><AlertCircle size={18} />{pageError}</span>
            <button onClick={() => void loadCustomers()} className="font-semibold underline">Try again</button>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <SummaryCard label="Total Customers" value={String(customers.length)} detail="Live customer records" icon={<Users size={21} />} />
          <SummaryCard label="Active Customers" value={String(activeCount)} detail="Status: Active" icon={<Store size={21} />} />
          <SummaryCard label="Inactive Customers" value={String(inactiveCount)} detail="Status: Inactive" icon={<Users size={21} />} />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="font-bold">Customer Directory</h2>
              <p className="mt-1 text-sm text-slate-500">{filteredCustomers.length} customer(s) found</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => void loadCustomers()} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50" title="Refresh customers">
                <RefreshCw size={16} /> Refresh
              </button>
              <button onClick={exportCSV} className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50">
                <Download size={17} /> Export CSV
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 p-4 sm:flex-row">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 px-3">
              <Search size={18} className="shrink-0 text-slate-400" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, company, phone or city..." className="min-w-0 flex-1 py-3 text-sm outline-none" />
            </div>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500">
              <option value="All">All customer types</option><option value="Retailer">Retailer</option><option value="Wholesaler">Wholesaler</option><option value="Distributor">Distributor</option>
            </select>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500">
              <option value="All">All statuses</option><option value="Active">Active</option><option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Customer</th><th className="px-5 py-4 font-semibold">Contact</th><th className="px-5 py-4 font-semibold">Type</th><th className="px-5 py-4 font-semibold">City</th><th className="px-5 py-4 font-semibold">Status</th><th className="px-5 py-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomers.map((customer) => (
                  <tr key={customer._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 font-bold text-blue-700">{(customer.company || customer.name || "CU").slice(0, 2).toUpperCase()}</div>
                        <div><p className="font-semibold">{customer.company || customer.name}</p><p className="mt-1 text-xs text-slate-500">{customer.name}</p></div>
                      </div>
                    </td>
                    <td className="px-5 py-4"><p>{customer.phone}</p><p className="mt-1 text-xs text-slate-500">{customer.email || "No email provided"}</p></td>
                    <td className="px-5 py-4"><span className="rounded-md bg-slate-100 px-2.5 py-1.5 text-xs font-medium">{customer.customerType}</span></td>
                    <td className="px-5 py-4">{customer.city || "—"}</td>
                    <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${customer.status === "Active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{customer.status}</span></td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => setSelected(customer)} title="View customer" className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Eye size={17} /></button>
                        <button onClick={() => openEditModal(customer)} title="Edit customer" className="rounded-md p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Pencil size={17} /></button>
                        {user.role === "Admin" && <button disabled={deletingId === customer._id} onClick={() => void deleteCustomer(customer)} title="Delete customer" className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"><Trash2 size={17} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loadingData && filteredCustomers.length === 0 && (
                  <tr><td colSpan={6} className="px-5 py-12 text-center text-slate-500">{pageError ? "Customer list could not be loaded." : "No customers found. Try another search or add a customer."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500">Customer data is loaded from your DistribuFlow backend.</div>
        </section>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/40 p-4">
          <form onSubmit={saveCustomer} className="my-6 w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div><h2 className="text-lg font-bold">{editingId ? "Edit Customer" : "Add New Customer"}</h2><p className="mt-1 text-sm text-slate-500">Enter the customer and business details.</p></div>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Close form"><X size={20} /></button>
            </div>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Contact Person"><input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="field" placeholder="Enter full name" /></Field>
              <Field label="Shop / Business Name"><input maxLength={120} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="field" placeholder="Enter shop name" /></Field>
              <Field label="Phone Number"><input required inputMode="numeric" maxLength={10} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} className="field" placeholder="10-digit mobile number" /></Field>
              <Field label="Email"><input type="email" maxLength={150} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="field" placeholder="customer@example.com" /></Field>
              <Field label="City"><input maxLength={80} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="field" placeholder="Enter city" /></Field>
              <Field label="Customer Type"><select value={form.customerType} onChange={(e) => setForm({ ...form, customerType: e.target.value as CustomerType })} className="field"><option>Retailer</option><option>Wholesaler</option><option>Distributor</option></select></Field>
              <Field label="Status"><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CustomerStatus })} className="field"><option>Active</option><option>Inactive</option></select></Field>
              <div className="sm:col-span-2"><Field label="Address"><textarea maxLength={500} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="field min-h-20" placeholder="Street, area, landmark..." /></Field></div>
            </div>
            {error && <p role="alert" className="mx-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-3 border-t border-slate-100 p-5">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? "Saving..." : editingId ? "Save Changes" : "Add Customer"}</button>
            </div>
          </form>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between"><div><h2 className="text-lg font-bold">{selected.company || selected.name}</h2><p className="mt-1 text-sm text-slate-500">{selected.name}</p></div><button onClick={() => setSelected(null)} aria-label="Close details" className="rounded-lg p-2 hover:bg-slate-100"><X size={19} /></button></div>
            <div className="mt-6 space-y-4 text-sm">
              <p className="flex items-center gap-3"><Phone size={17} className="text-slate-400" />{selected.phone}</p>
              <p className="flex items-center gap-3"><Mail size={17} className="text-slate-400" />{selected.email || "No email provided"}</p>
              <p className="flex items-center gap-3"><MapPin size={17} className="text-slate-400" />{[selected.address, selected.city].filter(Boolean).join(", ") || "No address provided"}</p>
              <p className="flex items-center gap-3"><Store size={17} className="text-slate-400" />Type: <strong>{selected.customerType}</strong></p>
              <p>Status: <strong>{selected.status}</strong></p>
              {selected.createdAt && <p>Created: <strong>{new Date(selected.createdAt).toLocaleDateString("en-IN")}</strong></p>}
            </div>
            <button onClick={() => setSelected(null)} className="mt-6 w-full rounded-lg bg-blue-600 py-2.5 font-semibold text-white">Close Details</button>
          </div>
        </div>
      )}
    </main>
  );
}

function SummaryCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500">{label}</p><div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">{icon}</div></div>
      <p className="mt-4 text-2xl font-bold">{value}</p><p className="mt-2 text-xs text-slate-500">{detail}</p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}{children}</label>;
}
