import type { Metadata } from "next";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Plantillas } from "./plantillas";

export const metadata: Metadata = { title: "Plantillas" };

export default function PaginaPlantillas() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Plantillas />
    </RequiereSesion>
  );
}
