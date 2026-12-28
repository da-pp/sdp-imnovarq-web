import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_TERMINACIONES } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { TerminacionesObra } from "./terminaciones";

export const metadata: Metadata = { title: "Terminaciones" };

export default function PaginaTerminaciones() {
  return (
    <RequiereSesion perfiles={PERFILES_TERMINACIONES}>
      <Suspense>
        <TerminacionesObra />
      </Suspense>
    </RequiereSesion>
  );
}
