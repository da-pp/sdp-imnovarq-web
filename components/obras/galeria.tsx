"use client";

import { type KeyboardEvent, useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EtapaDeGaleria, FotoGaleria } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { POR_PAGINA, hayMasFotos, juntarPaginas } from "@/lib/galeria";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/**
 * RF-10 (CA-10.1 a 10.3): fotos publicadas de la obra, las más recientes
 * primero, filtrables por etapa. Igual para cliente, contacto, Diseñador y
 * la Arquitecta: del contratista, solo nombre, apellido y foto.
 */
export function GaleriaObra({ obraId }: { obraId: string }) {
  const { api } = useSesion();
  // Las etapas salen del backend (las que tienen fotos publicadas), no de las fotos ya cargadas.
  const cargarEtapas = useCallback(
    () => pedir<EtapaDeGaleria[]>(api.GET("/obras/{id}/galeria/etapas", { params: { path: { id: obraId } } })),
    [api, obraId],
  );
  const { datos: etapas, error: errorEtapas } = useCarga(cargarEtapas);
  const [etapa, setEtapa] = useState("");

  return (
    <div className="flex flex-col gap-4">
      {errorEtapas ? <Aviso>No se pudieron cargar las etapas: se muestran todas las fotos.</Aviso> : null}
      {etapas && etapas.length > 1 ? (
        <Selector
          etiqueta="Etapa"
          value={etapa}
          onChange={(e) => setEtapa(e.target.value)}
          opciones={[{ valor: "", texto: "Todas" }, ...etapas.map((e) => ({ valor: e.id, texto: e.nombre }))]}
        />
      ) : null}
      {/* Cambiar de etapa vuelve a la primera página. */}
      <Fotos key={etapa} obraId={obraId} etapaId={etapa || undefined} />
    </div>
  );
}

/** Fotos de la galería, de a `POR_PAGINA`, filtradas por etapa en el backend. */
function Fotos({ obraId, etapaId }: { obraId: string; etapaId?: string }) {
  const { api } = useSesion();
  const pagina = useCallback(
    (antesDe?: string) =>
      pedir<FotoGaleria[]>(
        api.GET("/obras/{id}/galeria", {
          params: { path: { id: obraId }, query: { limite: POR_PAGINA, ...(etapaId && { etapaId }), ...(antesDe && { antesDe }) } },
        }),
      ),
    [api, obraId, etapaId],
  );
  const cargar = useCallback(() => pagina(), [pagina]);
  const { datos: primera, error, cargando } = useCarga(cargar);
  const [mas, setMas] = useState<{ fotos: FotoGaleria[]; ultima: number; fin: boolean; error: string | null; cargando: boolean }>({
    fotos: [],
    ultima: 0,
    fin: false,
    error: null,
    cargando: false,
  });
  const [abierta, setAbierta] = useState<number | null>(null);

  if (cargando && !primera) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!primera) return null;
  const fotos = juntarPaginas(primera, mas.fotos);
  const hayMas = hayMasFotos(mas.fotos.length ? mas.ultima : primera.length, mas.fin);
  const verMas = async () => {
    setMas((m) => ({ ...m, cargando: true, error: null }));
    try {
      const nuevas = await pagina(fotos[fotos.length - 1]?.id);
      setMas((m) => ({ fotos: [...m.fotos, ...nuevas], ultima: nuevas.length, fin: nuevas.length < POR_PAGINA, error: null, cargando: false }));
    } catch (e) {
      setMas((m) => ({ ...m, error: e instanceof Error ? e.message : "No se pudieron cargar más fotos", cargando: false }));
    }
  };
  if (!fotos.length)
    return etapaId ? (
      <EstadoVacio titulo="Esta etapa no tiene fotos" pista="Elegí otra etapa o mirá todas." />
    ) : (
      <EstadoVacio titulo="Todavía no hay fotos" pista="A medida que se aprueban los trabajos, las fotos aparecen acá." />
    );

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {fotos.map((f, i) => (
          <li key={f.id} className="flex flex-col gap-1">
            <button type="button" onClick={() => setAbierta(i)} aria-label={`Ver la foto del ${diaParaMostrar(f.fecha.slice(0, 10))}`}>
              <Imagen obraId={obraId} foto={f} miniatura />
            </button>
            <Pie obraId={obraId} foto={f} />
          </li>
        ))}
      </ul>
      {mas.error ? <Aviso>{mas.error}</Aviso> : null}
      {hayMas ? (
        <Boton variante="secundario" onClick={() => void verMas()} cargando={mas.cargando}>
          Ver más fotos
        </Boton>
      ) : null}
      {abierta !== null && fotos[abierta] ? (
        <Visor obraId={obraId} fotos={fotos} indice={abierta} alMover={setAbierta} alCerrar={() => setAbierta(null)} />
      ) : null}
    </>
  );
}

