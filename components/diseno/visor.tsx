"use client";
// Spec 008 (T021, CA-1.4, CA-3.1): imágenes y páginas de PDF con sus
// marcadores. Un toque marca el punto (relativo a la imagen ya derecha o a la
// página del PDF); los modelos solo se descargan.
import { useEffect, useRef, useState } from "react";
import { Boton } from "@/components/ui/boton";
import type { ArchivoVersionDiseno, MarcadorDiseno } from "@/lib/api/tipos";
import { aEstilo, aRelativas, type Punto, tamanoLegible } from "@/lib/diseno";
import { useArchivo, useDescargar } from "./archivos";

export type PuntoNuevo = Punto & { archivoId: string; pagina: number | null };

type Props = {
  versionId: string;
  archivos: ArchivoVersionDiseno[];
  marcadores: MarcadorDiseno[];
  seleccionado?: string | null;
  alSeleccionar?: (marcadorId: string) => void;
  /** Sin esto, no se marca (solo mirar). */
  alMarcar?: (p: PuntoNuevo) => void;
  /** Punto elegido que todavía no se guardó. */
  nuevo?: PuntoNuevo | null;
};

export function Visor({ versionId, archivos, marcadores, seleccionado, alSeleccionar, alMarcar, nuevo }: Props) {
  const enVisor = archivos.filter((a) => a.enVisor);
  const modelos = archivos.filter((a) => !a.enVisor);
  const [actualId, setActualId] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const descargar = useDescargar();
  // Al elegir un marcador de otro archivo o página, el visor va a donde está.
  const elegido = marcadores.find((m) => m.id === seleccionado);
  const actual =
    enVisor.find((a) => a.id === (elegido?.archivoId ?? actualId)) ??
    enVisor.find((a) => a.id === actualId) ??
    enVisor[0];
  const paginaVista = elegido?.archivoId === actual?.id && elegido?.pagina ? elegido.pagina : pagina;

  const deEste = marcadores.filter(
    (m) => m.archivoId === actual?.id && (actual?.tipo !== "PDF" || m.pagina === paginaVista),
  );
  const marcar =
    alMarcar && actual
      ? (p: Punto) => alMarcar({ ...p, archivoId: actual.id, pagina: actual.tipo === "PDF" ? paginaVista : null })
      : undefined;

  return (
    <div className="flex flex-col gap-3">
      {enVisor.length > 1 ? (
        <div role="tablist" aria-label="Archivos" className="flex flex-wrap gap-2">
          {enVisor.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={a.id === actual?.id}
              onClick={() => {
                setActualId(a.id);
                setPagina(1);
              }}
              className={`etiqueta min-h-11 border px-3 ${a.id === actual?.id ? "border-tinta bg-tinta text-papel" : "border-tinta/30"}`}
            >
              {a.nombre}
            </button>
          ))}
        </div>
      ) : null}
      {actual ? (
        actual.tipo === "PDF" ? (
          <PaginaPdf
            key={actual.id}
            versionId={versionId}
            archivo={actual}
            pagina={paginaVista}
            alCambiarPagina={setPagina}
            marcadores={deEste}
            seleccionado={seleccionado}
            alSeleccionar={alSeleccionar}
            alMarcar={marcar}
            nuevo={nuevo?.archivoId === actual.id && nuevo.pagina === paginaVista ? nuevo : null}
          />
        ) : (
          <Imagen
            key={actual.id}
            versionId={versionId}
            archivo={actual}
            marcadores={deEste}
            seleccionado={seleccionado}
            alSeleccionar={alSeleccionar}
            alMarcar={marcar}
            nuevo={nuevo?.archivoId === actual.id ? nuevo : null}
          />
        )
      ) : (
        <p className="text-tinta/60">Esta versión no tiene imágenes ni PDF para mirar.</p>
      )}
      {modelos.length ? (
        <ul aria-label="Modelos para descargar" className="flex flex-col gap-1">
          {modelos.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 border-t pt-2">
              <span>
                {m.nombre} <span className="text-tinta/60">· {tamanoLegible(m.bytes)}</span>
              </span>
              <Boton variante="texto" onClick={() => void descargar(versionId, m)}>
                Descargar
              </Boton>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type Capa = {
  marcadores: MarcadorDiseno[];
  seleccionado?: string | null;
  alSeleccionar?: (id: string) => void;
  alMarcar?: (p: Punto) => void;
  nuevo?: Punto | null;
};

/** Marcadores encima de la imagen o la página; un toque libre marca. */
function Marcadores({ marcadores, seleccionado, alSeleccionar, nuevo }: Capa) {
  return (
    <>
      {marcadores.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            alSeleccionar?.(m.id);
          }}
          aria-label={`Marcador ${m.rotulo}`}
          aria-pressed={m.id === seleccionado}
          style={aEstilo(m)}
          className={`absolute flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-sm font-bold shadow ${
            m.interno ? "border-tinta bg-papel text-tinta" : "border-papel bg-salvia text-papel"
          } ${m.id === seleccionado ? "ring-4 ring-tinta/40" : ""} ${m.estado === "APROBADO" ? "opacity-50" : ""}`}
        >
          {m.rotulo}
        </button>
      ))}
      {nuevo ? (
        <span
          aria-hidden
          style={aEstilo(nuevo)}
          className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-tinta bg-papel"
        />
      ) : null}
    </>
  );
}

