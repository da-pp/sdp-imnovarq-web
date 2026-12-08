import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_AGENDA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { NuevoRelevamiento } from "./nuevo";

export const metadata: Metadata = { title: "Nuevo relevamiento" };

export default function PaginaNuevoRelevamiento() {
  return (
    <RequiereSesion perfiles={PERFILES_AGENDA}>
      <Suspense>
        <NuevoRelevamiento />
      </Suspense>
    </RequiereSesion>
  );
}
