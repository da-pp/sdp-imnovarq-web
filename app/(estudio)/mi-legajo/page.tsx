import type { Metadata } from "next";
import { PERFILES_MI_LEGAJO } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiLegajo } from "./mi-legajo";

export const metadata: Metadata = { title: "Mi legajo" };

export default function PaginaMiLegajo() {
  return (
    <RequiereSesion perfiles={PERFILES_MI_LEGAJO}>
      <MiLegajo />
    </RequiereSesion>
  );
}
