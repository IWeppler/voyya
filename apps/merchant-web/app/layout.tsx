import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AnalyticsProvider } from "@/components/analytics-provider";
import { PwaSetup } from "@/components/pwa";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Voyya Comercios",
  description: "Panel de gestión de pedidos para comercios de Voyya.",
  // iPhone: se abre sin la barra de Safari desde la pantalla de inicio.
  appleWebApp: { capable: true, title: "Comercios", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col"><PwaSetup /><AnalyticsProvider>{children}</AnalyticsProvider></body>
    </html>
  );
}
