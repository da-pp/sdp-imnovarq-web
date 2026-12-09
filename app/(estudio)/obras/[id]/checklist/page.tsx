import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_OBRAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { EditorChecklist } from "./editor";

export const metadata: Metadata = { title: "Checklist del cliente" };

export default function PaginaChecklist() {
  return (
    <RequiereSesion perfiles={PERFILES_OBRAS}>
      <Suspense>
        <EditorChecklist />
      </Suspense>
    </RequiereSesion>
  );
}
