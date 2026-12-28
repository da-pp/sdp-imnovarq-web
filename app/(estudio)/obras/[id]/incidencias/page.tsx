import type { Metadata } from "next";
import { PERFILES_INCIDENCIAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { IncidenciasObra } from "./incidencias";

export const metadata: Metadata = { title: "Incidencias" };

export default function PaginaIncidenciasObra() {
  return (
    <RequiereSesion perfiles={PERFILES_INCIDENCIAS}>
      <IncidenciasObra />
    </RequiereSesion>
  );
}
