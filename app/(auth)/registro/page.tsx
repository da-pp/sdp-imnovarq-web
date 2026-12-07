import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioRegistro } from "./formulario-registro";

export const metadata: Metadata = { title: "Crear tu cuenta" };

export default function PaginaRegistro() {
  return (
    <Suspense>
      <FormularioRegistro />
    </Suspense>
  );
}
