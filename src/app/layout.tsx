import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FGS — Order Balance & Live Orders",
  description: "SRT-POB Order Balance and Live Month Order Tracker",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
