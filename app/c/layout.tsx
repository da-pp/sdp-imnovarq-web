import type { Metadata } from "next";
import Link from "next/link";

// Spec 010 RF-7: la página que abre el QR no se indexa ni manda el token como referer.
export const metadata: Metadata = {
  title: "Credencial",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

/** Marco de la verificación pública de una credencial: mobile-first, sin la navegación del estudio. */
export default function LayoutCredencial({ children }: LayoutProps<"/c">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-tinta px-5 py-4">
        <Link href="/" className="etiqueta text-salvia">
          Innovarq Studio
        </Link>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-8">{children}</main>
    </div>
  );
}
