"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PERFILES_AGENDA, PERFILES_CLIENTES, PERFILES_COBROS, PERFILES_COMPRAS, PERFILES_DASHBOARD, PERFILES_INCIDENCIAS, PERFILES_LEGAJOS, PERFILES_MI_AGENDA, PERFILES_MI_CREDENCIAL, PERFILES_MI_LEGAJO, PERFILES_MIS_COBROS, PERFILES_A_PAGAR, PERFILES_CAJA_CHICA, PERFILES_CATALOGO_ESTUDIO, PERFILES_PAGOS_CONTRATISTAS, PERFILES_MIS_TAREAS, PERFILES_OBRAS, PERFILES_PORTAL, PERFILES_PRESUPUESTOS, PERFILES_PROVEEDORES, PERFILES_SEMANA, PERFILES_SISTEMA } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";

/** Barra superior de las áreas con sesión. */
export function Cabecera() {
  const { usuario, cerrar } = useSesion();
  const router = useRouter();
  const ruta = usePathname();
  if (!usuario) return null;

  const enlaces = [
    ...(PERFILES_AGENDA.includes(usuario.perfil) ? [{ href: "/agenda", texto: "Agenda", activo: ruta.startsWith("/agenda") }] : []),
    ...(PERFILES_CLIENTES.includes(usuario.perfil)
      ? [{ href: "/clientes", texto: "Clientes", activo: ruta.startsWith("/clientes") || ruta.startsWith("/relevamientos") }]
      : []),
    ...(PERFILES_PRESUPUESTOS.includes(usuario.perfil)
      ? [
          { href: "/presupuestos", texto: "Presupuestos", activo: ruta.startsWith("/presupuestos") },
          { href: "/catalogo", texto: "Catálogo", activo: ruta === "/catalogo" || ruta.startsWith("/catalogo/") },
        ]
      : []),
    // Spec 013: el catálogo del estudio (reventa), distinto del de trabajos.
    ...(PERFILES_CATALOGO_ESTUDIO.includes(usuario.perfil)
      ? [{ href: "/catalogo-estudio", texto: "Catálogo del estudio", activo: ruta.startsWith("/catalogo-estudio") }]
      : []),
    // Spec 014: proveedores de los encargos a terceros.
    ...(PERFILES_PROVEEDORES.includes(usuario.perfil) ? [{ href: "/proveedores", texto: "Proveedores", activo: ruta.startsWith("/proveedores") }] : []),
    ...(PERFILES_DASHBOARD.includes(usuario.perfil) ? [{ href: "/dashboard", texto: "Tablero", activo: ruta.startsWith("/dashboard") }] : []),
    ...(PERFILES_OBRAS.includes(usuario.perfil) ? [{ href: "/obras", texto: "Obras", activo: ruta.startsWith("/obras") }] : []),
    // Spec 015 (H14): la bandeja de incidencias pendientes.
    ...(PERFILES_INCIDENCIAS.includes(usuario.perfil) ? [{ href: "/incidencias", texto: "Incidencias", activo: ruta.startsWith("/incidencias") }] : []),
    ...(PERFILES_SEMANA.includes(usuario.perfil) ? [{ href: "/cronograma/semana", texto: "Semana", activo: ruta.startsWith("/cronograma") }] : []),
    ...(PERFILES_MIS_TAREAS.includes(usuario.perfil) ? [{ href: "/mis-tareas", texto: "Mis tareas", activo: ruta.startsWith("/mis-tareas") }] : []),
    ...(PERFILES_MI_AGENDA.includes(usuario.perfil) ? [{ href: "/mi-agenda", texto: "Mi agenda", activo: ruta.startsWith("/mi-agenda") }] : []),
    ...(PERFILES_PORTAL.includes(usuario.perfil) ? [
          { href: "/mi-obra", texto: "Mi obra", activo: ruta === "/mi-obra" || ruta.startsWith("/mi-obra/cronograma") },
          { href: "/mi-obra/checklist", texto: "Datos de mi obra", activo: ruta.startsWith("/mi-obra/checklist") },
          { href: "/mi-obra/galeria", texto: "Fotos", activo: ruta.startsWith("/mi-obra/galeria") },
          { href: "/mi-obra/pagos", texto: "Mis pagos", activo: ruta.startsWith("/mi-obra/pagos") },
          { href: "/mi-obra/entregas", texto: "Entregas", activo: ruta.startsWith("/mi-obra/entregas") },
          { href: "/mi-obra/terminaciones", texto: "Terminaciones", activo: ruta.startsWith("/mi-obra/terminaciones") },
          { href: "/mi-obra/encargos", texto: "Encargos", activo: ruta.startsWith("/mi-obra/encargos") },
          { href: "/mi-obra/reclamos", texto: "Reclamos", activo: ruta.startsWith("/mi-obra/reclamos") },
        ] : []),
    ...(PERFILES_COBROS.includes(usuario.perfil) ? [{ href: "/administracion/cobros", texto: "Cobros", activo: ruta.startsWith("/administracion/cobros") }] : []),
    ...(PERFILES_A_PAGAR.includes(usuario.perfil) ? [{ href: "/administracion/a-pagar", texto: "A pagar", activo: ruta.startsWith("/administracion/a-pagar") }] : []),
    ...(PERFILES_COMPRAS.includes(usuario.perfil) ? [{ href: "/administracion/compras", texto: "Compras", activo: ruta.startsWith("/administracion/compras") }] : []),
    ...(PERFILES_PAGOS_CONTRATISTAS.includes(usuario.perfil)
      ? [{ href: "/administracion/pagos-contratistas", texto: "Pagos a contratistas", activo: ruta.startsWith("/administracion/pagos-contratistas") }]
      : []),
    ...(PERFILES_CAJA_CHICA.includes(usuario.perfil) ? [{ href: "/caja-chica", texto: "Caja chica", activo: ruta.startsWith("/caja-chica") }] : []),
    ...(PERFILES_LEGAJOS.includes(usuario.perfil) ? [{ href: "/legajos", texto: "Legajos", activo: ruta.startsWith("/legajos") }] : []),
    ...(PERFILES_MI_CREDENCIAL.includes(usuario.perfil) ? [{ href: "/mi-credencial", texto: "Mi credencial", activo: ruta.startsWith("/mi-credencial") }] : []),
    ...(PERFILES_MIS_COBROS.includes(usuario.perfil) ? [{ href: "/mis-cobros", texto: "Mis cobros", activo: ruta.startsWith("/mis-cobros") }] : []),
    ...(PERFILES_MI_LEGAJO.includes(usuario.perfil) ? [{ href: "/mi-legajo", texto: "Mi legajo", activo: ruta.startsWith("/mi-legajo") }] : []),
    ...(PERFILES_SISTEMA.includes(usuario.perfil) ? [{ href: "/sistema/usuarios", texto: "Sistema", activo: ruta.startsWith("/sistema") }] : []),
    { href: "/perfil", texto: "Mi perfil", activo: ruta.startsWith("/perfil") },
  ];

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 bg-tinta px-6 py-2 text-marfil">
      <Link href="/" className="etiqueta text-salvia">
        Innovarq
      </Link>
      <nav aria-label="Principal" className="flex flex-wrap items-center gap-x-6">
        {enlaces.map((e) => (
          <Link
            key={e.href}
            href={e.href}
            aria-current={e.activo ? "page" : undefined}
            className="etiqueta inline-flex min-h-11 items-center whitespace-nowrap text-marfil/60 hover:text-marfil aria-[current=page]:text-marfil"
          >
            {e.texto}
          </Link>
        ))}
        <button
          type="button"
          onClick={async () => {
            await cerrar();
            router.replace("/login");
          }}
          className="etiqueta inline-flex min-h-11 items-center whitespace-nowrap text-marfil/60 hover:text-salvia-hover"
        >
          Cerrar sesión
        </button>
      </nav>
    </header>
  );
}
