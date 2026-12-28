"use client";

// Spec 014 (CA-3.2, CA-3.3, H5): tareas de instalación del encargo. Las de
// partida las genera la 006 y no se editan; la Arquitecta vincula a mano otras
// tareas de la obra (adicionales). La instalación no empieza antes del día de
// obra siguiente a la entrega: lo calcula el cronograma.
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { EncargoEstudio, TareaDeObra } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { alternarTarea, NOMBRE_ORIGEN_INSTALACION, tareasManuales } from "@/lib/encargos";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_ESTADO_TAREA } from "@/lib/tareas";
import { useCarga } from "@/lib/use-carga";

export function InstalacionEncargo({ e, obraId, alCambiar }: { e: EncargoEstudio; obraId: string; alCambiar: (texto: string) => Promise<void> }) {
  const [editando, setEditando] = useState(false);
  return (
    <div className="flex flex-col gap-3" data-testid="instalacion-encargo">
      {e.instalaciones.length ? (
        <ul aria-label="Tareas de instalación" className="divide-y border-y">
          {e.instalaciones.map((i) => (
            <li key={i.tareaId} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
              <span>{i.titulo}</span>
              <span className="text-xs text-tinta/60">
                {i.inicio ? `${diaParaMostrar(i.inicio)} al ${diaParaMostrar(i.fin)}` : "Sin fechas"} · {NOMBRE_ORIGEN_INSTALACION[i.origen]}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">Sin tareas de instalación.</p>
      )}
      {e.puedo.vincularInstalacion ? (
        editando ? (
          <ElegirTareas
            e={e}
            obraId={obraId}
            alTerminar={async (t) => {
              setEditando(false);
              await alCambiar(t);
            }}
            alCancelar={() => setEditando(false)}
          />
        ) : (
          <Boton variante="secundario" className="self-start" onClick={() => setEditando(true)}>
            Vincular tareas de instalación
          </Boton>
        )
      ) : null}
    </div>
  );
}

function ElegirTareas({
  e,
  obraId,
  alTerminar,
  alCancelar,
}: {
  e: EncargoEstudio;
  obraId: string;
  alTerminar: (texto: string) => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<TareaDeObra[]>(api.GET("/obras/{id}/tareas", { params: { path: { id: obraId }, query: {} } })), [api, obraId]);
  const { datos, error: errorCarga } = useCarga(cargar);
  const dePartida = new Set(e.instalaciones.filter((i) => i.origen === "PARTIDA").map((i) => i.tareaId));
  const [elegidas, setElegidas] = useState<string[]>(() => tareasManuales(e.instalaciones));
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const tareas = (datos ?? []).filter((t) => t.estado !== "CANCELADA" && !dePartida.has(t.id));

  async function guardar() {
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.PUT("/encargos/{id}/instalaciones", { params: { path: { id: e.id } }, body: { version: e.version, tareaIds: elegidas } }));
      await alTerminar("Instalación guardada: esas tareas esperan la entrega del encargo.");
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <fieldset className="flex flex-col gap-2 border p-3">
      <legend className="etiqueta px-1 text-tinta/60">Tareas de la obra</legend>
      {errorCarga ? <Aviso>{errorCarga}</Aviso> : null}
      {!datos ? <p role="status">Cargando…</p> : null}
      {datos && !tareas.length ? <p className="text-sm text-tinta/60">La obra no tiene otras tareas para vincular.</p> : null}
      {tareas.map((t) => (
        <label key={t.id} className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-5" checked={elegidas.includes(t.id)} onChange={() => setElegidas(alternarTarea(elegidas, t.id))} />
          <span>
            {t.titulo}
            <span className="block text-xs text-tinta/55">
              {NOMBRE_ESTADO_TAREA[t.estado]}
              {t.inicio ? ` · ${diaParaMostrar(t.inicio)}` : ""}
            </span>
          </span>
        </label>
      ))}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-3">
        <Boton cargando={ocupado} onClick={() => void guardar()}>
          Guardar instalación
        </Boton>
        <Boton variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </fieldset>
  );
}
