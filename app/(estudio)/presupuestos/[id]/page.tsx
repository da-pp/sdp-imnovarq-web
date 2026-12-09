import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { EditorPresupuesto } from "./editor";

export const metadata: Metadata = { title: "Presupuesto" };

export default function PaginaPresupuesto() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Suspense>
        <EditorPresupuesto />
      </Suspense>
    </RequiereSesion>
  );
}
