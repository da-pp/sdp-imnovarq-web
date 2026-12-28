import type { Metadata } from "next";
import { PERFILES_PROVEEDORES } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Proveedores } from "./proveedores";

export const metadata: Metadata = { title: "Proveedores" };

export default function PaginaProveedores() {
  return (
    <RequiereSesion perfiles={PERFILES_PROVEEDORES}>
      <Proveedores />
    </RequiereSesion>
  );
}
