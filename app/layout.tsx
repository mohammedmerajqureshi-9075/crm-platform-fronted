
import type { Metadata } from "next";
import "./globals.css";
import Providers from "./components/Providers";
import AppShell from "./components/AppShell";

export const metadata: Metadata = {
  title: "DistribuFlow | Distribution CRM",
  description: "Distribution management CRM by GenAlliance",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-800">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
