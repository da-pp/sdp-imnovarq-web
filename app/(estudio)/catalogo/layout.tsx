import { Suspense } from "react";
import { NavegacionCatalogo } from "./_componentes/navegacion";

// Spec 003: el catálogo, las plantillas y las cláusulas son de la Arquitecta.
// El marco es estático; cada página exige la sesión, como en el resto del
// estudio, para que la navegación entre secciones no espere a la sesión.
export default function LayoutCatalogo({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-4xl">Catálogo</h1>
      <Suspense>
        <NavegacionCatalogo />
      </Suspense>
      {children}
    </div>
  );
}
