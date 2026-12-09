import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiObra } from "./mi-obra";

export const metadata: Metadata = { title: "Mi obra" };

export default function PaginaMiObra() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MiObra />
    </RequiereSesion>
  );
}
