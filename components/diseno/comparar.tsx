"use client";
// Spec 008 (T024, T029, CA-5.1): dos versiones del mismo ambiente, lado a
// lado o superpuestas con un deslizador. Compara la primera imagen de cada una
// o, si no tiene, la primera página de su primer PDF.
import { useEffect, useState } from "react";
import type { ArchivoVersionDiseno, DetalleVersionDiseno } from "@/lib/api/tipos";
import { corteDeslizador } from "@/lib/diseno";
import { useArchivo } from "./archivos";
import { abrirPdf } from "./visor";

type Modo = "LADO" | "DESLIZADOR";

const comparable = (v: DetalleVersionDiseno): ArchivoVersionDiseno | null =>
  v.archivos.find((a) => a.tipo === "IMAGEN") ?? v.archivos.find((a) => a.tipo === "PDF") ?? null;

/** URL de una imagen para comparar: la imagen misma o la página 1 del PDF dibujada. */
function useComparable(v: DetalleVersionDiseno): { url: string | null } | null {
  const archivo = comparable(v);
  const a = useArchivo(v.id, archivo?.id ?? null);
  const [pagina, setPagina] = useState<{ url: string | null } | null>(null);
  const esPdf = archivo?.tipo === "PDF";
  useEffect(() => {
    if (!esPdf || !a?.blob) return;
    let vivo = true;
    let url: string | null = null;
    void (async () => {
      try {
        const pdf = await abrirPdf(a.blob!);
        const p = await pdf.getPage(1);
        const viewport = p.getViewport({ scale: 2 });
        const lienzo = document.createElement("canvas");
        lienzo.width = viewport.width;
        lienzo.height = viewport.height;
        await p.render({ canvas: lienzo, viewport }).promise;
        const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/png"));
        url = blob ? URL.createObjectURL(blob) : null;
        if (vivo) setPagina({ url });
      } catch {
        if (vivo) setPagina({ url: null });
      }
    })();
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [esPdf, a]);
  if (!archivo) return { url: null };
  if (esPdf) return a && !a.blob ? { url: null } : pagina;
  return a ? { url: a.url } : null;
}

export function Comparar({ antes, despues }: { antes: DetalleVersionDiseno; despues: DetalleVersionDiseno }) {
  const [modo, setModo] = useState<Modo>("LADO");
  const [corte, setCorte] = useState(50);
  const a = useComparable(antes);
  const d = useComparable(despues);
  const titulo = (v: DetalleVersionDiseno) => `Versión ${v.numero}`;

  return (
    <section aria-label="Comparar versiones" className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Cómo comparar" className="flex gap-2">
        {(["LADO", "DESLIZADOR"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={modo === m}
            onClick={() => setModo(m)}
            className={`etiqueta min-h-11 border px-3 ${modo === m ? "border-tinta bg-tinta text-papel" : "border-tinta/30"}`}
          >
            {m === "LADO" ? "Lado a lado" : "Deslizador"}
          </button>
        ))}
      </div>
      {!a?.url || !d?.url ? (
        <p className="text-tinta/60">
          {a && d ? "Alguna de las versiones no tiene imágenes para comparar." : "Cargando las imágenes…"}
        </p>
      ) : modo === "LADO" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[
            { v: antes, url: a.url },
            { v: despues, url: d.url },
          ].map(({ v, url }) => (
            <figure key={v.id} className="flex flex-col gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={titulo(v)} className="max-w-full border" />
              <figcaption className="etiqueta text-tinta/60">{titulo(v)}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div
            className="relative self-center select-none"
            onPointerMove={(e) => {
              if (e.buttons) setCorte(corteDeslizador(e.clientX, e.currentTarget.getBoundingClientRect()));
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={d.url} alt={titulo(despues)} className="block max-h-[70vh] max-w-full" draggable={false} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={a.url}
              alt={titulo(antes)}
              draggable={false}
              className="absolute inset-0 h-full w-full object-fill"
              style={{ clipPath: `inset(0 ${100 - corte}% 0 0)` }}
            />
            <span aria-hidden className="absolute inset-y-0 w-0.5 bg-papel shadow" style={{ left: `${corte}%` }} />
          </div>
          <label className="flex flex-col gap-1">
            <span className="etiqueta">
              {titulo(antes)} ← → {titulo(despues)}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={corte}
              onChange={(e) => setCorte(Number(e.target.value))}
              className="min-h-11"
            />
          </label>
        </div>
      )}
    </section>
  );
}