function marcarEn(alMarcar?: (p: Punto) => void) {
  return alMarcar
    ? (e: React.MouseEvent<HTMLElement>) => {
        const p = aRelativas(e, e.currentTarget.getBoundingClientRect());
        if (p) alMarcar(p);
      }
    : undefined;
}

function Imagen({ versionId, archivo, ...capa }: Capa & { versionId: string; archivo: ArchivoVersionDiseno }) {
  const a = useArchivo(versionId, archivo.id);
  if (!a)
    return <div className="h-64 w-full animate-pulse bg-tinta/10" role="status" aria-label="Cargando la imagen" />;
  if (!a.url) return <p className="text-tinta/60">No se pudo abrir {archivo.nombre}.</p>;
  return (
    <div
      className="relative self-center"
      onClick={marcarEn(capa.alMarcar)}
      data-marcable={capa.alMarcar ? "" : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={a.url} alt={archivo.nombre} className="block max-h-[75vh] max-w-full select-none" draggable={false} />
      <Marcadores {...capa} />
    </div>
  );
}

type Pdf = { numPages: number; getPage(n: number): Promise<PaginaPdfJs> };
type PaginaPdfJs = {
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: { canvas: HTMLCanvasElement; viewport: unknown }): { promise: Promise<void> };
};

/** pdf.js se carga solo en el navegador y solo si hay un PDF. */
export async function abrirPdf(blob: Blob): Promise<Pdf> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise as unknown as Promise<Pdf>;
}

function PaginaPdf({
  versionId,
  archivo,
  pagina,
  alCambiarPagina,
  ...capa
}: Capa & { versionId: string; archivo: ArchivoVersionDiseno; pagina: number; alCambiarPagina: (n: number) => void }) {
  const a = useArchivo(versionId, archivo.id);
  const [pdf, setPdf] = useState<Pdf | null>(null);
  const [fallo, setFallo] = useState(false);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const total = archivo.paginas ?? pdf?.numPages ?? 1;

  useEffect(() => {
    if (!a?.blob) return;
    let vivo = true;
    abrirPdf(a.blob)
      .then((d) => vivo && setPdf(d))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
  }, [a?.blob]);

  useEffect(() => {
    if (!pdf || !lienzo.current) return;
    let vivo = true;
    void pdf.getPage(pagina).then(async (p) => {
      if (!vivo || !lienzo.current) return;
      // Escala 1 es la referencia de las coordenadas; se dibuja más nítido.
      const viewport = p.getViewport({ scale: 2 });
      lienzo.current.width = viewport.width;
      lienzo.current.height = viewport.height;
      await p.render({ canvas: lienzo.current, viewport }).promise;
    });
    return () => {
      vivo = false;
    };
  }, [pdf, pagina]);

  if (a && !a.blob) return <p className="text-tinta/60">No se pudo abrir {archivo.nombre}.</p>;
  if (fallo) return <p className="text-tinta/60">No se pudo mostrar {archivo.nombre}.</p>;
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" onClick={marcarEn(capa.alMarcar)} data-marcable={capa.alMarcar ? "" : undefined}>
        <canvas
          ref={lienzo}
          aria-label={`${archivo.nombre}, página ${pagina} de ${total}`}
          className="block h-auto max-w-full"
        />
        {pdf ? <Marcadores {...capa} /> : null}
      </div>
      {total > 1 ? (
        <nav aria-label="Páginas" className="flex items-center gap-3">
          <Boton variante="texto" disabled={pagina <= 1} onClick={() => alCambiarPagina(pagina - 1)}>
            Anterior
          </Boton>
          <span>
            Página {pagina} de {total}
          </span>
          <Boton variante="texto" disabled={pagina >= total} onClick={() => alCambiarPagina(pagina + 1)}>
            Siguiente
          </Boton>
        </nav>
      ) : null}
    </div>
  );
}
