import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NEXTLI · Panel operativo",
  description:
    "Panel operativo, gestor de pedidos activos y auto-bot de WhatsApp para NEXTLI Servicios Funerarios.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#10B981",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
