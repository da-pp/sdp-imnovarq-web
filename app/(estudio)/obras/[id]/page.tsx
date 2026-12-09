import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_OBRAS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Carpeta } from "./carpeta";

export const metadata: Metadata = { title: "Carpeta de obra" };

export default function PaginaCarpeta() {
  return (
    <RequiereSesion perfiles={PERFILES_OBRAS}>
      <Suspense>
        <Carpeta />
      </Suspense>
    </RequiereSesion>
  );
}
