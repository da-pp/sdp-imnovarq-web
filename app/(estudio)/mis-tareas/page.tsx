import type { Metadata } from "next";
import { PERFILES_MIS_TAREAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MisTareas } from "./mis-tareas";

export const metadata: Metadata = { title: "Mis tareas" };

export default function PaginaMisTareas() {
  return (
    <RequiereSesion perfiles={PERFILES_MIS_TAREAS}>
      <MisTareas />
    </RequiereSesion>
  );
}
