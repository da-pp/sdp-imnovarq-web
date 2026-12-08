import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { ListaPresupuestos } from "./lista";

export const metadata: Metadata = { title: "Presupuestos" };

export default function PaginaPresupuestos() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Suspense>
        <ListaPresupuestos />
      </Suspense>
    </RequiereSesion>
  );
}
