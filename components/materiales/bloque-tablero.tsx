"use client";

// Spec 009 CA-2.1 (Constitución X): lo que espera a la Arquitecta en
// materiales, por obra. Cada fila lleva a la pestaña Materiales de la obra.
import Link from "next/link";
import { useCallback } from "react";
import { pedir } from "@/lib/api/errores";
import type { PendientesMateriales } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function BloqueMateriales() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<PendientesMateriales[]>(api.GET("/materiales/pendientes")), [api]);
  const { datos } = useCarga(cargar);
  if (!datos) return null;
  return (
    <section aria-label="Materiales" className="flex flex-col gap-3">
      <h2 className="text-2xl">Materiales</h2>
      {datos.length ? (
        <ul className="divide-y border-y">
          {datos.map((o) => {
            const partes = [
              o.pedidos.length ? plural(o.pedidos.length, "pedido por revisar", "pedidos por revisar") : null,
              o.listaCompras.length ? plural(o.listaCompras.length, "para comprar", "para comprar") : null,
              o.reposiciones.length ? plural(o.reposiciones.length, "reposición sin fecha", "reposiciones sin fecha") : null,
              o.conFaltantes.length ? plural(o.conFaltantes.length, "entrega con faltantes", "entregas con faltantes") : null,
            ].filter(Boolean);
            return (
              <li key={o.obraId} className="flex justify-between gap-4 py-2">
                <Link href={`/obras/${o.obraId}?pestana=MATERIALES`} className="underline underline-offset-4">
                  {o.obra}
                </Link>
                <span className="text-right text-sm text-tinta/60">{partes.join(" · ")}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">No hay pedidos ni entregas esperando.</p>
      )}
    </section>
  );
}
