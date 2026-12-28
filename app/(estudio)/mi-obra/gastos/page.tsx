import type { Metadata } from "next";
import { PERFILES_PORTAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisGastos } from "./mis-gastos";

export const metadata: Metadata = { title: "Gastos de la obra" };

export default function PaginaMisGastos() {
  return (
    <RequiereSesion perfiles={PERFILES_PORTAL}>
      <MisGastos />
    </RequiereSesion>
  );
}
