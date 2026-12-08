import type { Metadata } from "next";
import { Suspense } from "react";
import { PERFILES_SISTEMA } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { Auditoria } from "./auditoria";

export const metadata: Metadata = { title: "Auditoría" };

export default function PaginaAuditoria() {
  return (
    <RequiereSesion perfiles={PERFILES_SISTEMA}>
      <Suspense>
        <Auditoria />
      </Suspense>
    </RequiereSesion>
  );
}
