"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, Suspense, useEffect } from "react";
import type { Perfil } from "@/lib/api/tipos";
import { useSesion } from "./sesion";

type Props = { perfiles?: readonly Perfil[]; children: ReactNode };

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

function Contenido({ perfiles, children }: Props) {
  const { estado, usuario } = useSesion();
  const router = useRouter();
  const ruta = usePathname();

  useEffect(() => {
    if (estado === "anonimo") router.replace(`/login?siguiente=${encodeURIComponent(ruta)}`);
  }, [estado, router, ruta]);

  if (estado !== "autenticado" || !usuario) return <Cargando />;
  if (perfiles && !perfiles.includes(usuario.perfil)) {
    return (
      <p className="p-8 text-sm" role="alert">
        No tenés acceso a esta sección.
      </p>
    );
  }
  return children;
}
