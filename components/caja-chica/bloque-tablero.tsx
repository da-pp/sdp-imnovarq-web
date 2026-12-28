"use client";

// Spec 011 CA-2.2 y CA-2.3: gastos de caja chica que esperan la aprobación de
// la Arquitecta, por obra, con la marca si alguno superó el saldo. Cada fila
// lleva a la rendición de la obra.
import Link from "next/link";
import { useCallback } from "react";
import { pedir } from "@/lib/api/errores";
import type { PendientesCajaChica } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function BloqueCajaChica() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<PendientesCajaChica[]>(api.GET("/caja-chica/pendientes")), [api]);
  const { datos } = useCarga(cargar);
  if (!datos) return null;
  return (
    <section aria-label="Caja chica" className="flex flex-col gap-3">
      <h2 className="text-2xl">Caja chica</h2>
      {datos.length ? (
        <ul className="divide-y border-y">
          {datos.map((p) => {
            const n = p.gastos.length;
            const supera = p.gastos.some((g) => g.superaSaldo);
            return (
              <li key={p.fondoId} className="flex justify-between gap-4 py-2">
                <Link href={`/caja-chica/${p.obra.id}`} className="underline underline-offset-4">
                  {p.obra.nombre}
                </Link>
                <span className="text-right text-sm text-tinta/60">
                  {n} {n === 1 ? "gasto por aprobar" : "gastos por aprobar"}
                  {supera ? <span className="block text-tinta">Alguno superó el saldo</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">No hay gastos de caja chica esperando.</p>
      )}
    </section>
  );
}
