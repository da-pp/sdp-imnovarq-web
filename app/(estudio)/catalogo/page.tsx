import type { Metadata } from "next";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Catalogo } from "./catalogo";

export const metadata: Metadata = { title: "Catálogo" };

export default function PaginaCatalogo() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Catalogo />
    </RequiereSesion>
  );
}
