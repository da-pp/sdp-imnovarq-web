import type { Metadata } from "next";
import { PERFILES_MIS_COBROS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisCobros } from "./mis-cobros";

export const metadata: Metadata = { title: "Mis cobros" };

export default function PaginaMisCobros() {
  return (
    <RequiereSesion perfiles={PERFILES_MIS_COBROS}>
      <MisCobros />
    </RequiereSesion>
  );
}
