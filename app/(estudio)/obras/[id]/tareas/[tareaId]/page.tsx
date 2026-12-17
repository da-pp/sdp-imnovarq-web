import type { Metadata } from "next";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { RevisionTarea } from "./revision";

export const metadata: Metadata = { title: "Revisar tarea" };

export default function Pagina() {
  return (
    <RequiereSesion perfiles={["ARQUITECTA"]}>
      <RevisionTarea />
    </RequiereSesion>
  );
}
