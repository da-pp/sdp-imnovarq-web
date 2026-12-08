import { PERFILES_PRESUPUESTOS } from "@/lib/perfiles";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { NavegacionCatalogo } from "./_componentes/navegacion";

// Spec 003: el catálogo, las plantillas y las cláusulas son de la Arquitecta.
export default function LayoutCatalogo({ children }: { children: React.ReactNode }) {
  return (
    <RequiereSesion perfiles={PERFILES_PRESUPUESTOS}>
      <div className="flex flex-col gap-6">
        <h1 className="text-4xl">Catálogo</h1>
        <NavegacionCatalogo />
        {children}
      </div>
    </RequiereSesion>
  );
}
