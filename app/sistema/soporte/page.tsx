import type { Metadata } from "next";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Soporte } from "./soporte";

export const metadata: Metadata = { title: "Soporte" };

export default function PaginaSoporte() {
  return (
    <RequiereSesion perfiles={["SISTEMA"]}>
      <Soporte />
    </RequiereSesion>
  );
}
