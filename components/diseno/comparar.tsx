"use client";
// Spec 008 (T024, CA-5.2): dos versiones del mismo ambiente, lado a lado o
// superpuestas con un deslizador. Compara la primera imagen de cada una.
import { useState } from "react";
import type { DetalleVersionDiseno } from "@/lib/api/tipos";
import { corteDeslizador } from "@/lib/diseno";
import { useArchivo } from "./archivos";

type Modo = "LADO" | "DESLIZADOR";

const primeraImagen = (v: DetalleVersionDiseno) => v.archivos.find((a) => a.tipo === "IMAGEN") ?? null;

export function Comparar({ antes, despues }: { antes: DetalleVersionDiseno; despues: DetalleVersionDiseno }) {
  const [modo, setModo] = useState<Modo>("LADO");
  const [corte, setCorte] = useState(50);
  const a = useArchivo(antes.id, primeraImagen(antes)?.id ?? null);
  const d = useArchivo(despues.id, primeraImagen(despues)?.id ?? null);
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
