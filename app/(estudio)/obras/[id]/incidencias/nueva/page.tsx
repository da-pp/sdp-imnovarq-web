import type { Metadata } from "next";
import { Suspense } from "react";
import { NuevaIncidencia } from "@/components/incidencias/nueva";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";

export const metadata: Metadata = { title: "Nueva incidencia" };

/** 015 CA-1.1 y H2: abren la Arquitecta y el contratista (Administración no). */
export default function PaginaNuevaIncidencia() {
  return (
    <RequiereSesion perfiles={["ARQUITECTA", "CONTRATISTA"]}>
      <Suspense>
        <NuevaIncidencia />
      </Suspense>
    </RequiereSesion>
  );
}
