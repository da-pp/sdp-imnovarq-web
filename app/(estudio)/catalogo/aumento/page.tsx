import type { Metadata } from "next";
import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Aumento } from "./aumento";

export const metadata: Metadata = { title: "Aumento masivo" };

export default function PaginaAumento() {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <Aumento />
    </RequiereSesion>
  );
}
