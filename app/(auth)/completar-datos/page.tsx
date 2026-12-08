import type { Metadata } from "next";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { FormularioCompletarDatos } from "./formulario-completar-datos";

export const metadata: Metadata = { title: "Completar datos" };

export default function PaginaCompletarDatos() {
  return (
    <RequiereSesion permitirPendientes>
      <FormularioCompletarDatos />
    </RequiereSesion>
  );
}
