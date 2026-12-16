import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiDiseno } from "./mi-diseno";

export const metadata: Metadata = { title: "Diseño de mi obra" };

export default function PaginaMiDiseno() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MiDiseno />
    </RequiereSesion>
  );
}
