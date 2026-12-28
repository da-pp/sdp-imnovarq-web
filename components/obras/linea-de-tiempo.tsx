"use client";

import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { ErrorApi, pedir } from "@/lib/api/errores";
import type { LineaDeTiempo } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

/**
 * RF-8 (CA-8.3) y CA-7.3: la obra por etapas, con avance, hitos, fecha
 * estimada y el motivo de cada cambio. Sin tareas ni costos. El diseñador
 * la recibe sin hitos. Spec 014: las entregas de encargos como hitos.
 */
export function LineaDeTiempoObra({ obraId }: { obraId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<LineaDeTiempo | null> => {
    try {
      return await pedir<LineaDeTiempo>(
        api.GET("/obras/{id}/cronograma/linea-de-tiempo", { params: { path: { id: obraId } } }),
      );
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 404) return null;
      throw e;
    }
  }, [api, obraId]);
  const { datos, error, cargando } = useCarga(cargar);

  if (cargando) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p className="text-sm text-tinta/60">El cronograma de la obra todavía se está armando.</p>;

  return (
    <div className="flex flex-col gap-6">
      <p className="text-lg">
        {datos.fin ? `Fecha estimada de fin: ${diaParaMostrar(datos.fin)}` : "La fecha de fin todavía no está definida."}
      </p>
      <ol aria-label="Etapas de la obra" className="flex flex-col border-l border-tinta/30">
        {datos.etapas.map((e) => (
          <li key={e.id} className="relative flex flex-col gap-1 pb-6 pl-6">
            <span aria-hidden className="absolute top-1.5 -left-1.5 size-3 rotate-45 bg-salvia" />
            <h3 className="font-medium">{e.nombre}</h3>
            <p className="text-sm text-tinta/70">
              {e.inicio ? `Del ${diaParaMostrar(e.inicio)} al ${diaParaMostrar(e.fin)}` : "Fechas a definir"}
              {e.avance !== null ? ` · ${Number(e.avance).toLocaleString("es-AR")} % hecho` : ""}
            </p>
            {e.avance !== null ? (
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Number(e.avance)}
                aria-label={`Avance de ${e.nombre}`}
                className="h-1.5 w-full max-w-xs bg-tinta/10"
              >
                <div className="h-full bg-salvia" style={{ width: `${Number(e.avance)}%` }} />
              </div>
            ) : null}
            {e.hitos?.length ? (
              <ul className="mt-1 flex flex-col gap-1 text-sm">
                {e.hitos.map((h) => (
                  <li key={h.id}>
                    <span aria-hidden>◆ </span>
                    {h.nombre}
                    <span className="text-tinta/60">
                      {h.aprobado ? " · cumplido" : h.fecha ? ` · previsto para el ${diaParaMostrar(h.fecha)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
      {datos.entregasEncargo?.length ? (
        <section aria-label="Entregas de encargos" className="flex flex-col gap-2" data-testid="entregas-encargo-linea">
          <h3 className="etiqueta text-tinta/60">Entregas de encargos</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {datos.entregasEncargo.map((e) => (
              <li key={`${e.titulo}-${e.fecha}`}>
                <span aria-hidden>◆ </span>
                Entrega de {e.titulo}
                <span className="text-tinta/60">{e.entregado ? " · entregado" : ` · prevista para el ${diaParaMostrar(e.fecha)}`}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {datos.cambios.length ? (
        <section className="flex flex-col gap-2">
          <h3 className="etiqueta text-tinta/60">Cambios en la fecha</h3>
          <ul className="divide-y border-y text-sm">
            {[...datos.cambios].reverse().map((c) => (
              <li key={c.fecha} className="flex flex-col py-2">
                <span>
                  {c.finEstimado ? `Nueva fecha estimada: ${diaParaMostrar(c.finEstimado)}` : "Cambio de planificación"}
                </span>
                <span className="text-tinta/60">
                  {c.motivo} · {fechaHora(c.fecha)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
