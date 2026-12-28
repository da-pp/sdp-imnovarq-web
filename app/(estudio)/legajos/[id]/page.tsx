import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_LEGAJOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { FichaLegajo } from "./ficha";

export const metadata: Metadata = { title: "Legajo" };

export default function PaginaLegajo() {
  return (
    <RequiereSesion perfiles={PERFILES_LEGAJOS}>
      <Suspense>
        <FichaLegajo />
      </Suspense>
    </RequiereSesion>
  );
}
