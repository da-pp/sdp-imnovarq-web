import type { ReactNode } from "react";

export function Encabezado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-2">
      <h1 className="text-4xl">{titulo}</h1>
      {children ? <p className="text-sm text-tinta/60">{children}</p> : null}
    </header>
  );
}
