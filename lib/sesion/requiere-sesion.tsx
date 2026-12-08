"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, Suspense, useEffect } from "react";
import type { Perfil } from "@/lib/api/tipos";
import { RUTA_COMPLETAR_DATOS } from "@/lib/perfiles";
import { useSesion } from "./sesion";

type Props = {
  perfiles?: readonly Perfil[];
  /** Solo para "Completar datos": no desviar aunque falten datos obligatorios. */
  permitirPendientes?: boolean;
  children: ReactNode;
};

const Cargando = () => (
  <p className="p-8 text-sm text-tinta/50" role="status">
    Cargando…
  </p>
);

/**
 * Muestra el contenido solo con sesión (y perfil permitido); si no, va al login.
 * El Suspense permite prerenderizar el marco: la sesión y la ruta se resuelven en el cliente.
 */
export function RequiereSesion(props: Props) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido {...props} />
    </Suspense>
  );
}

function Contenido({ perfiles, permitirPendientes, children }: Props) {
  const { estado, usuario } = useSesion();
  const router = useRouter();
  const ruta = usePathname();

  const faltanDatos = !permitirPendientes && (usuario?.datosPendientes.length ?? 0) > 0;

  useEffect(() => {
    if (estado === "anonimo") router.replace(`/login?siguiente=${encodeURIComponent(ruta)}`);
    // CA-3.5: con datos obligatorios pendientes, primero se completan.
    else if (faltanDatos) router.replace(`${RUTA_COMPLETAR_DATOS}?siguiente=${encodeURIComponent(ruta)}`);
  }, [estado, router, ruta, faltanDatos]);

  if (estado !== "autenticado" || !usuario || faltanDatos) return <Cargando />;
  if (perfiles && !perfiles.includes(usuario.perfil)) {
    return (
      <p className="p-8 text-sm" role="alert">
        No tenés acceso a esta sección.
      </p>
    );
  }
  return children;
}
