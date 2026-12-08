"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EstadoPresupuesto, ResumenPresupuesto } from "@/lib/api/tipos";
import { montoParaMostrar, NOMBRE_ESTADO_PRESUPUESTO, NOMBRE_TIPO_PRESUPUESTO, vigenciaEnTexto } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const ESTADOS = [
  { valor: "", texto: "Todos" },
  ...(Object.keys(NOMBRE_ESTADO_PRESUPUESTO) as EstadoPresupuesto[]).map((valor) => ({ valor, texto: NOMBRE_ESTADO_PRESUPUESTO[valor] })),
];

/** RF-13: los presupuestos con su estado y los días de vigencia que les quedan. */
export function ListaPresupuestos() {
  const { api } = useSesion();
  const [estado, setEstado] = useState("");
  const cargar = useCallback(
    () =>
      pedir<ResumenPresupuesto[]>(
        api.GET("/presupuestos", { params: { query: { estado: (estado || undefined) as EstadoPresupuesto | undefined } } }),
      ),
    [api, estado],
  );
  const { datos, error } = useCarga(cargar);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl">Presupuestos</h1>
        <Link
          href="/presupuestos/nuevo"
          className="etiqueta inline-flex min-h-11 items-center bg-tinta px-6 py-3 text-marfil hover:bg-salvia"
        >
          Nuevo presupuesto
        </Link>
      </header>
      <Selector etiqueta="Estado" className="max-w-64" opciones={ESTADOS} value={estado} onChange={(e) => setEstado(e.target.value)} />
      <Aviso>{error}</Aviso>
      {datos === null ? (
        <p role="status" className="text-sm text-tinta/50">
          Cargando…
        </p>
      ) : datos.length === 0 ? (
        <EstadoVacio
          titulo={estado ? "Ningún presupuesto en ese estado" : "Todavía no hay presupuestos"}
          pista={estado ? "Probá con otro estado." : "Creá uno en blanco, desde una plantilla o desde un relevamiento."}
        />
      ) : (
        <ul aria-label="Presupuestos" className="divide-y border-y">
          {datos.map((p) => (
            <li key={p.id}>
              <Link
                href={`/presupuestos/${p.id}`}
                className="grid grid-cols-1 gap-1 py-4 hover:bg-tinta/[0.03] sm:grid-cols-[10rem_1fr_10rem_9rem_9rem] sm:items-center sm:gap-4 sm:px-2"
              >
                <span className="etiqueta text-tinta/60">{p.codigo}</span>
                <span>
                  {p.objeto} <span className="text-sm text-tinta/50">· {NOMBRE_TIPO_PRESUPUESTO[p.tipo]}</span>
                </span>
                <span className="etiqueta text-tinta/70">{NOMBRE_ESTADO_PRESUPUESTO[p.estado]}</span>
                <span className="text-sm text-tinta/60">
                  {(p.estado === "ENVIADO" || p.estado === "VISTO") && p.diasRestantes != null ? vigenciaEnTexto(p.diasRestantes) : ""}
                </span>
                <span className="text-right tabular-nums">{montoParaMostrar(p.total, p.moneda)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
