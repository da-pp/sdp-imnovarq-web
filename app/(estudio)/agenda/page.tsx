import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_AGENDA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { VistaAgenda } from "./agenda";

export const metadata: Metadata = { title: "Agenda" };

export default function PaginaAgenda() {
  return (
    <RequiereSesion perfiles={PERFILES_AGENDA}>
      <Suspense>
        <VistaAgenda />
      </Suspense>
    </RequiereSesion>
  );
}
