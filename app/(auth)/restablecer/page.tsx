import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioClave } from "../_componentes/formulario-clave";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function PaginaRestablecer() {
  return (
    <Suspense>
      <FormularioClave modo="restablecer" />
    </Suspense>
  );
}
