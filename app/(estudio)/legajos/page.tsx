import type { Metadata } from "next";
import { PERFILES_LEGAJOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { ListaLegajos } from "./lista";

export const metadata: Metadata = { title: "Legajos" };

export default function PaginaLegajos() {
  return (
    <RequiereSesion perfiles={PERFILES_LEGAJOS}>
      <ListaLegajos />
    </RequiereSesion>
  );
}
