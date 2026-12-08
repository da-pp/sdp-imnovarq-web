"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { pedir } from "@/lib/api/errores";
import type { Clausula } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { mover, variablesDesconocidas } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useEditor } from "./contexto";

type Fila = { clave: string; clausulaId: string | null; titulo: string; texto: string };

/**
 * CA-4.3: las cláusulas de este presupuesto; agregar, quitar, reordenar y
 * editar no cambia la biblioteca. Se ve el texto con las variables resueltas.
 */
export function Clausulas() {
  const { api } = useSesion();
  const { p, editable, ejecutar } = useEditor();
  const deP = useCallback(
    () => p.clausulas.map((c, n) => ({ clave: `${n}-${c.clausulaId ?? c.titulo}`, clausulaId: c.clausulaId, titulo: c.titulo, texto: c.texto })),
    [p.clausulas],
  );
  const [filas, setFilas] = useState<Fila[]>(deP);
  const [editando, setEditando] = useState(false);
  const [biblioteca, setBiblioteca] = useState<Clausula[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!editando) return;
    void pedir<Clausula[]>(api.GET("/clausulas"))
      .then(setBiblioteca)
      .catch(() => undefined);
  }, [api, editando]);

  const desconocidas = [...new Set(filas.flatMap((f) => variablesDesconocidas(f.texto)))];

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const r = await ejecutar(() =>
      pedir(
        api.PUT("/presupuestos/{id}/clausulas", {
          params: { path: { id: p.id } },
          body: {
            clausulas: filas.map((f) => ({ ...(f.clausulaId ? { clausulaId: f.clausulaId } : {}), titulo: f.titulo.trim(), texto: f.texto.trim() })),
          },
        }),
      ),
    );
    setGuardando(false);
    setError(r);
    if (!r) setEditando(false);
  }

  const cambiar = (clave: string, c: Partial<Fila>) => setFilas(filas.map((f) => (f.clave === clave ? { ...f, ...c } : f)));
  const faltan = p.clausulas.some((c) => /\{\w+\}/.test(c.textoFinal ?? ""));

  if (!editando)
    return (
      <Seccion titulo="Cláusulas">
        {p.clausulas.length === 0 ? <p className="text-sm text-tinta/60">Sin cláusulas.</p> : null}
        <ol aria-label="Cláusulas del presupuesto" className="flex flex-col gap-4">
          {p.clausulas.map((c, n) => (
            <li key={n}>
              <h3 className="text-lg">{c.titulo}</h3>
              <p className="whitespace-pre-line text-sm text-tinta/70">{c.textoFinal ?? c.texto}</p>
            </li>
          ))}
        </ol>
        {faltan && editable ? (
          <Aviso>Hay variables sin valor: completá los días de entrega, la garantía o el plan antes de enviarlo.</Aviso>
        ) : null}
        {editable ? (
          <Boton
            variante="secundario"
            className="self-start"
            onClick={() => {
              setFilas(deP());
              setEditando(true);
            }}
          >
            Editar cláusulas
          </Boton>
        ) : null}
      </Seccion>
    );

  const sinUsar = biblioteca.filter((b) => !filas.some((f) => f.clausulaId === b.id));
  return (
    <Seccion titulo="Cláusulas" descripcion="Los cambios valen solo para este presupuesto.">
      <form onSubmit={guardar} className="flex flex-col gap-5" aria-label="Cláusulas del presupuesto">
        <ol className="flex flex-col gap-5">
          {filas.map((f, n) => (
            <li key={f.clave} className="flex flex-col gap-2 border-l-2 border-tinta/15 pl-4">
              <Campo etiqueta="Título" value={f.titulo} maxLength={200} required onChange={(e) => cambiar(f.clave, { titulo: e.target.value })} />
              <AreaTexto etiqueta="Texto" rows={4} value={f.texto} maxLength={5000} required onChange={(e) => cambiar(f.clave, { texto: e.target.value })} />
              <div className="flex gap-2">
                <Boton type="button" variante="texto" disabled={n === 0} onClick={() => setFilas(mover(filas, n, n - 1))} aria-label={`Subir ${f.titulo}`}>
                  ↑
                </Boton>
                <Boton
                  type="button"
                  variante="texto"
                  disabled={n === filas.length - 1}
                  onClick={() => setFilas(mover(filas, n, n + 1))}
                  aria-label={`Bajar ${f.titulo}`}
                >
                  ↓
                </Boton>
                <Boton type="button" variante="texto" onClick={() => setFilas(filas.filter((x) => x.clave !== f.clave))} aria-label={`Quitar ${f.titulo}`}>
                  Quitar
                </Boton>
              </div>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-end gap-3">
          {sinUsar.length ? (
            <Selector
              etiqueta="Agregar de la biblioteca"
              value=""
              onChange={(e) => {
                const c = biblioteca.find((b) => b.id === e.target.value);
                if (c) setFilas([...filas, { clave: nuevoId(), clausulaId: c.id, titulo: c.titulo, texto: c.texto }]);
              }}
              opciones={[{ valor: "", texto: "Elegí una cláusula" }, ...sinUsar.map((c) => ({ valor: c.id, texto: c.titulo }))]}
            />
          ) : null}
          <Boton
            type="button"
            variante="secundario"
            onClick={() => setFilas([...filas, { clave: nuevoId(), clausulaId: null, titulo: "", texto: "" }])}
          >
            Cláusula nueva
          </Boton>
        </div>
        {desconocidas.length ? <Aviso>Variables que no existen: {desconocidas.map((v) => `{${v}}`).join(", ")}</Aviso> : null}
        <Aviso>{error}</Aviso>
        <div className="flex flex-wrap gap-3">
          <Boton type="submit" cargando={guardando} disabled={desconocidas.length > 0}>
            Guardar cláusulas
          </Boton>
          <Boton type="button" variante="secundario" onClick={() => setEditando(false)}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Seccion>
  );
}
