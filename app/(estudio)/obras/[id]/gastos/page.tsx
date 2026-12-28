import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_GASTOS_CLIENTE } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { GastosObra } from "./gastos";

export const metadata: Metadata = { title: "Gastos del cliente" };

export default function PaginaGastosCliente() {
  return (
    <RequiereSesion perfiles={PERFILES_GASTOS_CLIENTE}>
      <Suspense>
        <GastosObra />
      </Suspense>
    </RequiereSesion>
  );
}
