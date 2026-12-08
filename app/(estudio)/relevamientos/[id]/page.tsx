import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_AGENDA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { DetalleRelevamiento } from "./relevamiento";
import { ProveedorSubidas } from "./subidas";

export const metadata: Metadata = { title: "Relevamiento" };

export default function PaginaRelevamiento() {
  return (
    <RequiereSesion perfiles={PERFILES_AGENDA}>
      <ProveedorSubidas>
        <Suspense>
          <DetalleRelevamiento />
        </Suspense>
      </ProveedorSubidas>
    </RequiereSesion>
  );
}
