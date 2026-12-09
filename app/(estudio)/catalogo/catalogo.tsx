"use client";

import { useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ItemCatalogo, Rubro } from "@/lib/api/tipos";
import { aCentavos, deCentavos, montoParaMostrar, porcentajeParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { FormularioItem } from "./formulario-item";
import { Rubros } from "./rubros";

/** RF-1: ítems del catálogo con su margen, y los rubros. */
export function Catalogo() {
  const { api } = useSesion();
  const [rubros, setRubros] = useState<Rubro[] | null>(null);
  const [items, setItems] = useState<ItemCatalogo[] | null>(null);
  const [q, setQ] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [rubroId, setRubroId] = useState("");
  const [inactivos, setInactivos] = useState(false);
  const [editando, setEditando] = useState<ItemCatalogo | "nuevo" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setBusqueda(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const cargarRubros = useCallback(async () => {
    try {
      setRubros(await pedir<Rubro[]>(api.GET("/rubros")));
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [api]);

  const cargarItems = useCallback(async () => {
    try {
      const query = { q: busqueda || undefined, rubroId: rubroId || undefined, incluirInactivos: inactivos ? ("true" as const) : undefined };
      setItems(await pedir<ItemCatalogo[]>(api.GET("/items-catalogo", { params: { query } })));
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [api, busqueda, rubroId, inactivos]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargarRubros();
  }, [cargarRubros]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargarItems();
  }, [cargarItems]);

  const nombreRubro = (id: string) => rubros?.find((r) => r.id === id)?.nombre ?? "—";

  async function cambiarEstado(item: ItemCatalogo) {
    const accion = item.estado === "ACTIVO" ? "inactivar" : "reactivar";
    try {
      await pedir(api.POST(`/items-catalogo/{id}/${accion}`, { params: { path: { id: item.id } } }));
      await cargarItems();
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <section className="flex flex-col gap-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl">Ítems</h2>
          {editando ? null : (
            <Boton onClick={() => setEditando("nuevo")} disabled={!rubros?.length}>
              Nuevo ítem
            </Boton>
          )}
        </header>

        {editando && rubros ? (
          <FormularioItem
            rubros={rubros}
            item={editando === "nuevo" ? null : editando}
            alGuardar={async () => {
              setEditando(null);
              await cargarItems();
            }}
            alCancelar={() => setEditando(null)}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
          <Campo etiqueta="Buscar" type="search" placeholder="Descripción" value={q} onChange={(e) => setQ(e.target.value)} />
          <Selector
            etiqueta="Rubro"
            value={rubroId}
            onChange={(e) => setRubroId(e.target.value)}
            opciones={[{ valor: "", texto: "Todos" }, ...(rubros ?? []).map((r) => ({ valor: r.id, texto: r.nombre }))]}
          />
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={inactivos} onChange={(e) => setInactivos(e.target.checked)} className="size-5" />
            Ver inactivos
          </label>
        </div>

        <Aviso>{error}</Aviso>

        {items === null ? (
          <p role="status" className="text-sm text-tinta/50">
            Cargando…
          </p>
        ) : items.length === 0 ? (
          <EstadoVacio
            titulo={busqueda || rubroId ? "Ningún ítem coincide" : "Todavía no hay ítems"}
            pista={
              busqueda || rubroId
                ? "Probá con otra búsqueda o con otro rubro."
                : "Cargá los trabajos que más presupuestás, con costo y precio de mano de obra y materiales."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">Ítems del catálogo</caption>
              <thead>
                <tr className="etiqueta border-b text-left text-tinta/55">
                  <th className="py-2 pr-3 font-normal">Descripción</th>
                  <th className="py-2 pr-3 font-normal">Rubro</th>
                  <th className="py-2 pr-3 font-normal">Unidad</th>
                  <th className="py-2 pr-3 text-right font-normal">Precio</th>
                  <th className="py-2 pr-3 text-right font-normal">Margen</th>
                  <th className="py-2 font-normal">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className={`border-b ${i.estado === "INACTIVO" ? "text-tinta/45" : ""}`}>
                    <td className="py-3 pr-3">
                      {i.descripcion}
                      {i.estado === "INACTIVO" ? <span className="etiqueta ml-2">Inactivo</span> : null}
                    </td>
                    <td className="py-3 pr-3">{nombreRubro(i.rubroId)}</td>
                    <td className="py-3 pr-3">{i.unidad}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {montoParaMostrar(deCentavos(aCentavos(i.precioMo) + aCentavos(i.precioMat)))}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">
                      {montoParaMostrar(i.margen)} · {porcentajeParaMostrar(i.margenPct)}
                    </td>
                    <td className="py-1 text-right whitespace-nowrap">
                      <Boton variante="texto" onClick={() => setEditando(i)} aria-label={`Editar ${i.descripcion}`}>
                        Editar
                      </Boton>{" "}
                      <Boton variante="texto" onClick={() => void cambiarEstado(i)}>
                        {i.estado === "ACTIVO" ? "Inactivar" : "Reactivar"}
                      </Boton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Seccion titulo="Rubros" descripcion="Cada rubro tiene la etapa que verá el cliente por defecto.">
        {rubros ? <Rubros rubros={rubros} alCambiar={cargarRubros} /> : null}
      </Seccion>
    </div>
  );
}

