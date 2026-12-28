import type { Metadata } from "next";
import { PERFILES_MI_CREDENCIAL } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiCredencial } from "./mi-credencial";

export const metadata: Metadata = { title: "Mi credencial" };

export default function PaginaMiCredencial() {
  return (
    <RequiereSesion perfiles={PERFILES_MI_CREDENCIAL}>
      <MiCredencial />
    </RequiereSesion>
  );
}
