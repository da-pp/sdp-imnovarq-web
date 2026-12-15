import type { Metadata } from "next";
import { PERFILES_MIS_TAREAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { MiTarea } from "./mi-tarea";

export const metadata: Metadata = { title: "Tarea" };

export default function PaginaMiTarea() {
  return (
    <RequiereSesion perfiles={PERFILES_MIS_TAREAS}>
      <MiTarea />
    </RequiereSesion>
  );
}
