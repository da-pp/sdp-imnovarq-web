import { Suspense } from "react";
import { Cabecera } from "@/components/cabecera";
import { NavegacionSistema } from "./navegacion";

// Sis edita; la Arquitecta ve cuentas, permisos y su auditoría. La sesión y el
// perfil se exigen en cada página: el layout siempre renderiza {children}.
export default function LayoutSistema({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense>
        <Cabecera />
        <NavegacionSistema />
      </Suspense>
      <main className="mx-auto w-full max-w-6xl px-6 py-8">{children}</main>
    </>
  );
}
