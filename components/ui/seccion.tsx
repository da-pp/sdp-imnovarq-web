import type { ReactNode } from "react";

export function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border-t py-8">
      <div>
        <h2 className="text-2xl">{titulo}</h2>
        {descripcion ? <p className="mt-1 text-sm text-tinta/55">{descripcion}</p> : null}
      </div>
      {children}
    </section>
  );
}
