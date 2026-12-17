"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { type KeyboardEvent, useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { DetalleTarea, FotosDeTarea } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { claseEstado, NOMBRE_ESTADO_TAREA, reasignable } from "@/lib/tareas";
import { useCarga } from "@/lib/use-carga";

type Foto = FotosDeTarea["rondas"][number]["fotos"][number];
type Criterio = "calidad" | "puntualidad" | "limpieza";
const CRITERIOS: { clave: Criterio; texto: string }[] = [
  { clave: "calidad", texto: "Calidad" },
  { clave: "puntualidad", texto: "Puntualidad" },
  { clave: "limpieza", texto: "Limpieza" },
];

const fecha = (iso: string) => diaParaMostrar(iso.slice(0, 10));

/** RF-6 a RF-9: revisar la entrega, aprobar o pedir correcciones, desbloquear e historial. */
export function RevisionTarea() {
  const { api } = useSesion();
  const { id: obraId, tareaId } = useParams<{ id: string; tareaId: string }>();
  const path = { params: { path: { id: tareaId } } };

  const cargar = useCallback(async () => {
    const [tarea, fotos] = await Promise.all([
      pedir<DetalleTarea>(api.GET("/tareas/{id}", path)),
      pedir<FotosDeTarea>(api.GET("/tareas/{id}/fotos", path)),
    ]);
    return { tarea, fotos };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, tareaId]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [sello, setSello] = useState(false);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const { tarea: t, fotos } = datos;
  const ultima = fotos.rondas.at(-1);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <p className="etiqueta text-salvia">
          <Link href={`/obras/${obraId}/tareas`} className="hover:underline">
            {t.obra.nombre} · Tareas
          </Link>
        </p>
        <h1 className="font-serif text-4xl">{t.titulo}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`etiqueta px-2 py-0.5 ${claseEstado(t.estado)}`}>{NOMBRE_ESTADO_TAREA[t.estado]}</span>
          {t.contratista ? `${t.contratista.nombre} ${t.contratista.apellido}` : "Sin contratista"}
          {t.inicio ? ` · del ${diaParaMostrar(t.inicio)} al ${diaParaMostrar(t.fin)}` : ""}
        </p>
      </header>
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}
      {sello ? (
        <p role="status" className="sello self-center border-4 border-salvia px-6 py-2 font-serif text-3xl text-salvia uppercase">
          Aprobada
        </p>
      ) : null}

      {t.estado === "EN_REVISION" && ultima ? (
        <Revisar
          tareaId={tareaId}
          version={t.version}
          ronda={ultima}
          alListo={async (texto, aprobada) => {
            setAviso({ tipo: "exito", texto });
            setSello(aprobada);
            await recargar();
          }}
          alError={(texto) => setAviso({ tipo: "error", texto })}
        />
      ) : null}
      {t.estado === "BLOQUEADA" ? (
        <Desbloquear
          tarea={t}
          alListo={async () => {
            setAviso({ tipo: "exito", texto: "Tarea desbloqueada: vuelve a En curso." });
            await recargar();
          }}
          alError={(texto) => setAviso({ tipo: "error", texto })}
        />
      ) : null}
      {reasignable(t.estado) ? (
        <p className="text-sm">
          Para cambiar de contratista,{" "}
          <Link href={`/obras/${obraId}/cronograma`} className="underline underline-offset-4">
            elegí la tarea en el Gantt
          </Link>{" "}
          y usá Reasignar.
        </p>
      ) : null}

      <Historial tarea={t} fotos={fotos} />
    </div>
  );
}

