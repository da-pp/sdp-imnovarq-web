"use client";

import Link from "next/link";
import { useCallback } from "react";
import { BloqueCajaChica } from "@/components/caja-chica/bloque-tablero";
import { BloqueMateriales } from "@/components/materiales/bloque-tablero";
import { Aviso } from "@/components/ui/aviso";
import { pedir } from "@/lib/api/errores";
import type { DashboardObras, EstadoObra } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** Los estados que se siguen día a día, en el orden del ciclo de la obra. */
const ACTIVOS: EstadoObra[] = ["PENDIENTE_DE_INICIO", "EN_CURSO", "SUSPENDIDA", "FINALIZADA", "EN_GARANTIA"];

/** CA-8.4: el tablero global de la Arquitecta. */
export function Tablero() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<DashboardObras>(api.GET("/dashboard", {})), [api]);
  const { datos, error, cargando } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="flex flex-col gap-10">
      <header>
        <p className="etiqueta text-salvia">Estudio</p>
        <h1 className="font-serif text-4xl">Tablero</h1>
      </header>

      <section aria-label="Obras por estado" className="flex flex-col gap-3">
        <h2 className="text-2xl">Obras por estado</h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {ACTIVOS.map((e) => (
            <li key={e}>
              <Link href={`/obras?estado=${e}`} className="flex flex-col border p-4 hover:bg-marfil">
                <span className="font-serif text-4xl tabular-nums">{datos.porEstado[e] ?? 0}</span>
                <span className="text-sm text-tinta/70">{NOMBRE_ESTADO_OBRA[e]}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-sm text-tinta/55">
          Cerradas: {datos.porEstado.CERRADA ?? 0} · Canceladas: {datos.porEstado.CANCELADA ?? 0}
        </p>
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-label="Atrasos" className="flex flex-col gap-3">
          <h2 className="text-2xl">Atrasos</h2>
          {datos.atrasadas.length ? (
            <ul className="divide-y border-y">
              {datos.atrasadas.map((o) => (
                <li key={o.id} className="flex justify-between gap-4 py-2">
                  <Link href={`/obras/${o.id}`} className="underline underline-offset-4">
                    {o.nombre}
                  </Link>
                  <span className="text-sm text-tinta/60">Fin estimado: {diaParaMostrar(o.fechaFinEstimada)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-tinta/60">Ninguna obra en curso pasó su fecha estimada de fin.</p>
          )}
        </section>

        <section aria-label="Cobros vencidos" className="flex flex-col gap-3">
          <h2 className="text-2xl">Cobros vencidos</h2>
          {datos.cobrosVencidos.length ? (
            <ul className="divide-y border-y">
              {datos.cobrosVencidos.map((c) => (
                <li key={c.moneda} className="flex justify-between gap-4 py-2">
                  <span>
                    {c.cantidad} {c.cantidad === 1 ? "cuota" : "cuotas"} en {c.moneda === "USD" ? "dólares" : "pesos"}
                  </span>
                  <span className="tabular-nums">{montoParaMostrar(c.monto, c.moneda)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-tinta/60">No hay cuotas vencidas.</p>
          )}
        </section>

        <section aria-label="Avance e incidencias" className="flex flex-col gap-3">
          <h2 className="text-2xl">Avance e incidencias</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt>Avance promedio</dt>
            <dd className="text-right">{datos.avancePromedioPct === null ? "Sin datos todavía" : `${datos.avancePromedioPct}%`}</dd>
            <dt>Incidencias abiertas</dt>
            <dd className="text-right">
              {/* 015 H14: el contador lleva a la bandeja de pendientes. */}
              <Link href="/incidencias" className="underline underline-offset-4" data-testid="incidencias-abiertas">
                {datos.incidenciasAbiertas}
              </Link>
            </dd>
          </dl>
        </section>

        <BloqueMateriales />

        <BloqueCajaChica />
      </div>
    </div>
  );
}
