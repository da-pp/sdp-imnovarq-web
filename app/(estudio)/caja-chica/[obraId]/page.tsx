import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_CAJA_CHICA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Rendicion } from "./rendicion";

export const metadata: Metadata = { title: "Caja chica de la obra" };

export default function PaginaRendicionCajaChica() {
  return (
    <RequiereSesion perfiles={PERFILES_CAJA_CHICA}>
      <Suspense>
        <Rendicion />
      </Suspense>
    </RequiereSesion>
  );
}
