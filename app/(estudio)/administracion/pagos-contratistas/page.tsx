import type { Metadata } from "next";
import { PERFILES_PAGOS_CONTRATISTAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { HistorialPagosContratistas } from "./historial";

export const metadata: Metadata = { title: "Pagos a contratistas" };

export default function PaginaPagosContratistas() {
  return (
    <RequiereSesion perfiles={PERFILES_PAGOS_CONTRATISTAS}>
      <HistorialPagosContratistas />
    </RequiereSesion>
  );
}
