import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisPagos } from "./mis-pagos";

export const metadata: Metadata = { title: "Mis pagos" };

export default function PaginaMisPagos() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MisPagos />
    </RequiereSesion>
  );
}
