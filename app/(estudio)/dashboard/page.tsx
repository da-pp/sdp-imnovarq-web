import type { Metadata } from "next";
import { PERFILES_DASHBOARD } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Tablero } from "./tablero";

export const metadata: Metadata = { title: "Tablero" };

export default function PaginaTablero() {
  return (
    <RequiereSesion perfiles={PERFILES_DASHBOARD}>
      <Tablero />
    </RequiereSesion>
  );
}
