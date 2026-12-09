"use client";

import { type DragEvent, type FormEvent, useState } from "react";
import { BuscadorItems } from "@/components/presupuestos/buscador-items";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Seccion } from "@/components/ui/seccion";
import { pedir } from "@/lib/api/errores";
import type { AmbientePresupuestoVista, ItemPresupuestoVista } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import {
  aCentavos,
  aDecimalApi,
  cantidadParaMostrar,
  deCentavos,
  montoParaMostrar,
  mover,
  moverItem,
  type Orden,
  porcentajeParaMostrar,
  UNIDADES,
} from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useEditor } from "./contexto";

const ordenDe = (ambientes: AmbientePresupuestoVista[]): Orden => ambientes.map((a) => ({ id: a.id, items: a.items.map((i) => i.id) }));

/** RF-6: ambientes con ítems del catálogo o libres; reordenables (CA-6.4). */
export function Ambientes() {
  const { api } = useSesion();
  const { p, editable, ejecutar } = useEditor();
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [arrastrado, setArrastrado] = useState<string | null>(null);

  const ordenar = async (orden: Orden) =>
    setError(await ejecutar(() => pedir(api.PUT("/presupuestos/{id}/orden", { params: { path: { id: p.id } }, body: { ambientes: orden } }))));

  async function agregarAmbiente(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    const r = await ejecutar(() =>
      pedir(api.POST("/presupuestos/{id}/ambientes", { params: { path: { id: p.id } }, body: { id: nuevoId(), nombre: nombre.trim() } })),
    );
    setError(r);
    if (!r) setNombre("");
  }

  /** Soltar sobre un ítem lo pone en su lugar; sobre el ambiente, al final. */
  function soltar(e: DragEvent, ambienteId: string, indice: number) {
    e.preventDefault();
    e.stopPropagation();
    const itemId = arrastrado ?? e.dataTransfer.getData("text/plain");
    setArrastrado(null);
    if (!itemId) return;
    const orden = ordenDe(p.ambientes);
    const nuevo = moverItem(orden, itemId, ambienteId, indice);
    if (nuevo !== orden) void ordenar(nuevo);
  }

  return (
    <Seccion titulo="Ambientes e ítems" descripcion={editable ? "Arrastrá los ítems para reordenarlos o pasarlos a otro ambiente." : undefined}>
      <Aviso>{error}</Aviso>
      {p.ambientes.length === 0 ? (
        <EstadoVacio compacto titulo="Todavía no hay ambientes" pista="Agregá un ambiente (Baño, Cocina…) y después sus ítems." />
      ) : null}
      {p.ambientes.map((a, n) => (
        <Ambiente
          key={a.id}
          ambiente={a}
          indice={n}
          arrastrado={arrastrado}
          alArrastrar={setArrastrado}
          alSoltar={soltar}
          alMover={(desde, hasta) => void ordenar(mover(ordenDe(p.ambientes), desde, hasta))}
          alMoverItem={(itemId, destino, indice) => {
            const orden = ordenDe(p.ambientes);
            const nuevo = moverItem(orden, itemId, destino, indice);
            if (nuevo !== orden) void ordenar(nuevo);
          }}
          alError={setError}
        />
      ))}
      {editable ? (
        <form onSubmit={agregarAmbiente} className="flex flex-wrap items-end gap-3" aria-label="Agregar un ambiente">
          <Campo etiqueta="Nuevo ambiente" placeholder="Baño" value={nombre} maxLength={100} onChange={(e) => setNombre(e.target.value)} />
          <Boton type="submit" variante="secundario" disabled={!nombre.trim()}>
            Agregar ambiente
          </Boton>
        </form>
      ) : null}
    </Seccion>
  );
}

