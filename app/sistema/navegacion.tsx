"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSesion } from "@/lib/sesion/sesion";

export function NavegacionSistema() {
  const ruta = usePathname();
  const { usuario } = useSesion();
  if (!usuario) return null;
  const secciones = [
    { href: "/sistema/usuarios", texto: "Usuarios" },
    { href: "/sistema/permisos", texto: "Permisos" },
    { href: "/sistema/auditoria", texto: "Auditoría" },
    { href: "/sistema/feriados", texto: "Feriados" },
    ...(usuario.perfil === "SISTEMA" ? [{ href: "/sistema/soporte", texto: "Soporte" }] : []),
  ];
  return (
    <nav aria-label="Sistema" className="overflow-x-auto border-b px-6">
      <ul className="mx-auto flex max-w-6xl gap-6">
        {secciones.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              aria-current={ruta === s.href ? "page" : undefined}
              className="etiqueta inline-block border-b border-transparent py-4 text-tinta/55 hover:text-tinta aria-[current=page]:border-tinta aria-[current=page]:text-tinta"
            >
              {s.texto}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
