"use client";

import { useEffect, useId, useState } from "react";
import { pedir } from "@/lib/api/errores";
import type { Cliente, Pagina } from "@/lib/api/tipos";
import { nombreCliente } from "@/lib/clientes";
import { useSesion } from "@/lib/sesion/sesion";

/** Busca la ficha por nombre, email o teléfono para agendar la cita. */
export function SelectorCliente({
  valor,
  alElegir,
  error,
}: {
  valor: { id: string; nombre: string } | null;
  alElegir: (c: { id: string; nombre: string } | null) => void;
  error?: string;
}) {
  const { api } = useSesion();
  const id = useId();
  const [q, setQ] = useState("");
  const [opciones, setOpciones] = useState<Cliente[]>([]);

  useEffect(() => {
    if (valor || q.trim().length < 2) return;
    let vigente = true;
    const t = setTimeout(async () => {
      try {
        const p = await pedir<Pagina<Cliente>>(api.GET("/clientes", { params: { query: { q: q.trim(), limit: 8 } } }));
        if (vigente) setOpciones(p.items);
      } catch {
        if (vigente) setOpciones([]);
      }
    }, 300);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [api, q, valor]);

  if (valor)
    return (
      <div className="flex flex-col gap-1.5">
        <span className="etiqueta text-tinta/60">Cliente</span>
        <div className="flex items-center justify-between border-b border-tinta/20 py-2">
          <span>{valor.nombre}</span>
          <button type="button" className="text-xs underline underline-offset-4" onClick={() => alElegir(null)}>
            Cambiar
          </button>
        </div>
      </div>
    );

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="etiqueta text-tinta/60">
        Cliente
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={opciones.length > 0}
        aria-controls={`${id}-opciones`}
        aria-invalid={error ? true : undefined}
        placeholder="Buscá por nombre, email o teléfono"
        className="border-b border-tinta/20 bg-transparent py-2 text-base outline-none focus:border-salvia aria-[invalid=true]:border-tinta"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {error ? <p className="text-xs text-tinta">{error}</p> : null}
      {opciones.length > 0 && q.trim().length >= 2 ? (
        <ul id={`${id}-opciones`} role="listbox" className="absolute top-full z-10 w-full border border-tinta/15 bg-blanco shadow-sm">
          {opciones.map((c) => (
            <li key={c.id} role="option" aria-selected={false}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left hover:bg-tinta/5"
                onClick={() => {
                  alElegir({ id: c.id, nombre: nombreCliente(c) });
                  setQ("");
                  setOpciones([]);
                }}
              >
                {nombreCliente(c)}
                <span className="ml-2 text-xs text-tinta/55">{c.email ?? c.telefono ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
