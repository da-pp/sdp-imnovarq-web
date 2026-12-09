import type { Metadata } from "next";
import { PERFILES_MI_AGENDA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiAgenda } from "./mi-agenda";

export const metadata: Metadata = { title: "Mi agenda" };

export default function PaginaMiAgenda() {
  return (
    <RequiereSesion perfiles={PERFILES_MI_AGENDA}>
      <MiAgenda />
    </RequiereSesion>
  );
}
