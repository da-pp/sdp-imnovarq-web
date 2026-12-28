"use client";

import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import type { CambioCronograma, Cronograma, EntregaEncargoGantt, EstadoTarea, TareaGantt } from "@/lib/api/tipos";
import { Aviso } from "@/components/ui/aviso";
import { avisoHabilitacion, contratistasNoHabilitados } from "@/lib/legajos";
import { claseEstado } from "@/lib/tareas";
import {
  diaCorto,
  diaSemana,
  diasDelRango,
  diasEntre,
  horasAlEstirar,
  NOMBRE_DESPLAZAMIENTO,
  porEtapa,
  rangoDelGantt,
  sumarDias,
} from "@/lib/cronograma";

const COL = 32;
const FILA = 40;
const NOMBRES = 240;

type Modo = "mover" | "estirar" | "enlazar";
type Arrastre = { tareaId: string; modo: Modo; x0: number; y0: number; dx: number; dy: number };

type Props = {
  gantt: Cronograma;
  feriados: Set<string>;
  seleccionada: string | null;
  alSeleccionar: (tareaId: string) => void;
  /** Cambios del Gantt (se simulan antes de confirmar). */
  alCambiar: (cambios: CambioCronograma[]) => void;
  editable: boolean;
};

/**
 * RF-6: el Gantt de la Arquitecta. Grilla por día, barras por etapa con su
 * contratista, dependencias en SVG y ruta crítica (CA-6.1, CA-6.3). Las
 * barras se mueven y se estiran con el puntero o el teclado; el tirador del
 * extremo crea una dependencia (T032).
 */
