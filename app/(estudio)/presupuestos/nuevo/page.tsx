import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { NuevoPresupuesto } from "./nuevo";

export const metadata: Metadata = { title: "Nuevo presupuesto" };

export default function PaginaNuevoPresupuesto() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Suspense>
        <NuevoPresupuesto />
      </Suspense>
    </RequiereSesion>
  );
}