function Pie({ obraId, foto: f }: { obraId: string; foto: FotoGaleria }) {
  return (
    <p className="flex items-center gap-2 text-xs text-tinta/70">
      {f.contratista ? <FotoContratista obraId={obraId} contratista={f.contratista} /> : null}
      <span>
        {diaParaMostrar(f.fecha.slice(0, 10))}
        {f.etapa ? ` · ${f.etapa.nombre}` : ""}
        {f.contratista ? ` · ${f.contratista.nombre} ${f.contratista.apellido}` : ""}
      </span>
    </p>
  );
}

/**
 * Fotos de contratistas ya pedidas, por obra y contratista: muchas fotos de la
 * galería son del mismo, y la foto se pide una sola vez por página.
 */
const fotosDeContratistas = new Map<string, Promise<string | null>>();

/** 010 CA-5.3: la foto del legajo si la tiene; si no, o mientras carga, las iniciales. */
function FotoContratista({ obraId, contratista: c }: { obraId: string; contratista: NonNullable<FotoGaleria["contratista"]> }) {
  const { api } = useSesion();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!c.tieneFoto) return;
    let vivo = true;
    const clave = `${obraId}:${c.id}`;
    let pedido = fotosDeContratistas.get(clave);
    if (!pedido) {
      pedido = api
        .GET("/obras/{id}/galeria/contratistas/{usuarioId}/foto", { params: { path: { id: obraId, usuarioId: c.id } }, parseAs: "blob" })
        .then((r) => (r.response.ok && r.data ? URL.createObjectURL(r.data as Blob) : null))
        .catch(() => null);
      fotosDeContratistas.set(clave, pedido);
    }
    void pedido.then((u) => {
      if (vivo) setUrl(u);
    });
    return () => {
      vivo = false;
    };
  }, [api, obraId, c.id, c.tieneFoto]);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" aria-hidden className="h-6 w-6 shrink-0 rounded-full object-cover" />
  ) : (
    <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-salvia text-[0.6rem] text-blanco">
      {`${c.nombre[0] ?? ""}${c.apellido[0] ?? ""}`.toUpperCase()}
    </span>
  );
}

function Visor(p: { obraId: string; fotos: FotoGaleria[]; indice: number; alMover: (i: number) => void; alCerrar: () => void }) {
  const f = p.fotos[p.indice];
  const n = p.fotos.length;
  function tecla(e: KeyboardEvent) {
    if (e.key === "ArrowRight") p.alMover((p.indice + 1) % n);
    else if (e.key === "ArrowLeft") p.alMover((p.indice - 1 + n) % n);
    else if (e.key === "Escape") p.alCerrar();
    else return;
    e.preventDefault();
  }
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${p.indice + 1} de ${n}`}
      tabIndex={-1}
      ref={(el) => el?.focus()}
      onKeyDown={tecla}
      className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-tinta/90 p-4 text-marfil"
    >
      <Imagen obraId={p.obraId} foto={f} />
      <Pie obraId={p.obraId} foto={f} />
      <div className="flex gap-3">
        <Boton variante="secundario" aria-label="Anterior" onClick={() => p.alMover((p.indice - 1 + n) % n)}>
          ←
        </Boton>
        <Boton variante="secundario" aria-label="Siguiente" onClick={() => p.alMover((p.indice + 1) % n)}>
          →
        </Boton>
        <Boton variante="texto" onClick={p.alCerrar}>
          Cerrar
        </Boton>
      </div>
    </div>
  );
}

function Imagen({ obraId, foto, miniatura = false }: { obraId: string; foto: FotoGaleria; miniatura?: boolean }) {
  const { api } = useSesion();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let vivo = true;
    const params = { params: { path: { id: obraId, fotoId: foto.id } }, parseAs: "blob" as const };
    void (miniatura && foto.miniatura ? api.GET("/obras/{id}/galeria/{fotoId}/miniatura", params) : api.GET("/obras/{id}/galeria/{fotoId}", params))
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
  }, [api, obraId, foto.id, foto.miniatura, miniatura]);
  const alt = `Foto de la obra del ${diaParaMostrar(foto.fecha.slice(0, 10))}`;
  const clase = miniatura ? "aspect-square w-full object-cover" : "max-h-[75vh] max-w-full object-contain";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className={clase} />
  ) : (
    <div className={`${miniatura ? "aspect-square w-full" : "h-64 w-64"} bg-tinta/10`} aria-label={alt} />
  );
}
