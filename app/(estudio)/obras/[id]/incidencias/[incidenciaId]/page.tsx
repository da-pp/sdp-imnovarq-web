import type { Metadata } from "next";
import { Suspense } from "react";
import { DetalleIncidencia } from "@/components/incidencias/detalle";
import { PERFILES_INCIDENCIAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";

export const metadata: Metadata = { title: "Incidencia" };

export default function PaginaIncidencia() {
  return (
    <RequiereSesion perfiles={PERFILES_INCIDENCIAS}>
      <Suspense>
        <DetalleIncidencia />
      </Suspense>
    </RequiereSesion>
  );
}
