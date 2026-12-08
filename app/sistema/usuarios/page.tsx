import type { Metadata } from "next";
import { PERFILES_SISTEMA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Usuarios } from "./usuarios";

export const metadata: Metadata = { title: "Usuarios" };

export default function PaginaUsuarios() {
  return (
    <RequiereSesion perfiles={PERFILES_SISTEMA}>
      <Usuarios />
    </RequiereSesion>
  );
}
