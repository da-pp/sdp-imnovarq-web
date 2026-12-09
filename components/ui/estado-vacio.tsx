import type { ReactNode } from "react";

/** T028: estado vacío con pista de primer uso. `compacto` para secciones dentro de una ficha. */
export function EstadoVacio({
  titulo,
  pista,
  compacto = false,
  children,
}: {
  titulo: string;
  pista: string;
  compacto?: boolean;
  children?: ReactNode;
}) {
  return (
    // Sin role="status": es contenido fijo, no un aviso que cambia (ese rol es de <Aviso>).
    <div
      className={`flex flex-col gap-2 border border-dashed border-tinta/20 ${compacto ? "items-start p-4" : "items-center p-8 text-center"}`}
    >
      <p className={compacto ? "text-base" : "font-serif text-2xl"}>{titulo}</p>
      <p className="max-w-prose text-sm text-tinta/60">{pista}</p>
      {children ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}
