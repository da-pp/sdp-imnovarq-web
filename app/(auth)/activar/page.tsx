import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioClave } from "../_componentes/formulario-clave";

export const metadata: Metadata = { title: "Activar cuenta" };

export default function PaginaActivar() {
  return (
    <Suspense>
      <FormularioClave modo="activar" />
    </Suspense>
  );
}
