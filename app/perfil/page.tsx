import type { Metadata } from "next";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiPerfil } from "./_componentes/mi-perfil";

export const metadata: Metadata = { title: "Mi perfil" };

export default function PaginaPerfil() {
  return (
    <RequiereSesion>
      <MiPerfil />
    </RequiereSesion>
  );
}
