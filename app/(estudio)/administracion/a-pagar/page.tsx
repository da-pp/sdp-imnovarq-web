import type { Metadata } from "next";
import { PERFILES_A_PAGAR } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { APagar } from "./a-pagar";

export const metadata: Metadata = { title: "A pagar" };

export default function PaginaAPagar() {
  return (
    <RequiereSesion perfiles={PERFILES_A_PAGAR}>
      <APagar />
    </RequiereSesion>
  );
}
