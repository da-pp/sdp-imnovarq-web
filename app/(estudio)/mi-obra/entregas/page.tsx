import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisEntregas } from "./mis-entregas";

export const metadata: Metadata = { title: "Entregas" };

export default function PaginaMisEntregas() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MisEntregas />
    </RequiereSesion>
  );
}
