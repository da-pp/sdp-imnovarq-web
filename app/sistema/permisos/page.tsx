import type { Metadata } from "next";
import { PERFILES_SISTEMA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Permisos } from "./permisos";

export const metadata: Metadata = { title: "Permisos" };

export default function PaginaPermisos() {
  return (
    <RequiereSesion perfiles={PERFILES_SISTEMA}>
      <Permisos />
    </RequiereSesion>
  );
}
