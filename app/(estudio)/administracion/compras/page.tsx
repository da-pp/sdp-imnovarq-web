import type { Metadata } from "next";
import { PERFILES_COMPRAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { ComprasAdministracion } from "./compras";

export const metadata: Metadata = { title: "Compras de materiales" };

export default function PaginaCompras() {
  return (
    <RequiereSesion perfiles={PERFILES_COMPRAS}>
      <ComprasAdministracion />
    </RequiereSesion>
  );
}
