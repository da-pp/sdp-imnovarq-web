"use client";

import Link from "next/link";
import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { TareaMia } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { claseEstado, NOMBRE_ESTADO_TAREA, prioridad } from "@/lib/tareas";
import { useCarga } from "@/lib/use-carga";

/** RF-3: las tareas enviadas al contratista; arriba las que esperan su respuesta. Mobile-first. */
export function MisTareas() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<TareaMia[]>(api.GET("/mis-tareas", {})), [api]);
  const { datos, error, cargando } = useCarga(cargar);
  const tareas = (datos ?? []).slice().sort((a, b) => prioridad(a.estado) - prioridad(b.estado) || (a.inicio ?? "").localeCompare(b.inicio ?? ""));

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">Contratista</p>
        <h1 className="font-serif text-4xl">Mis tareas</h1>
      </header>
      {error ? <Aviso>{error}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos && !tareas.length ? (
        <EstadoVacio titulo="No tenés tareas" pista="Cuando la Arquitecta te envíe una, aparece acá y te llega un email." />
      ) : null}
      <ul className="flex flex-col gap-3">
        {tareas.map((t) => (
          <li key={t.id}>
            <Link href={`/mis-tareas/${t.id}`} className="flex min-h-11 flex-col gap-1 border p-4 hover:border-tinta">
              <span className={`etiqueta self-start px-2 py-0.5 ${claseEstado(t.estado)}`}>{NOMBRE_ESTADO_TAREA[t.estado]}</span>
              <span className="font-serif text-xl">{t.titulo}</span>
              <span className="text-sm text-tinta/70">
                {t.obra.nombre}
                {t.inicio ? ` · del ${diaParaMostrar(t.inicio)} al ${diaParaMostrar(t.fin)}` : ""}
              </span>
              {t.estado === "ASIGNADA" ? <span className="text-sm">Esperando tu respuesta</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
