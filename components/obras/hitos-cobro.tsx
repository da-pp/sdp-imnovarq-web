"use client";

import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Seccion } from "@/components/ui/seccion";
import { pedir } from "@/lib/api/errores";
import type { HitoDeCobro } from "@/lib/api/tipos";
import { diaParaMostrar, NOMBRE_ESTADO_CUOTA } from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** CA-9.3: las cuotas por hito del cronograma, con su fecha prevista, para Administración. */
export function HitosDeCobro({ obraId }: { obraId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<HitoDeCobro[]>(api.GET("/obras/{id}/cronograma/hitos-cobro", { params: { path: { id: obraId } } })),
    [api, obraId],
  );
  const { datos, error } = useCarga(cargar);
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  return (
    <Seccion titulo="Cuotas por hito" descripcion="Se habilitan cuando la Arquitecta aprueba el hito.">
      {datos.length ? (
        <ul className="divide-y border-y text-sm">
          {datos.map((c) => (
            <li key={c.cuotaId} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                Cuota {c.numero}: {c.concepto}
                <span className="block text-xs text-tinta/60">
                  {c.hito ? `Hito «${c.hito.nombre}»` : "Sin hito vinculado"}
                  {c.fechaPrevista ? ` · previsto para el ${diaParaMostrar(c.fechaPrevista)}` : ""}
                </span>
              </span>
              <span className="tabular-nums">
                {montoParaMostrar(c.monto, c.moneda)} · {NOMBRE_ESTADO_CUOTA[c.estado as keyof typeof NOMBRE_ESTADO_CUOTA] ?? c.estado}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">La obra no tiene cuotas por hito del cronograma.</p>
      )}
    </Seccion>
  );
}
