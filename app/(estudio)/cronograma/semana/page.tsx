import type { Metadata } from "next";
import { PERFILES_SEMANA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Semana } from "./semana";

export const metadata: Metadata = { title: "Semana de obras" };

export default function PaginaSemana() {
  return (
    <RequiereSesion perfiles={PERFILES_SEMANA}>
      <Semana />
    </RequiereSesion>
  );
}
