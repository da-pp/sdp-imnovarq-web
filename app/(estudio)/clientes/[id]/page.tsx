import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_CLIENTES } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { FichaDeCliente } from "./ficha";

export const metadata: Metadata = { title: "Ficha del cliente" };

export default function PaginaFicha() {
  return (
    <RequiereSesion perfiles={PERFILES_CLIENTES}>
      <Suspense>
        <FichaDeCliente />
      </Suspense>
    </RequiereSesion>
  );
}
