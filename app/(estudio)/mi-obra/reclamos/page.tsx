import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisReclamos } from "./mis-reclamos";

export const metadata: Metadata = { title: "Reclamos" };

export default function PaginaMisReclamos() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MisReclamos />
    </RequiereSesion>
  );
}
