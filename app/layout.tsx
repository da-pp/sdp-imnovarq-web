import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { SesionProvider } from "@/lib/sesion/sesion";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--fuente-cormorant",
  subsets: ["latin"],
  weight: ["300", "400"],
  display: "swap",
});

const inter = Inter({
  variable: "--fuente-inter",
  subsets: ["latin"],
  weight: ["300", "400"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { template: "%s | Innovarq", default: "Innovarq" },
  description: "Gestión de obras de Innovarq Studio",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#111110",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${cormorant.variable} ${inter.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        <SesionProvider>{children}</SesionProvider>
      </body>
    </html>
  );
}
