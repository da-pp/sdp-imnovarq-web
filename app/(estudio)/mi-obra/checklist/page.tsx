import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisDatos } from "./mis-datos";

export const metadata: Metadata = { title: "Datos para tu obra" };

export default function PaginaMisDatos() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MisDatos />
    </RequiereSesion>
  );
}
