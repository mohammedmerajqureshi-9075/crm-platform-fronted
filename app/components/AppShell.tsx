
"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import Sidebar from "./Sidebar";

export default function AppShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();

  const authPages = [
    "/login",
    "/signup",
    "/pending-approval",
    "/unauthorized",
  ];

  const isAuthPage = authPages.includes(pathname);

  if (isAuthPage) {
    return <>{children}</>;
  }

  return (
    <>
      <Sidebar />

      <div className="min-h-screen lg:pl-64">
        {children}
      </div>
    </>
  );
}
