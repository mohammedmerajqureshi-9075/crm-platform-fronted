import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="rounded-2xl border bg-white p-8 text-center">
        <h1 className="text-2xl font-bold text-slate-900">
          Access denied
        </h1>
        <p className="mt-3 text-slate-600">
          You do not have permission to access this page.
        </p>
        <Link href="/" className="mt-5 inline-block text-blue-600">
          Return to dashboard
        </Link>
      </div>
    </main>
  );
}