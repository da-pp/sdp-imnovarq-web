"use client";

import { useEffect, useId, useState } from "react";
import { pedir } from "@/lib/api/errores";
import type { ItemCatalogo } from "@/lib/api/tipos";
import { aCentavos, deCentavos, montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

/** CA-6.1: buscador de ítems activos del catálogo por descripción. */
export function BuscadorItems({ alElegir, etiqueta = "Agregar desde el catálogo" }: { alElegir: (i: ItemCatalogo) => void; etiqueta?: string }) {
  const { api } = useSesion();
  const id = useId();
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<ItemCatalogo[]>([]);

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResultados([]);
      return;
    }
    let vigente = true;
    const t = setTimeout(async () => {
      try {
        const r = await pedir<ItemCatalogo[]>(api.GET("/items-catalogo", { params: { query: { q: texto } } }));
        if (vigente) setResultados(r.slice(0, 12));
      } catch {
        if (vigente) setResultados([]);
      }
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [api, q]);

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="etiqueta text-tinta/60">
        {etiqueta}
      </label>
      <input
        id={id}
        type="search"
        value={q}
        placeholder="Escribí parte de la descripción"
        onChange={(e) => setQ(e.target.value)}
        aria-controls={`${id}-resultados`}
        className="border-b border-tinta/20 bg-transparent py-2 text-base outline-none focus:border-salvia"
      />
      {resultados.length ? (
        <ul id={`${id}-resultados`} aria-label="Ítems encontrados" className="z-10 divide-y border bg-blanco shadow-sm">
          {resultados.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-tinta/[0.04]"
                onClick={() => {
                  alElegir(i);
                  setQ("");
                  setResultados([]);
                }}
              >
                <span>
                  {i.descripcion} <span className="text-sm text-tinta/50">({i.unidad})</span>
                </span>
                <span className="text-sm tabular-nums text-tinta/60">
                  {montoParaMostrar(deCentavos(aCentavos(i.precioMo) + aCentavos(i.precioMat)))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
