import type { Metadata } from "next";
import { PERFILES_INCIDENCIAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Bandeja } from "./bandeja";

export const metadata: Metadata = { title: "Incidencias" };

export default function PaginaBandejaIncidencias() {
  return (
    <RequiereSesion perfiles={PERFILES_INCIDENCIAS}>
      <Bandeja />
    </RequiereSesion>
  );
}