export function Gantt({ gantt, feriados, seleccionada, alSeleccionar, alCambiar, editable }: Props) {
  const [arrastre, setArrastre] = useState<Arrastre | null>(null);
  const grilla = useRef<HTMLDivElement>(null);
  // 014 CA-2.2, CA-3.3: las entregas de encargos son hitos con su propia fila.
  const entregas = gantt.entregasEncargo ?? [];
  const { desde, hasta } = rangoDelGantt(gantt.inicioPrevisto, [...gantt.tareas, ...entregas.map((e) => ({ inicio: e.fecha, fin: e.fecha }))]);
  const dias = diasDelRango(desde, hasta);
  const grupos = porEtapa(gantt.etapas, gantt.tareas);

  // Filas en orden: etapa y sus tareas.
  const filas: ({ tipo: "etapa"; id: string } | { tipo: "tarea"; tarea: TareaGantt } | { tipo: "entrega"; entrega: EntregaEncargoGantt })[] = [];
  for (const g of grupos) {
    filas.push({ tipo: "etapa", id: g.etapa.id });
    for (const t of g.tareas) filas.push({ tipo: "tarea", tarea: t });
  }
  for (const e of entregas) filas.push({ tipo: "entrega", entrega: e });
  const filaDe = new Map(filas.flatMap((f, i) => (f.tipo === "tarea" ? [[f.tarea.id, i] as const] : [])));
  const x = (d: string) => diasEntre(desde, d) * COL;

  function empezar(e: PointerEvent<HTMLElement>, tareaId: string, modo: Modo) {
    if (!editable || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrastre({ tareaId, modo, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 });
  }

  function mover(e: PointerEvent<HTMLElement>) {
    if (!arrastre) return;
    setArrastre({ ...arrastre, dx: e.clientX - arrastre.x0, dy: e.clientY - arrastre.y0 });
  }

  function soltar(e: PointerEvent<HTMLElement>, t: TareaGantt) {
    if (!arrastre) return;
    const a = { ...arrastre, dx: e.clientX - arrastre.x0 };
    setArrastre(null);
    const delta = Math.round(a.dx / COL);
    if (a.modo === "enlazar") {
      const destino = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)
        ?.closest("[data-tarea]")
        ?.getAttribute("data-tarea");
      if (destino && destino !== t.id) alCambiar([{ tipo: "dependencia", predecesoraId: t.id, sucesoraId: destino }]);
      return;
    }
    if (delta === 0) {
      if (Math.abs(a.dx) < 4) alSeleccionar(t.id);
      return;
    }
    proponer(t, a.modo, delta);
  }

  function proponer(t: TareaGantt, modo: "mover" | "estirar", delta: number) {
    if (modo === "mover" && t.inicio) alCambiar([{ tipo: "mover", tareaId: t.id, noAntesDe: sumarDias(t.inicio, delta) }]);
    if (modo === "estirar") {
      const horas = horasAlEstirar(t.duracionHoras, delta, t.modalidad);
      if (horas) alCambiar([{ tipo: "duracion", tareaId: t.id, horas }]);
    }
  }

  function teclado(e: KeyboardEvent<HTMLButtonElement>, t: TareaGantt) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      alSeleccionar(t.id);
      return;
    }
    if (!editable || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    proponer(t, e.shiftKey ? "estirar" : "mover", e.key === "ArrowLeft" ? -1 : 1);
  }

  const ancho = dias.length * COL;
  const alto = filas.length * FILA;

  // 010 CA-1.5: aviso junto al contratista que hoy no está habilitado.
  const noHabilitados = contratistasNoHabilitados(gantt.tareas);

  return (
    <div className="flex flex-col gap-2">
      {noHabilitados.length ? (
        <Aviso>
          {noHabilitados.map((c, i) => (
            <span key={c.id}>
              {i ? " · " : ""}
              {c.nombre}: {c.aviso}
            </span>
          ))}
          . Siguen con lo que ya aceptaron, pero no reciben tareas nuevas.
        </Aviso>
      ) : null}
      <div className="overflow-x-auto border" ref={grilla}>
        <div style={{ width: NOMBRES + ancho }} className="relative">
          {/* Cabecera de días */}
          <div className="sticky top-0 z-10 flex border-b bg-marfil text-xs">
            <div style={{ width: NOMBRES }} className="sticky left-0 z-20 shrink-0 border-r bg-marfil p-2 font-medium">
              Tarea
            </div>
            {dias.map((d) => (
              <div
                key={d}
                style={{ width: COL }}
                title={diaCorto(d)}
                className={`shrink-0 border-r py-1 text-center ${diaSemana(d) === 0 || feriados.has(d) ? "bg-tinta/10" : ""}`}
              >
                <span className="block text-[10px] text-tinta/60">{diaCorto(d).slice(0, 2)}</span>
                {d.slice(8, 10)}
              </div>
            ))}
          </div>

          <div className="relative" style={{ height: alto }}>
            {/* Fondo: domingos y feriados */}
            {dias.map((d) =>
              diaSemana(d) === 0 || feriados.has(d) ? (
                <div
                  key={d}
                  aria-hidden
                  className="absolute top-0 bg-tinta/5"
                  style={{ left: NOMBRES + x(d), width: COL, height: alto }}
                />
              ) : null,
            )}

            {/* Dependencias */}
            <svg
              aria-hidden
              className="pointer-events-none absolute top-0"
              style={{ left: NOMBRES }}
              width={ancho}
              height={alto}
            >
              <defs>
                <marker id="flecha" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                  <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
                </marker>
              </defs>
              {gantt.dependencias.map((d) => {
                const p = gantt.tareas.find((t) => t.id === d.predecesoraId);
                const s = gantt.tareas.find((t) => t.id === d.sucesoraId);
                if (!p?.fin || !s?.inicio) return null;
                const x1 = x(p.fin) + COL;
                const y1 = (filaDe.get(p.id) ?? 0) * FILA + FILA / 2;
                const x2 = x(s.inicio);
                const y2 = (filaDe.get(s.id) ?? 0) * FILA + FILA / 2;
                const critica = p.critica && s.critica;
                return (
                  <path
                    key={`${d.predecesoraId}-${d.sucesoraId}`}
                    d={`M${x1},${y1} H${x1 + 6} V${y2} H${x2}`}
                    fill="none"
                    className={critica ? "text-tinta" : "text-salvia"}
                    stroke="currentColor"
                    strokeWidth={critica ? 2 : 1}
                    markerEnd="url(#flecha)"
                  />
                );
              })}
              {/* 014: línea punteada de la entrega del encargo a sus tareas de instalación */}
              {filas.map((f, i) =>
                f.tipo === "entrega"
                  ? f.entrega.tareaIds.map((tareaId) => {
                      const t = gantt.tareas.find((x) => x.id === tareaId);
                      const fila = filaDe.get(tareaId);
                      if (!t?.inicio || fila === undefined) return null;
                      const x1 = x(f.entrega.fecha) + COL / 2;
                      const y1 = i * FILA + FILA / 2;
                      return (
                        <path
                          key={`${f.entrega.encargoId}-${tareaId}`}
                          d={`M${x1},${y1} V${fila * FILA + FILA / 2} H${x(t.inicio)}`}
                          fill="none"
                          className="text-tinta/60"
                          stroke="currentColor"
                          strokeDasharray="3 3"
                        />
                      );
                    })
                  : null,
              )}
            </svg>

            {filas.map((f, i) => {
              if (f.tipo === "entrega") {
                const e = f.entrega;
                const texto = `Entrega: ${e.titulo}`;
                return (
                  <div key={`entrega-${e.encargoId}`} data-testid="entrega-encargo-gantt" className="absolute flex w-full border-b" style={{ top: i * FILA, height: FILA }}>
                    <div style={{ width: NOMBRES }} className="sticky left-0 z-10 flex shrink-0 items-center truncate border-r bg-blanco px-2 text-sm">
                      {texto}
                      {e.entregado ? <span className="ml-1 text-xs text-tinta/60">(entregado)</span> : null}
                    </div>
                    <span
                      role="img"
                      aria-label={`${texto}, ${diaCorto(e.fecha)}${e.entregado ? ", entregado" : ""}`}
                      title={`${texto} · ${diaCorto(e.fecha)}`}
                      className={`absolute top-3 size-3.5 rotate-45 ${e.entregado ? "bg-salvia" : "bg-tinta"}`}
                      style={{ left: NOMBRES + x(e.fecha) + COL / 2 - 7 }}
                    />
                  </div>
                );
              }
              if (f.tipo === "etapa") {
                const e = gantt.etapas.find((x) => x.id === f.id)!;
                return (
                  <div key={e.id} className="absolute flex w-full border-b bg-marfil/60" style={{ top: i * FILA, height: FILA }}>
                    <div
                      style={{ width: NOMBRES }}
                      className="etiqueta sticky left-0 z-10 flex shrink-0 items-center border-r bg-marfil px-2"
                    >
                      {e.nombre}
                      {e.hito ? <span className="ml-2" title={`Hito: ${e.hito.nombre}`}>◆</span> : null}
                    </div>
                    {e.inicio && e.fin ? (
                      <div
                        aria-hidden
                        className="absolute top-4 h-2 bg-tinta/40"
                        style={{ left: NOMBRES + x(e.inicio), width: (diasEntre(e.inicio, e.fin) + 1) * COL }}
                      />
                    ) : null}
                  </div>
                );
              }
              const t = f.tarea;
              const activa = arrastre?.tareaId === t.id ? arrastre : null;
              const izquierda = t.inicio ? x(t.inicio) : 0;
              const largo = t.inicio && t.fin ? (diasEntre(t.inicio, t.fin) + 1) * COL : 0;
              const desplazar = activa?.modo === "mover" ? activa.dx : 0;
              const estirar = activa?.modo === "estirar" ? activa.dx : 0;
              const etiqueta = t.inicio
                ? `${t.titulo}: ${diaCorto(t.inicio)} a ${diaCorto(t.fin ?? t.inicio)}${t.critica ? ", ruta crítica" : ""}`
                : `${t.titulo}: sin fechas`;
              return (
                <div key={t.id} className="absolute flex w-full border-b" style={{ top: i * FILA, height: FILA }}>
                  <button
                    type="button"
                    onClick={() => alSeleccionar(t.id)}
                    style={{ width: NOMBRES }}
                    className={`sticky left-0 z-10 shrink-0 truncate border-r bg-blanco px-2 text-left text-sm ${
                      seleccionada === t.id ? "font-medium underline" : ""
                    }`}
                  >
                    {t.titulo}
                    {t.contratista ? (
                      <span className="block truncate text-xs text-tinta/60">
                        {t.contratista.nombre}
                        {avisoHabilitacion(t.contratista) ? <span className="font-medium text-tinta"> · {avisoHabilitacion(t.contratista)}</span> : null}
                      </span>
                    ) : null}
                  </button>
                  {t.inicio ? (
                    <button
                      type="button"
                      data-tarea={t.id}
                      aria-label={etiqueta}
                      aria-pressed={seleccionada === t.id}
                      title={[etiqueta, t.desplazadaPor ? NOMBRE_DESPLAZAMIENTO[t.desplazadaPor] : null, t.estado]
                        .filter(Boolean)
                        .join(" · ")}
                      onPointerDown={(e) => empezar(e, t.id, "mover")}
                      onPointerMove={mover}
                      onPointerUp={(e) => soltar(e, t)}
                      onPointerCancel={() => setArrastre(null)}
                      onKeyDown={(e) => teclado(e, t)}
                      className={`absolute top-1.5 flex h-7 touch-none items-center overflow-hidden px-1 text-xs text-marfil select-none ${
                        t.estado && t.estado !== "PLANIFICADA" ? claseEstado(t.estado as EstadoTarea) : t.critica ? "bg-tinta" : "bg-salvia"
                      } ${seleccionada === t.id ? "ring-2 ring-tinta ring-offset-1" : ""} ${editable ? "cursor-grab" : ""}`}
                      style={{
                        left: NOMBRES + izquierda + desplazar,
                        width: Math.max(COL / 2, largo + estirar),
                      }}
                    >
                      <span className="truncate">{t.hito ? "◆ " : ""}{t.titulo}</span>
                      {editable ? (
                        <>
                          <span
                            aria-hidden
                            title="Estirar"
                            onPointerDown={(e) => empezar(e, t.id, "estirar")}
                            onPointerMove={mover}
                            onPointerUp={(e) => soltar(e, t)}
                            className="absolute top-0 right-3 h-full w-2 cursor-ew-resize bg-marfil/30"
                          />
                          <span
                            aria-hidden
                            title="Arrastrá hasta otra tarea para que la espere"
                            onPointerDown={(e) => empezar(e, t.id, "enlazar")}
                            onPointerMove={mover}
                            onPointerUp={(e) => soltar(e, t)}
                            className="absolute top-2.5 right-1 size-2 rotate-45 cursor-crosshair bg-marfil"
                          />
                        </>
                      ) : null}
                    </button>
                  ) : (
                    <span data-tarea={t.id} className="absolute top-2.5 text-xs text-tinta/60" style={{ left: NOMBRES + 4 }}>
                      Sin duración: cargala en el panel
                    </span>
                  )}
                </div>
              );
            })}
            {arrastre?.modo === "enlazar" ? (
              <p role="status" className="sr-only">
                Soltá sobre la tarea que tiene que esperar a esta.
              </p>
            ) : null}
          </div>
        </div>
        <p className="p-2 text-xs text-tinta/60">
          {desde && hasta ? `Del ${diaCorto(desde)} al ${diaCorto(hasta)}. ` : ""}
          Arrastrá una barra para moverla, su borde para estirarla y el punto para crear una dependencia. Con el teclado:
          flechas para mover, Mayúsculas + flechas para estirar, Enter para editar.
        </p>
      </div>
    </div>
  );
}
