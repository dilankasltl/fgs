import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FGS — Order Balance & Live Orders",
  description: "SRT-POB Order Balance, Live Month Work Orders & FGS Scanner",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
