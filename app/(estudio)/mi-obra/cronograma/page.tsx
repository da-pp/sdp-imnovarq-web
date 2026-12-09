import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiCronograma } from "./mi-cronograma";

export const metadata: Metadata = { title: "Cronograma de mi obra" };

export default function PaginaMiCronograma() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MiCronograma />
    </RequiereSesion>
  );
}
