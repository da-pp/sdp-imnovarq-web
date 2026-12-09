"use client";

import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { pedir } from "@/lib/api/errores";
import type { CambioEstadoObra } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

/**
 * CA-6.1 y Constitución IV: los cambios de estado de la obra con su motivo.
 * El backend ya recorta lo que ve el cliente (motivo solo si es visible).
 */
export function HistorialEstados({ obraId, titulo = "Historial de estados" }: { obraId: string; titulo?: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<CambioEstadoObra[]>(api.GET("/obras/{id}/cambios-estado", { params: { path: { id: obraId } } })),
    [api, obraId],
  );
  const { datos, error } = useCarga(cargar);

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos?.length) return null;
  return (
    <section aria-label={titulo} className="flex flex-col gap-2">
      <h2 className="text-xl">{titulo}</h2>
      <ol className="divide-y border-y text-sm">
        {datos.map((c) => (
          <li key={c.id} className="grid gap-1 py-2 sm:grid-cols-[10rem_10rem_1fr]">
            <span className="text-tinta/55">{fechaHora(c.fecha)}</span>
            <span>{NOMBRE_ESTADO_OBRA[c.a]}</span>
            <span className="text-tinta/80">
              {c.motivo ?? ""}
              {c.visibleCliente === false && c.motivo ? <span className="ml-2 etiqueta text-tinta/45">(no lo ve el cliente)</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
