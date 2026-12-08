import type { Metadata } from "next";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Clausulas } from "./clausulas";

export const metadata: Metadata = { title: "Cláusulas" };

export default function PaginaClausulas() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Clausulas />
    </RequiereSesion>
  );
}
