import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_OBRAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Ficha } from "./ficha";

export const metadata: Metadata = { title: "Ficha técnica" };

export default function PaginaFicha() {
  return (
    <RequiereSesion perfiles={PERFILES_OBRAS}>
      <Suspense>
        <Ficha />
      </Suspense>
    </RequiereSesion>
  );
}
