import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_ENCARGOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { EncargosObra } from "./encargos";

export const metadata: Metadata = { title: "Encargos a terceros" };

export default function PaginaEncargos() {
  return (
    <RequiereSesion perfiles={PERFILES_ENCARGOS}>
      <Suspense>
        <EncargosObra />
      </Suspense>
    </RequiereSesion>
  );
}
