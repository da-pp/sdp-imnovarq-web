"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { DetalleTarea, FotosDeTarea, PlanosEncargoTarea, PlanoTarea, SugerenciaMaterial } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { tareaReportable } from "@/lib/incidencias";
import { accionesContratista, claseEstado, NOMBRE_ESTADO_TAREA } from "@/lib/tareas";
import { useCarga } from "@/lib/use-carga";
import { subirFoto, ubicacionDispositivo } from "./fotos";
import { cuerpoPedidos, FormPedidos, MaterialesDeTarea, type PedidoNuevo, pedidosValidos, pedidoVacio } from "./materiales";

type Datos = { tarea: DetalleTarea; fotos: FotosDeTarea | null; planos: PlanoTarea[]; planosEncargo: PlanosEncargoTarea };

/** RF-3 a RF-8: la tarea del contratista, pensada para el celular. */
export function MiTarea() {
  const { api } = useSesion();
  const { id } = useParams<{ id: string }>();
  const path = { params: { path: { id } } };

  const cargar = useCallback(async (): Promise<Datos> => {
    const tarea = await pedir<DetalleTarea>(api.GET("/tareas/{id}", path));
    const [fotos, planos, planosEncargo] = await Promise.all([
      pedir<FotosDeTarea>(api.GET("/tareas/{id}/fotos", path)).catch(() => null),
      pedir<PlanoTarea[]>(api.GET("/tareas/{id}/planos", path)).catch(() => []),
      // 014 CA-4.2: solo si la tarea es la instalación de un encargo (si no, 404).
      pedir<PlanosEncargoTarea>(api.GET("/tareas/{tareaId}/planos-encargo", { params: { path: { tareaId: id } } })).catch(() => []),
    ]);
    return { tarea, fotos, planos, planosEncargo };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const { tarea: t, fotos, planos, planosEncargo } = datos;
  const acciones = accionesContratista(t.estado);

  /** Acción con la versión leída; TAREA_MODIFICADA recarga para ver el estado nuevo. */
  async function accion(que: "aceptar" | "rechazar" | "iniciar", cuerpo: object, exito: string) {
    setEnviando(true);
    setAviso(null);
    try {
      await pedir(api.POST(`/tareas/{id}/${que}` as "/tareas/{id}/iniciar", { ...path, body: { version: t.version, ...cuerpo } as never }));
      setAviso({ tipo: "exito", texto: exito });
      await recargar();
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
      await recargar();
    } finally {
      setEnviando(false);
    }
  }

  const ultimaRevision = fotos?.rondas.at(-1)?.revision;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 pb-24">
      <header className="flex flex-col gap-1">
        <p className="etiqueta text-salvia">
          <Link href="/mis-tareas" className="hover:underline">
            Mis tareas
          </Link>
        </p>
        <h1 className="font-serif text-3xl">{t.titulo}</h1>
        <span className={`etiqueta self-start px-2 py-0.5 ${claseEstado(t.estado)}`}>{NOMBRE_ESTADO_TAREA[t.estado]}</span>
      </header>
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      {t.estado === "CON_CORRECCIONES" && ultimaRevision?.comentario ? (
        <section aria-label="Correcciones pedidas" className="border-l-2 border-tinta bg-tinta/5 px-4 py-3">
          <h2 className="etiqueta">Lo que hay que corregir</h2>
          <p className="whitespace-pre-line">{ultimaRevision.comentario}</p>
        </section>
      ) : null}
      {t.estado === "BLOQUEADA" && t.bloqueo ? (
        <Aviso>
          Frenada por una incidencia desde el {diaParaMostrar(t.bloqueo.desde.slice(0, 10))}: {t.bloqueo.motivo}. Se destraba cuando se resuelva.
          {/* Solo si la API dice que puede verla (autor o responsable); si no, la incidencia le da 404. */}
          {t.bloqueo.incidenciaId && t.bloqueo.incidenciaVisible ? (
            <>
              {" "}
              <Link href={`/obras/${t.obra.id}/incidencias/${t.bloqueo.incidenciaId}`} className="underline underline-offset-4">
                Ver la incidencia
              </Link>
            </>
          ) : null}
        </Aviso>
      ) : null}

      <dl className="grid grid-cols-1 gap-3 text-sm">
        <div>
          <dt className="etiqueta text-tinta/60">Obra</dt>
          <dd>{t.obra.nombre}</dd>
        </div>
        {t.direccion ? (
          <div>
            <dt className="etiqueta text-tinta/60">Dirección</dt>
            <dd>{t.direccion}</dd>
          </div>
        ) : null}
        <div>
          <dt className="etiqueta text-tinta/60">Fechas</dt>
          <dd>{t.inicio ? `Del ${diaParaMostrar(t.inicio)} al ${diaParaMostrar(t.fin)}` : "A definir"}</dd>
        </div>
        {t.montoContratista ? (
          <div>
            <dt className="etiqueta text-tinta/60">Monto</dt>
            <dd>$ {Number(t.montoContratista).toLocaleString("es-AR", { minimumFractionDigits: 2 })}</dd>
          </div>
        ) : null}
      </dl>

      {t.alcance?.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="etiqueta text-tinta/60">Qué hay que hacer</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {t.alcance.map((i) => (
              <li key={i.itemId} className="flex justify-between gap-4 border-b py-1">
                <span>{i.descripcion}</span>
                <span className="shrink-0">
                  {Number(i.cantidad).toLocaleString("es-AR")} {i.unidad}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {planos.length ? (
        <section className="flex flex-col gap-1">
          <h2 className="etiqueta text-tinta/60">Planos</h2>
          {planos.map((p) => (
            <Boton
              key={p.id}
              variante="texto"
              className="self-start"
              onClick={() =>
                void abrirArchivo(() =>
                  api.GET("/tareas/{id}/planos/{archivoId}", { params: { path: { id, archivoId: p.id } }, parseAs: "blob" }),
                ).catch((e) => setAviso({ tipo: "error", texto: mensajeDeError(e) }))
              }
            >
              {p.nombre}
            </Boton>
          ))}
        </section>
      ) : null}

      {planosEncargo.some((e) => e.planos.length) ? (
        <section aria-label="Planos del encargo" className="flex flex-col gap-2" data-testid="planos-encargo">
          <h2 className="etiqueta text-tinta/60">Planos del encargo</h2>
          {planosEncargo.map((e) => (
            <div key={e.encargoId} className="flex flex-col gap-1">
              <p className="text-sm">{e.titulo}</p>
              {e.planos.map((p) => (
                <Boton
                  key={p.archivoId}
                  variante="texto"
                  className="self-start"
                  onClick={() =>
                    void abrirArchivo(() =>
                      api.GET("/tareas/{tareaId}/planos-encargo/{archivoId}", { params: { path: { tareaId: id, archivoId: p.archivoId } }, parseAs: "blob" }),
                    ).catch((err) => setAviso({ tipo: "error", texto: mensajeDeError(err) }))
                  }
                >
                  {p.titulo}
                </Boton>
              ))}
            </div>
          ))}
        </section>
      ) : null}

      {acciones.includes("aceptar") ? (
        <Aceptar tareaId={id} enviando={enviando} alAceptar={(cuerpo) => accion("aceptar", cuerpo, "Aceptaste la tarea.")} />
      ) : null}
      {acciones.includes("rechazar") ? (
        <ConMotivo
          titulo="Rechazar"
          ayuda="La Arquitecta lo lee para reasignarla"
          enviando={enviando}
          alConfirmar={(motivo) => accion("rechazar", { motivo }, "Rechazaste la tarea.")}
        />
      ) : null}
      {acciones.includes("iniciar") ? (
        <Boton className="w-full" cargando={enviando} onClick={() => accion("iniciar", {}, "Tarea iniciada.")}>
          Iniciar tarea
        </Boton>
      ) : null}
      {acciones.includes("entregar") ? (
        <Entregar tareaId={id} version={t.version} fotos={fotos} correccion={t.estado === "CON_CORRECCIONES"} alCambiar={recargar} />
      ) : null}

      {/* 015 RF-1 (H4): reemplaza "Avisar un bloqueo"; las asignadas se resuelven desde /incidencias. */}
      {tareaReportable(t.estado) ? (
        <section aria-label="Problemas" className="flex flex-col gap-2">
          <Link
            href={`/obras/${t.obra.id}/incidencias/nueva?tarea=${id}`}
            className="etiqueta flex min-h-11 items-center justify-center border border-tinta px-6 py-3 hover:border-salvia hover:text-salvia"
          >
            Reportar un problema
          </Link>
          <Link href="/incidencias" className="self-start text-sm underline underline-offset-4">
            Mis incidencias
          </Link>
        </section>
      ) : null}

      {t.estado !== "PLANIFICADA" && t.estado !== "ASIGNADA" ? (
        <MaterialesDeTarea tareaId={id} puedePedir={["ACEPTADA", "EN_CURSO", "BLOQUEADA", "CON_CORRECCIONES"].includes(t.estado)} />
      ) : null}

      {fotos?.rondas.length ? <Rondas fotos={fotos} /> : null}
    </div>
  );
}

/** CA-3.2: aceptar con los pedidos de material o "No necesito materiales". */
function Aceptar({ tareaId, enviando, alAceptar }: { tareaId: string; enviando: boolean; alAceptar: (cuerpo: object) => void }) {
  const { api } = useSesion();
  const [pedidos, setPedidos] = useState<PedidoNuevo[]>([]);
  const [sugerencias, setSugerencias] = useState<SugerenciaMaterial[]>([]);
  const validos = pedidosValidos(pedidos);
  // CA-1.1: los ítems de la tarea como sugerencia (sin precios).
  useEffect(() => {
    void pedir<SugerenciaMaterial[]>(api.GET("/tareas/{id}/sugerencias-material", { params: { path: { id: tareaId } } }))
      .then(setSugerencias)
      .catch(() => undefined);
  }, [api, tareaId]);

  return (
    <section aria-label="Aceptar" className="flex flex-col gap-3 border p-4">
      <h2 className="etiqueta">Aceptar la tarea</h2>
      <FormPedidos pedidos={pedidos} setPedidos={setPedidos} sugerencias={sugerencias} />
      <Boton variante="secundario" onClick={() => setPedidos((ps) => [...ps, pedidoVacio()])}>
        Pedir material
      </Boton>
      {pedidos.length ? (
        <Boton
          cargando={enviando}
          disabled={!validos}
          onClick={() =>
            alAceptar({ pedidos: cuerpoPedidos(pedidos) })
          }
        >
          Aceptar con {pedidos.length === 1 ? "este pedido" : "estos pedidos"}
        </Boton>
      ) : (
        <Boton cargando={enviando} onClick={() => alAceptar({ sinMateriales: true })}>
          Aceptar: no necesito materiales
        </Boton>
      )}
    </section>
  );
}

function ConMotivo(p: { titulo: string; ayuda: string; enviando: boolean; alConfirmar: (motivo: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  if (!abierto)
    return (
      <Boton variante="secundario" className="w-full" onClick={() => setAbierto(true)}>
        {p.titulo}
      </Boton>
    );
  return (
    <section aria-label={p.titulo} className="flex flex-col gap-2 border p-4">
      <AreaTexto etiqueta="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={p.ayuda} />
      <div className="flex gap-2">
        <Boton cargando={p.enviando} disabled={motivo.trim().length < 3} onClick={() => p.alConfirmar(motivo.trim())}>
          {p.titulo}
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}

type Subida = { clave: string; nombre: string; progreso: number; error?: string; archivo: File };

/** CA-5.1 a CA-5.3 y CA-7.1: fotos (cola tus visible) y entrega con comentario. */
function Entregar(p: { tareaId: string; version: number; fotos: FotosDeTarea | null; correccion: boolean; alCambiar: () => Promise<void> }) {
  const { api, token } = useSesion();
  const [subidas, setSubidas] = useState<Subida[]>([]);
  const [comentario, setComentario] = useState("");
  const [rondaId, setRondaId] = useState(() => crypto.randomUUID());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listas = p.fotos?.sinEntregar ?? [];

  const actualizar = (clave: string, c: Partial<Subida>) => setSubidas((s) => s.map((x) => (x.clave === clave ? { ...x, ...c } : x)));

  async function subir(archivos: File[]) {
    const ubicacion = await ubicacionDispositivo();
    const nuevas = archivos.map((archivo) => ({ clave: crypto.randomUUID(), nombre: archivo.name, progreso: 0, archivo }));
    setSubidas((s) => [...s, ...nuevas]);
    for (const n of nuevas) await subirUna(n, ubicacion);
    await p.alCambiar();
  }

  async function subirUna(n: Subida, ubicacion: Awaited<ReturnType<typeof ubicacionDispositivo>>) {
    actualizar(n.clave, { error: undefined, progreso: 0 });
    try {
      await subirFoto({ archivo: n.archivo, tareaId: p.tareaId, token, ubicacion, alProgresar: (x) => actualizar(n.clave, { progreso: x }) });
      setSubidas((s) => s.filter((x) => x.clave !== n.clave));
    } catch (e) {
      actualizar(n.clave, { error: e instanceof Error ? e.message : "No se pudo subir" });
    }
  }

  async function entregar() {
    setEnviando(true);
    setError(null);
    try {
      await pedir(
        api.POST("/tareas/{id}/entregas", {
          params: { path: { id: p.tareaId } },
          body: { id: rondaId, version: p.version, comentario: comentario.trim(), fotoIds: listas.map((f) => f.id) },
        }),
      );
      setComentario("");
      setRondaId(crypto.randomUUID());
      await p.alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Entregar" className="flex flex-col gap-3 border p-4">
      <h2 className="etiqueta">{p.correccion ? "Entregar las correcciones" : "Entregar la tarea"}</h2>
      <p className="text-sm text-tinta/70">Sacá fotos del trabajo terminado. La Arquitecta elige cuáles ve el cliente.</p>
      <label className="etiqueta flex min-h-11 cursor-pointer items-center justify-center border border-tinta px-6 py-3">
        Agregar fotos
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          multiple
          className="sr-only"
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (fs.length) void subir(fs);
          }}
        />
      </label>
      {subidas.length ? (
        <ul aria-label="Subiendo" className="flex flex-col gap-2 text-sm">
          {subidas.map((s) => (
            <li key={s.clave}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">{s.nombre}</span>
                {s.error ? (
                  <button type="button" className="min-h-11 min-w-11 text-xs underline" onClick={() => void subirUna(s, null).then(p.alCambiar)}>
                    Reintentar
                  </button>
                ) : (
                  <span className="text-xs text-tinta/60">{Math.round(s.progreso * 100)}%</span>
                )}
              </div>
              {s.error ? <p className="text-xs">{s.error}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {listas.length ? (
        <ul className="grid grid-cols-3 gap-2">
          {listas.map((f) => (
            <li key={f.id} className="relative">
              <Miniatura tareaId={p.tareaId} fotoId={f.id} nombre={f.nombre} />
              <button
                type="button"
                aria-label={`Quitar ${f.nombre}`}
                className="absolute top-0 right-0 min-h-11 min-w-11 bg-blanco/80 text-xs"
                onClick={async () => {
                  try {
                    await pedir(api.DELETE("/tareas/{id}/fotos/{fotoId}", { params: { path: { id: p.tareaId, fotoId: f.id } } }));
                    await p.alCambiar();
                  } catch (e) {
                    setError(mensajeDeError(e));
                  }
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <AreaTexto etiqueta="Comentario" value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Qué hiciste, si quedó algo pendiente" />
      {error ? <Aviso>{error}</Aviso> : null}
      <Boton cargando={enviando} disabled={!listas.length || !comentario.trim() || subidas.some((s) => !s.error)} onClick={entregar}>
        Entregar ({listas.length} {listas.length === 1 ? "foto" : "fotos"})
      </Boton>
    </section>
  );
}

function Miniatura({ tareaId, fotoId, nombre }: { tareaId: string; fotoId: string; nombre: string }) {
  const { api } = useSesion();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let vivo = true;
    void api
      .GET("/tareas/{id}/fotos/{fotoId}/miniatura", { params: { path: { id: tareaId, fotoId } }, parseAs: "blob" })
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
  }, [api, tareaId, fotoId]);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={nombre} className="aspect-square w-full object-cover" />
  ) : (
    <div className="aspect-square w-full bg-tinta/10" aria-label={nombre} />
  );
}

/** CA-7.1: rondas anteriores con el comentario de la revisión. */
function Rondas({ fotos }: { fotos: FotosDeTarea }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="etiqueta text-tinta/60">Entregas</h2>
      <ol className="flex flex-col gap-3 text-sm">
        {fotos.rondas
          .slice()
          .reverse()
          .map((r) => (
            <li key={r.id} className="border-l-2 pl-3">
              <p className="etiqueta">
                {r.tipo === "CORRECCION" ? "Corrección" : "Entrega"} {r.ronda} · {diaParaMostrar(r.entregadaEn.slice(0, 10))} · {r.fotos.length}{" "}
                {r.fotos.length === 1 ? "foto" : "fotos"}
              </p>
              <p className="whitespace-pre-line">{r.comentario}</p>
              {r.revision ? (
                <p className="mt-1 text-tinta/70">
                  {r.revision.resultado === "APROBADA" ? "Aprobada" : "Pidió correcciones"}
                  {r.revision.comentario ? `: ${r.revision.comentario}` : ""}
                </p>
              ) : (
                <p className="mt-1 text-tinta/70">En revisión</p>
              )}
            </li>
          ))}
      </ol>
    </section>
  );
}
