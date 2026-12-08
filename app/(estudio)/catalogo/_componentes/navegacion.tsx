"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECCIONES = [
  { href: "/catalogo", texto: "Ítems y rubros" },
  { href: "/catalogo/aumento", texto: "Aumento masivo" },
  { href: "/catalogo/plantillas", texto: "Plantillas" },
  { href: "/catalogo/clausulas", texto: "Cláusulas" },
];

/** Secciones del catálogo (RF-1 a RF-4). */
export function NavegacionCatalogo() {
  const ruta = usePathname();
  return (
    <nav aria-label="Catálogo" className="flex flex-wrap gap-x-6 gap-y-2 border-b pb-3">
      {SECCIONES.map((s) => (
        <Link
          key={s.href}
          href={s.href}
          aria-current={ruta === s.href ? "page" : undefined}
          className="etiqueta min-h-11 content-center text-tinta/55 hover:text-tinta aria-[current=page]:text-tinta aria-[current=page]:underline aria-[current=page]:underline-offset-8"
        >
          {s.texto}
        </Link>
      ))}
    </nav>
  );
}
