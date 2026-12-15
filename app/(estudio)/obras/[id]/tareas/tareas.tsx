"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { CarpetaObra, EstadoTarea, TareaDeObra } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { claseEstado, NOMBRE_ESTADO_TAREA } from "@/lib/tareas";
import { useCarga } from "@/lib/use-carga";

/** Grupos de la lista: primero lo que espera a la Arquitecta (RF-6, RF-8, RF-9). */
const GRUPOS: { titulo: string; estados: EstadoTarea[] }[] = [
  { titulo: "Para revisar", estados: ["EN_REVISION"] },
  { titulo: "Bloqueadas", estados: ["BLOQUEADA"] },
  { titulo: "Rechazadas", estados: ["RECHAZADA"] },
  { titulo: "En obra", estados: ["EN_CURSO", "CON_CORRECCIONES", "ACEPTADA", "ASIGNADA"] },
  { titulo: "Terminadas", estados: ["APROBADA", "PAGADA"] },
  { titulo: "Sin enviar", estados: ["PLANIFICADA"] },
];

/** RF-6: las tareas de la obra por estado, para revisarlas. */
export function TareasDeObra() {
  const { api } = useSesion();
  const { id } = useParams<{ id: string }>();
  const cargar = useCallback(async () => {
    const path = { params: { path: { id } } };
    const [{ obra }, tareas] = await Promise.all([
      pedir<CarpetaObra>(api.GET("/obras/{id}", path)),
      pedir<TareaDeObra[]>(api.GET("/obras/{id}/tareas", path)),
    ]);
    return { obra, tareas };
  }, [api, id]);
  const { datos, error, cargando } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const de = (estados: EstadoTarea[]) => datos.tareas.filter((t) => estados.includes(t.estado));

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">
          <Link href={`/obras/${id}?pestana=TAREAS`} className="hover:underline">
            {datos.obra.nombre}
          </Link>
        </p>
        <h1 className="font-serif text-4xl">Tareas</h1>
      </header>
      {!datos.tareas.length ? <EstadoVacio titulo="Sin tareas" pista="Se arman desde el cronograma." /> : null}
      {GRUPOS.map((g) => {
        const ts = de(g.estados);
        return ts.length ? (
          <section key={g.titulo} className="flex flex-col gap-2">
            <h2 className="etiqueta text-tinta/60">
              {g.titulo} ({ts.length})
            </h2>
            <ul className="flex flex-col gap-2">
              {ts.map((t) => (
                <Fila key={t.id} obraId={id} tarea={t} />
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}

function Fila({ obraId, tarea: t }: { obraId: string; tarea: TareaDeObra }) {
  const e = t.estado;
  return (
    <li>
      <Link href={`/obras/${obraId}/tareas/${t.id}`} className="flex min-h-11 flex-wrap items-center gap-3 border p-3 hover:border-tinta">
        <span className={`etiqueta px-2 py-0.5 ${claseEstado(e)}`}>{NOMBRE_ESTADO_TAREA[e]}</span>
        <span className="grow">{t.titulo}</span>
        <span className="text-sm text-tinta/70">
          {t.contratista ? `${t.contratista.nombre} ${t.contratista.apellido}` : "Sin contratista"}
          {t.ronda > 1 ? ` · ronda ${t.ronda}` : ""}
          {t.fin ? ` · fin ${diaParaMostrar(t.fin)}` : ""}
        </span>
      </Link>
    </li>
  );
}
