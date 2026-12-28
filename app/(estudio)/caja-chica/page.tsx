import type { Metadata } from "next";
import { PERFILES_CAJA_CHICA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { ListaFondos } from "./lista";

export const metadata: Metadata = { title: "Caja chica" };

export default function PaginaCajaChica() {
  return (
    <RequiereSesion perfiles={PERFILES_CAJA_CHICA}>
      <ListaFondos />
    </RequiereSesion>
  );
}
