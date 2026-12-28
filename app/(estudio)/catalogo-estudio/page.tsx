import type { Metadata } from "next";
import { PERFILES_CATALOGO_ESTUDIO } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { CatalogoEstudio } from "./catalogo";

export const metadata: Metadata = { title: "Catálogo del estudio" };

export default function PaginaCatalogoEstudio() {
  return (
    <RequiereSesion perfiles={PERFILES_CATALOGO_ESTUDIO}>
      <CatalogoEstudio />
    </RequiereSesion>
  );
}
