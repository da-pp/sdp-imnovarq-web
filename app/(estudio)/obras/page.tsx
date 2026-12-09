import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_OBRAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Estante } from "./estante";

export const metadata: Metadata = { title: "Obras" };

export default function PaginaObras() {
  return (
    <RequiereSesion perfiles={PERFILES_OBRAS}>
      <Suspense>
        <Estante />
      </Suspense>
    </RequiereSesion>
  );
}