function Ambiente({
  ambiente: a,
  indice,
  arrastrado,
  alArrastrar,
  alSoltar,
  alMover,
  alMoverItem,
  alError,
}: {
  ambiente: AmbientePresupuestoVista;
  indice: number;
  arrastrado: string | null;
  alArrastrar: (id: string | null) => void;
  alSoltar: (e: DragEvent, ambienteId: string, indice: number) => void;
  alMover: (desde: number, hasta: number) => void;
  alMoverItem: (itemId: string, destino: string, indice: number) => void;
  alError: (e: string | null) => void;
}) {
  const { api } = useSesion();
  const { p, rubros, editable, ejecutar } = useEditor();
  const [libre, setLibre] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const totales = p.totales.porAmbiente.find((x) => x.id === a.id);
  const m = (v: string | null | undefined) => montoParaMostrar(v, p.moneda);

  const agregarDelCatalogo = async (itemCatalogoId: string) =>
    alError(
      await ejecutar(() =>
        pedir(
          api.POST("/presupuestos/{id}/ambientes/{ambienteId}/items", {
            params: { path: { id: p.id, ambienteId: a.id } },
            body: { id: nuevoId(), itemCatalogoId, cantidad: "1" },
          }),
        ),
      ),
    );

  const borrar = async () => {
    if (!confirm(`¿Borrar el ambiente «${a.nombre}» y sus ítems?`)) return;
    alError(await ejecutar(() => pedir(api.DELETE("/presupuestos/{id}/ambientes/{ambienteId}", { params: { path: { id: p.id, ambienteId: a.id } } }))));
  };

  return (
    <section
      aria-label={`Ambiente ${a.nombre}`}
      className={`flex flex-col gap-3 border p-4 ${arrastrado ? "border-dashed" : ""}`}
      onDragOver={(e) => editable && arrastrado && e.preventDefault()}
      onDrop={(e) => editable && alSoltar(e, a.id, a.items.length)}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-xl">{a.nombre}</h3>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="tabular-nums">Subtotal {m(a.subtotal)}</span>
          {totales ? (
            <span className="tabular-nums text-tinta/60">
              Margen {m(totales.margen)} · {porcentajeParaMostrar(totales.margenPct)}
            </span>
          ) : null}
          {editable ? (
            <>
              <Boton variante="texto" disabled={indice === 0} onClick={() => alMover(indice, indice - 1)} aria-label={`Subir el ambiente ${a.nombre}`}>
                ↑
              </Boton>
              <Boton
                variante="texto"
                disabled={indice === p.ambientes.length - 1}
                onClick={() => alMover(indice, indice + 1)}
                aria-label={`Bajar el ambiente ${a.nombre}`}
              >
                ↓
              </Boton>
              <Boton variante="texto" onClick={() => void borrar()} aria-label={`Borrar el ambiente ${a.nombre}`}>
                Borrar
              </Boton>
            </>
          ) : null}
        </div>
      </header>

      {a.items.length ? (
        <ul aria-label={`Ítems de ${a.nombre}`} className="divide-y border-y text-sm">
          {a.items.map((i, n) =>
            editando === i.id ? (
              <li key={i.id} className="py-3">
                <FormularioItem
                  ambienteId={a.id}
                  item={i}
                  alTerminar={(error) => {
                    alError(error);
                    if (!error) setEditando(null);
                  }}
                  alCancelar={() => setEditando(null)}
                />
              </li>
            ) : (
              <li
                key={i.id}
                draggable={editable}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", i.id);
                  e.dataTransfer.effectAllowed = "move";
                  alArrastrar(i.id);
                }}
                onDragEnd={() => alArrastrar(null)}
                onDragOver={(e) => editable && arrastrado && e.preventDefault()}
                onDrop={(e) => editable && alSoltar(e, a.id, n)}
                className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[1.5rem_1fr_7rem_8rem_8rem_auto] ${
                  arrastrado === i.id ? "opacity-40" : ""
                } ${editable ? "cursor-grab" : ""}`}
              >
                <span aria-hidden className="hidden text-tinta/30 sm:block">
                  {editable ? "⠿" : ""}
                </span>
                <span>
                  {i.descripcion}
                  {i.matACargoCliente ? <span className="block text-xs text-tinta/55">Materiales a cargo del cliente</span> : null}
                  {i.itemCatalogoId ? null : <span className="block text-xs text-tinta/55">Ítem libre</span>}
                </span>
                <span className="tabular-nums text-tinta/70">
                  {cantidadParaMostrar(i.cantidad)} {i.unidad}
                </span>
                <span className="tabular-nums text-tinta/70" title="Precio unitario">
                  {m(deCentavos(aCentavos(i.precioMo) + aCentavos(i.precioMat)))}
                </span>
                <span className="text-right tabular-nums">{m(i.precio)}</span>
                <span className="col-span-2 flex justify-end gap-2 sm:col-span-1">
                  {editable ? (
                    <>
                      <Boton
                        variante="texto"
                        disabled={n === 0}
                        onClick={() => alMoverItem(i.id, a.id, n - 1)}
                        aria-label={`Subir ${i.descripcion}`}
                      >
                        ↑
                      </Boton>
                      <Boton
                        variante="texto"
                        disabled={n === a.items.length - 1}
                        onClick={() => alMoverItem(i.id, a.id, n + 1)}
                        aria-label={`Bajar ${i.descripcion}`}
                      >
                        ↓
                      </Boton>
                      <Boton variante="texto" onClick={() => setEditando(i.id)} aria-label={`Editar ${i.descripcion}`}>
                        Editar
                      </Boton>
                    </>
                  ) : null}
                </span>
              </li>
            ),
          )}
        </ul>
      ) : null}

      {editable ? (
        libre ? (
          <FormularioItem
            ambienteId={a.id}
            item={null}
            alTerminar={(error) => {
              alError(error);
              if (!error) setLibre(false);
            }}
            alCancelar={() => setLibre(false)}
          />
        ) : (
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto]">
            <BuscadorItems rubros={rubros} alElegir={(i) => void agregarDelCatalogo(i.id)} />
            <Boton variante="secundario" onClick={() => setLibre(true)}>
              Ítem libre
            </Boton>
          </div>
        )
      ) : null}
    </section>
  );
}

const MONTOS = [
  { campo: "costoMo", etiqueta: "Costo MO" },
  { campo: "precioMo", etiqueta: "Precio MO" },
  { campo: "costoMat", etiqueta: "Costo mat." },
  { campo: "precioMat", etiqueta: "Precio mat." },
] as const;

/** CA-6.1 a CA-6.3: ajustar un ítem solo para este presupuesto, o cargar uno libre. */
function FormularioItem({
  ambienteId,
  item,
  alTerminar,
  alCancelar,
}: {
  ambienteId: string;
  item: ItemPresupuestoVista | null;
  alTerminar: (error: string | null) => void;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const { p, rubros, ejecutar } = useEditor();
  const coma = (v: string | null | undefined) => (v ?? "").replace(".", ",");
  const [d, setD] = useState({
    descripcion: item?.descripcion ?? "",
    unidad: item?.unidad ?? "m²",
    rubroId: item?.rubroId ?? rubros[0]?.id ?? "",
    cantidad: item ? cantidadParaMostrar(item.cantidad) : "1",
    costoMo: coma(item?.costoMo),
    precioMo: coma(item?.precioMo),
    costoMat: coma(item?.costoMat),
    precioMat: coma(item?.precioMat),
    matACargoCliente: item?.matACargoCliente ?? false,
    guardarEnCatalogo: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const cantidad = aDecimalApi(d.cantidad, 3);
    const montos = Object.fromEntries(MONTOS.map(({ campo }) => [campo, aDecimalApi(d[campo] || "0")]));
    if (!cantidad || Object.values(montos).some((v) => !v)) return setError("Revisá la cantidad y los montos.");
    if (!d.descripcion.trim()) return setError("La descripción es obligatoria.");
    const valores = {
      descripcion: d.descripcion.trim(),
      unidad: d.unidad.trim(),
      rubroId: d.rubroId,
      cantidad,
      ...(montos as Record<(typeof MONTOS)[number]["campo"], string>),
      matACargoCliente: d.matACargoCliente,
    };
    setGuardando(true);
    const r = await ejecutar(() =>
      item
        ? pedir(api.PATCH("/presupuestos/{id}/items/{itemId}", { params: { path: { id: p.id, itemId: item.id } }, body: valores }))
        : pedir(
            api.POST("/presupuestos/{id}/ambientes/{ambienteId}/items", {
              params: { path: { id: p.id, ambienteId } },
              body: { ...valores, id: nuevoId(), guardarEnCatalogo: d.guardarEnCatalogo },
            }),
          ),
    );
    setGuardando(false);
    setError(r);
    alTerminar(r);
  }

  async function borrar() {
    if (!item || !confirm(`¿Quitar «${item.descripcion}»?`)) return;
    alTerminar(await ejecutar(() => pedir(api.DELETE("/presupuestos/{id}/items/{itemId}", { params: { path: { id: p.id, itemId: item.id } } }))));
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" aria-label={item ? `Editar ${item.descripcion}` : "Ítem libre"}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem_6rem_6rem]">
        <Campo etiqueta="Descripción" value={d.descripcion} maxLength={300} required onChange={(e) => setD({ ...d, descripcion: e.target.value })} />
        <Selector
          etiqueta="Rubro"
          value={d.rubroId}
          onChange={(e) => setD({ ...d, rubroId: e.target.value })}
          opciones={rubros.map((r) => ({ valor: r.id, texto: r.nombre }))}
        />
        <Campo etiqueta="Unidad" value={d.unidad} list="unidades-item" maxLength={20} onChange={(e) => setD({ ...d, unidad: e.target.value })} />
        <datalist id="unidades-item">
          {UNIDADES.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <Campo etiqueta="Cantidad" inputMode="decimal" value={d.cantidad} onChange={(e) => setD({ ...d, cantidad: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {MONTOS.map(({ campo, etiqueta }) => (
          <Campo
            key={campo}
            etiqueta={etiqueta}
            inputMode="decimal"
            value={d[campo]}
            disabled={d.matACargoCliente && campo.endsWith("Mat")}
            onChange={(e) => setD({ ...d, [campo]: e.target.value })}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-6">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5"
            checked={d.matACargoCliente}
            onChange={(e) => setD({ ...d, matACargoCliente: e.target.checked })}
          />
          Materiales a cargo del cliente
        </label>
        {item ? null : (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-5"
              checked={d.guardarEnCatalogo}
              onChange={(e) => setD({ ...d, guardarEnCatalogo: e.target.checked })}
            />
            Guardarlo también en el catálogo
          </label>
        )}
      </div>
      <Aviso>{error}</Aviso>
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" cargando={guardando}>
          {item ? "Guardar ítem" : "Agregar ítem"}
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
        {item ? (
          <Boton type="button" variante="texto" onClick={() => void borrar()}>
            Quitar del presupuesto
          </Boton>
        ) : null}
      </div>
    </form>
  );
}
