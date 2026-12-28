import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisEncargos } from "./mis-encargos";

export const metadata: Metadata = { title: "Encargos" };

export default function PaginaMisEncargos() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MisEncargos />
    </RequiereSesion>
  );
}
