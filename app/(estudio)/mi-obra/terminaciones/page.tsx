import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisTerminaciones } from "./mis-terminaciones";

export const metadata: Metadata = { title: "Terminaciones" };

export default function PaginaMisTerminaciones() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MisTerminaciones />
    </RequiereSesion>
  );
}
