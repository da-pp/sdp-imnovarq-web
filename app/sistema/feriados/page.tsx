import type { Metadata } from "next";
import { PERFILES_SISTEMA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Feriados } from "./feriados";

export const metadata: Metadata = { title: "Feriados" };

export default function PaginaFeriados() {
  return (
    <RequiereSesion perfiles={PERFILES_SISTEMA}>
      <Feriados />
    </RequiereSesion>
  );
}
