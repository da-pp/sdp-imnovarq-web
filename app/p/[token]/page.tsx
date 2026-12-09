import type { Metadata } from "next";
import { Suspense } from "react";
import { VistaPublica } from "./vista";

export const metadata: Metadata = { title: "Presupuesto" };

export default function PaginaPresupuestoPublico() {
  return (
    <Suspense>
      <VistaPublica />
    </Suspense>
  );
}
