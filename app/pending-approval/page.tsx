import Link from "next/link";

export default function PendingApprovalPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-2xl">
          ⏳
        </div>

        <h1 className="text-2xl font-bold text-slate-900">
          Approval Pending
        </h1>

        <p className="mt-3 leading-7 text-slate-600">
          Your Staff access request has been submitted. An Admin must approve
          your account before you can access DistribuFlow.
        </p>

        <Link
          href="/login"
          className="mt-6 inline-flex rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700"
        >
          Back to login
        </Link>
      </div>
    </main>
  );
}