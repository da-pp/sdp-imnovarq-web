import { Suspense } from "react";
import { Cabecera } from "@/components/cabecera";

// Spec 002: clientes, agenda y relevamientos. La sesión y el perfil se exigen
// en cada página: el layout siempre renderiza {children}.
export default function LayoutEstudio({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense>
        <Cabecera />
      </Suspense>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </>
  );
}
