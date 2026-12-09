"use client";

import { useEffect, useId, useState } from "react";
import { pedir } from "@/lib/api/errores";
import { Selector } from "@/components/ui/campo";
import type { ItemCatalogo, Rubro } from "@/lib/api/tipos";
import { aCentavos, deCentavos, montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

/** CA-6.1: buscador de ítems activos del catálogo por descripción y, si se pasan los rubros, por rubro. */
export function BuscadorItems({
  alElegir,
  etiqueta = "Agregar desde el catálogo",
  rubros,
}: {
  alElegir: (i: ItemCatalogo) => void;
  etiqueta?: string;
  rubros?: Rubro[];
}) {
  const { api } = useSesion();
  const id = useId();
  const [q, setQ] = useState("");
  const [rubroId, setRubroId] = useState("");
  const [resultados, setResultados] = useState<ItemCatalogo[]>([]);

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2 && !rubroId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResultados([]);
      return;
    }
    let vigente = true;
    const t = setTimeout(async () => {
      try {
        const r = await pedir<ItemCatalogo[]>(api.GET("/items-catalogo", { params: { query: { ...(texto ? { q: texto } : {}), ...(rubroId ? { rubroId } : {}) } } }));
        if (vigente) setResultados(r.slice(0, 12));
      } catch {
        if (vigente) setResultados([]);
      }
    }, 250);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [api, q, rubroId]);

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="etiqueta text-tinta/60">
        {etiqueta}
      </label>
      <div className="flex flex-wrap items-end gap-3">
      {rubros?.length ? (
        <Selector
          etiqueta="Rubro"
          className="w-44"
          value={rubroId}
          onChange={(e) => setRubroId(e.target.value)}
          opciones={[{ valor: "", texto: "Todos" }, ...rubros.map((r) => ({ valor: r.id, texto: r.nombre }))]}
        />
      ) : null}
      <input
        id={id}
        type="search"
        value={q}
        placeholder="Escribí parte de la descripción"
        onChange={(e) => setQ(e.target.value)}
        aria-controls={`${id}-resultados`}
        className="min-w-0 flex-1 border-b border-tinta/20 bg-transparent py-2 text-base outline-none focus:border-salvia"
      />
      </div>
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
                  setRubroId("");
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
