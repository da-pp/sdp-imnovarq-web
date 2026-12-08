import { Suspense } from "react";
import { Cabecera } from "@/components/cabecera";

// La sesión se exige en cada página: el layout siempre renderiza {children}
// para que Next valide la navegación instantánea.
export default function LayoutPerfil({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense>
        <Cabecera />
      </Suspense>
      <main className="mx-auto w-full max-w-2xl px-6 py-10">{children}</main>
    </>
  );
}