/** CA-6.1 a 6.5 y CA-7.1: la última ronda en el visor, fotos tildadas, calificación y Deslizar. */
function Revisar(p: {
  tareaId: string;
  version: number;
  ronda: FotosDeTarea["rondas"][number];
  alListo: (texto: string, aprobada: boolean) => Promise<void>;
  alError: (texto: string) => void;
}) {
  const { api } = useSesion();
  const [publicar, setPublicar] = useState<Set<string>>(() => new Set(p.ronda.fotos.map((f) => f.id)));
  const [notas, setNotas] = useState<Record<Criterio, number>>({ calidad: 0, puntualidad: 0, limpieza: 0 });
  const [visor, setVisor] = useState<number | null>(null);
  const [comentario, setComentario] = useState("");
  const [enviando, setEnviando] = useState(false);
  const path = { params: { path: { id: p.tareaId } } };
  const calificada = CRITERIOS.every((c) => notas[c.clave] >= 1);

  const alternar = (id: string) =>
    setPublicar((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function aprobar() {
    setEnviando(true);
    try {
      await pedir(api.POST("/tareas/{id}/aprobar", { ...path, body: { version: p.version, publicar: [...publicar], calificacion: notas } }));
      await p.alListo(`Tarea aprobada. ${publicar.size} ${publicar.size === 1 ? "foto publicada" : "fotos publicadas"} para el cliente.`, true);
    } catch (e) {
      p.alError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  async function corregir() {
    setEnviando(true);
    try {
      await pedir(api.POST("/tareas/{id}/pedir-correcciones", { ...path, body: { version: p.version, comentario: comentario.trim() } }));
      await p.alListo("Pediste correcciones. El contratista recibe tu comentario.", false);
    } catch (e) {
      p.alError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Revisión" className="flex flex-col gap-4 border p-4">
      <div>
        <h2 className="etiqueta">
          {p.ronda.tipo === "CORRECCION" ? "Corrección" : "Entrega"} {p.ronda.ronda} · {fecha(p.ronda.entregadaEn)}
        </h2>
        <p className="whitespace-pre-line">{p.ronda.comentario}</p>
      </div>
      <p className="text-sm text-tinta/70">Las fotos tildadas se publican en la galería del cliente. Tocá una para verla grande.</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {p.ronda.fotos.map((f, i) => (
          <li key={f.id} className="flex flex-col gap-1">
            <button type="button" className="block" onClick={() => setVisor(i)} aria-label={`Ver ${f.nombre}`}>
              <Imagen tareaId={p.tareaId} foto={f} miniatura />
            </button>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={publicar.has(f.id)} onChange={() => alternar(f.id)} />
              Publicar
            </label>
            <span className="text-xs text-tinta/60">
              {fecha(f.tomadaEn)}
              {f.ubicacion ? ` · ${f.ubicacion.latitud}, ${f.ubicacion.longitud}` : " · sin ubicación"}
            </span>
          </li>
        ))}
      </ul>
      {visor !== null ? (
        <Visor
          tareaId={p.tareaId}
          fotos={p.ronda.fotos}
          indice={visor}
          publicadas={publicar}
          alMover={setVisor}
          alAlternar={alternar}
          alCerrar={() => setVisor(null)}
        />
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="etiqueta">Calificación del contratista (interna)</legend>
        {CRITERIOS.map((c) => (
          <div key={c.clave} role="radiogroup" aria-label={c.texto} className="flex items-center gap-2">
            <span className="w-28 text-sm">{c.texto}</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                <input
                  type="radio"
                  name={c.clave}
                  className="sr-only"
                  checked={notas[c.clave] === n}
                  onChange={() => setNotas((x) => ({ ...x, [c.clave]: n }))}
                />
                <span aria-label={`${n} de 5`} className={notas[c.clave] >= n ? "text-tinta" : "text-tinta/25"}>
                  ★
                </span>
              </label>
            ))}
          </div>
        ))}
      </fieldset>
      <Deslizar etiqueta="Deslizá para aprobar" disabled={!calificada} cargando={enviando} alConfirmar={aprobar} />
      {!calificada ? <p className="text-xs text-tinta/60">Calificá los tres criterios para aprobar.</p> : null}

      <div className="flex flex-col gap-2 border-t pt-4">
        <AreaTexto
          etiqueta="Pedir correcciones"
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          placeholder="Qué hay que corregir (lo lee el contratista; el cliente no)"
        />
        <Boton variante="secundario" className="self-start" cargando={enviando} disabled={comentario.trim().length < 3} onClick={corregir}>
          Pedir correcciones
        </Boton>
      </div>
    </section>
  );
}

/** Visor a pantalla completa: ← → para moverse, espacio para publicar, Escape para cerrar. */
function Visor(p: {
  tareaId: string;
  fotos: Foto[];
  indice: number;
  publicadas: Set<string>;
  alMover: (i: number) => void;
  alAlternar: (id: string) => void;
  alCerrar: () => void;
}) {
  const f = p.fotos[p.indice];
  function tecla(e: KeyboardEvent) {
    if (e.key === "ArrowRight") p.alMover((p.indice + 1) % p.fotos.length);
    else if (e.key === "ArrowLeft") p.alMover((p.indice - 1 + p.fotos.length) % p.fotos.length);
    else if (e.key === "Escape") p.alCerrar();
    else if (e.key === " ") p.alAlternar(f.id);
    else return;
    e.preventDefault();
  }
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${p.indice + 1} de ${p.fotos.length}`}
      tabIndex={-1}
      ref={(el) => el?.focus()}
      onKeyDown={tecla}
      className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-tinta/90 p-4 text-marfil"
    >
      <Imagen tareaId={p.tareaId} foto={f} />
      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="secundario" onClick={() => p.alMover((p.indice - 1 + p.fotos.length) % p.fotos.length)} aria-label="Anterior">
          ←
        </Boton>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={p.publicadas.has(f.id)} onChange={() => p.alAlternar(f.id)} />
          Publicar ({p.indice + 1}/{p.fotos.length})
        </label>
        <Boton variante="secundario" onClick={() => p.alMover((p.indice + 1) % p.fotos.length)} aria-label="Siguiente">
          →
        </Boton>
        <Boton variante="texto" onClick={p.alCerrar}>
          Cerrar
        </Boton>
      </div>
    </div>
  );
}

function Imagen({ tareaId, foto, miniatura = false }: { tareaId: string; foto: Foto; miniatura?: boolean }) {
  const { api } = useSesion();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let vivo = true;
    const params = { params: { path: { id: tareaId, fotoId: foto.id } }, parseAs: "blob" as const };
    void (miniatura && foto.miniatura ? api.GET("/tareas/{id}/fotos/{fotoId}/miniatura", params) : api.GET("/tareas/{id}/fotos/{fotoId}", params))
      .then((r) => {
        if (!vivo || !r.data) return;
        u = URL.createObjectURL(r.data as Blob);
        setUrl(u);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [api, tareaId, foto.id, foto.miniatura, miniatura]);
  const clase = miniatura ? "aspect-square w-full object-cover" : "max-h-[75vh] max-w-full object-contain";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={foto.nombre} className={clase} />
  ) : (
    <div className={`${miniatura ? "aspect-square w-full" : "h-64 w-64"} bg-tinta/10`} aria-label={foto.nombre} />
  );
}

/** CA-8.3: desbloquear, con comentario opcional para el contratista. */
function Desbloquear({ tarea, alListo, alError }: { tarea: DetalleTarea; alListo: () => Promise<void>; alError: (t: string) => void }) {
  const { api } = useSesion();
  const [comentario, setComentario] = useState("");
  const [enviando, setEnviando] = useState(false);
  return (
    <section aria-label="Bloqueo" className="flex flex-col gap-2 border p-4">
      <h2 className="etiqueta">Bloqueada</h2>
      {tarea.bloqueo ? (
        <p>
          Desde el {fecha(tarea.bloqueo.desde)}: {tarea.bloqueo.motivo}
        </p>
      ) : null}
      <AreaTexto etiqueta="Comentario (opcional)" value={comentario} onChange={(e) => setComentario(e.target.value)} />
      <Boton
        className="self-start"
        cargando={enviando}
        onClick={async () => {
          setEnviando(true);
          try {
            await pedir(
              api.POST("/tareas/{id}/desbloquear", {
                params: { path: { id: tarea.id } },
                body: { version: tarea.version, ...(comentario.trim() ? { comentario: comentario.trim() } : {}) },
              }),
            );
            await alListo();
          } catch (e) {
            alError(mensajeDeError(e));
          } finally {
            setEnviando(false);
          }
        }}
      >
        Desbloquear
      </Boton>
    </section>
  );
}

/** CA-7.1 y CA-9.2: rondas, asignaciones y estados. */
function Historial({ tarea: t, fotos }: { tarea: DetalleTarea; fotos: FotosDeTarea }) {
  return (
    <section className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-2">
        <h2 className="etiqueta text-tinta/60">Entregas</h2>
        {fotos.rondas.length ? (
          <ol className="flex flex-col gap-3 text-sm">
            {fotos.rondas
              .slice()
              .reverse()
              .map((r) => (
                <li key={r.id} className="border-l-2 pl-3">
                  <p className="etiqueta">
                    {r.tipo === "CORRECCION" ? "Corrección" : "Entrega"} {r.ronda} · {fecha(r.entregadaEn)} · {r.fotos.length} fotos
                  </p>
                  <p className="whitespace-pre-line">{r.comentario}</p>
                  {r.revision ? (
                    <p className="text-tinta/70">
                      {r.revision.resultado === "APROBADA" ? "Aprobada" : "Correcciones"}
                      {r.revision.comentario ? `: ${r.revision.comentario}` : ""}
                    </p>
                  ) : null}
                </li>
              ))}
          </ol>
        ) : (
          <p className="text-sm text-tinta/60">Todavía no entregó.</p>
        )}
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <h2 className="etiqueta text-tinta/60">Asignaciones</h2>
        <ul className="flex flex-col gap-1">
          {(t.historialAsignaciones ?? []).map((a) => (
            <li key={a.id}>
              {a.contratista.nombre} {a.contratista.apellido} · enviada el {fecha(a.enviadaEn)}
              {a.respuesta ? ` · ${a.respuesta.toLowerCase()}` : " · sin respuesta"}
              {a.motivoRechazo ? ` (${a.motivoRechazo})` : ""}
              {a.cerradaEn ? ` · cerrada: ${a.motivoCierre ?? ""}` : ""}
            </li>
          ))}
        </ul>
        <h2 className="etiqueta mt-2 text-tinta/60">Estados</h2>
        <ol className="flex flex-col gap-1">
          {(t.historialEstados ?? []).map((h, i) => (
            <li key={i}>
              {fecha(h.fecha)} · {h.de ? `${NOMBRE_ESTADO_TAREA[h.de]} → ` : ""}
              {NOMBRE_ESTADO_TAREA[h.a]}
              {h.motivo ? ` (${h.motivo})` : ""}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
