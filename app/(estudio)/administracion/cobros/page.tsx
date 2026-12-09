import type { Metadata } from "next";
import { PERFILES_COBROS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { PanelCobros } from "./panel";

export const metadata: Metadata = { title: "Cobros" };

export default function PaginaCobros() {
  return (
    <RequiereSesion perfiles={PERFILES_COBROS}>
      <PanelCobros />
    </RequiereSesion>
  );
}
