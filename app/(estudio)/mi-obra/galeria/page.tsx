import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiGaleria } from "./mi-galeria";

export const metadata: Metadata = { title: "Fotos de mi obra" };

export default function PaginaMiGaleria() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MiGaleria />
    </RequiereSesion>
  );
}
