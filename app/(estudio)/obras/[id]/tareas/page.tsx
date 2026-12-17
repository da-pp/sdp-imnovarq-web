import type { Metadata } from "next";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { TareasDeObra } from "./tareas";

export const metadata: Metadata = { title: "Tareas de la obra" };

export default function Pagina() {
  return (
    <RequiereSesion perfiles={["ARQUITECTA"]}>
      <TareasDeObra />
    </RequiereSesion>
  );
}
