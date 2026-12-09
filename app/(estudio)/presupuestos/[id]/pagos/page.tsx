import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { PagosDelPresupuesto } from "./pagos";

export const metadata: Metadata = { title: "Pagos del presupuesto" };

// Spec 004 (T028). La tarea pide /obras/[id]/pagos; las obras llegan con la
// spec 005 y el plan en curso es por presupuesto: vive acá hasta entonces (N-012).
export default function PaginaPagos() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Suspense>
        <PagosDelPresupuesto />
      </Suspense>
    </RequiereSesion>
  );
}
