"use client";

import { type FormEvent, useCallback, useState } from "react";
import { BuscadorItems } from "@/components/presupuestos/buscador-items";
import { EditorCuotas } from "@/components/presupuestos/editor-cuotas";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Clausula, ItemCatalogo, Plantilla, TipoPresupuesto } from "@/lib/api/tipos";
import { cuotasDeFilas, type FilaCuota, filaDeCuota, filaNueva } from "@/lib/cuotas";
import { nuevoId } from "@/lib/ids";
import { aDecimalApi, cantidadParaMostrar, NOMBRE_TIPO_PRESUPUESTO } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Datos = { plantillas: Plantilla[]; clausulas: Clausula[]; items: Map<string, ItemCatalogo> };

/** RF-3: plantillas por tipo con ambientes, ítems, cláusulas y plan tipo. */
export function Plantillas() {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<Datos> => {
    const [plantillas, clausulas, items] = await Promise.all([
      pedir<Plantilla[]>(api.GET("/plantillas")),
      pedir<Clausula[]>(api.GET("/clausulas")),
      pedir<ItemCatalogo[]>(api.GET("/items-catalogo", { params: { query: { incluirInactivos: "true" } } })),
    ]);
    return { plantillas, clausulas, items: new Map(items.map((i) => [i.id, i])) };
  }, [api]);
  const { datos, error, recargar } = useCarga(cargar);
  const [editando, setEditando] = useState<Plantilla | "nueva" | null>(null);

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  if (editando)
    return (
      <FormularioPlantilla
        datos={datos}
        plantilla={editando === "nueva" ? null : editando}
        alGuardar={async () => {
          setEditando(null);
          await recargar();
        }}
        alCancelar={() => setEditando(null)}
      />
    );

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <p className="text-sm text-tinta/60">
        Al usar una plantilla, los precios salen del catálogo de ese momento. También podés guardar un presupuesto como plantilla desde el editor.
      </p>
      {datos.plantillas.length === 0 ? (
        <EstadoVacio titulo="Todavía no hay plantillas" pista="Armá una para los trabajos que se repiten: baño, cocina, oficina…" />
      ) : (
        <ul aria-label="Plantillas" className="divide-y border-y">
          {datos.plantillas.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {p.nombre}{" "}
                <span className="text-sm text-tinta/55">
                  · {NOMBRE_TIPO_PRESUPUESTO[p.tipo]}
                  {p.tipo === "OBRA" ? ` · ${p.ambientes.length} ambientes` : ""} · {p.clausulaIds.length} cláusulas
                </span>
              </span>
              <Boton variante="texto" onClick={() => setEditando(p)} aria-label={`Editar ${p.nombre}`}>
                Editar
              </Boton>
            </li>
          ))}
        </ul>
      )}
      <Boton className="self-start" onClick={() => setEditando("nueva")}>
        Nueva plantilla
      </Boton>
    </div>
  );
}

type AmbienteEditable = { clave: string; nombre: string; items: { itemCatalogoId: string; cantidad: string }[] };

function FormularioPlantilla({
  datos,
  plantilla,
  alGuardar,
  alCancelar,
}: {
  datos: Datos;
  plantilla: Plantilla | null;
  alGuardar: () => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [id] = useState(() => nuevoId());
  const [nombre, setNombre] = useState(plantilla?.nombre ?? "");
  const [tipo, setTipo] = useState<TipoPresupuesto>(plantilla?.tipo ?? "OBRA");
  const [ambientes, setAmbientes] = useState<AmbienteEditable[]>(
    () =>
      plantilla?.ambientes.map((a) => ({
        clave: nuevoId(),
        nombre: a.nombre,
        items: a.items.map((i) => ({ itemCatalogoId: i.itemCatalogoId, cantidad: i.cantidad.replace(".", ",") })),
      })) ?? [],
  );
  const [clausulas, setClausulas] = useState<Set<string>>(new Set(plantilla?.clausulaIds ?? datos.clausulas.map((c) => c.id)));
  const [conPlan, setConPlan] = useState(Boolean(plantilla?.planTipo?.length));
  const [cuotas, setCuotas] = useState<FilaCuota[]>(plantilla?.planTipo?.map(filaDeCuota) ?? [filaNueva(0)]);
  const [erroresCuotas, setErroresCuotas] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cambiarAmbiente = (clave: string, c: Partial<AmbienteEditable>) =>
    setAmbientes(ambientes.map((a) => (a.clave === clave ? { ...a, ...c } : a)));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    let planTipo = null;
    if (conPlan) {
      const r = cuotasDeFilas(cuotas);
      if ("errores" in r) return setErroresCuotas(r.errores);
      planTipo = r.cuotas;
    }
    setErroresCuotas({});
    const listaAmbientes = [];
    for (const a of tipo === "OBRA" ? ambientes : []) {
      const items = [];
      for (const i of a.items) {
        const cantidad = aDecimalApi(i.cantidad, 3);
        if (!cantidad) return setError(`Revisá las cantidades de «${a.nombre || "sin nombre"}».`);
        items.push({ itemCatalogoId: i.itemCatalogoId, cantidad });
      }
      if (!a.nombre.trim()) return setError("Cada ambiente necesita un nombre.");
      listaAmbientes.push({ nombre: a.nombre.trim(), items });
    }
    const cuerpo = {
      nombre: nombre.trim(),
      ambientes: listaAmbientes,
      clausulaIds: datos.clausulas.filter((c) => clausulas.has(c.id)).map((c) => c.id),
      planTipo,
    };
    setGuardando(true);
    try {
      if (plantilla) await pedir(api.PATCH("/plantillas/{id}", { params: { path: { id: plantilla.id } }, body: cuerpo }));
      else await pedir(api.POST("/plantillas", { body: { ...cuerpo, tipo, id } }));
      await alGuardar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-8" aria-label={plantilla ? `Editar ${plantilla.nombre}` : "Nueva plantilla"}>
      <h2 className="text-2xl">{plantilla ? plantilla.nombre : "Nueva plantilla"}</h2>
      <div className="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-[1fr_12rem]">
        <Campo etiqueta="Nombre" value={nombre} maxLength={200} required onChange={(e) => setNombre(e.target.value)} />
        <Selector
          etiqueta="Tipo"
          value={tipo}
          disabled={Boolean(plantilla)}
          onChange={(e) => setTipo(e.target.value as TipoPresupuesto)}
          opciones={[
            { valor: "OBRA", texto: "Obra" },
            { valor: "ENCARGO", texto: "Encargo" },
          ]}
        />
      </div>

      {tipo === "OBRA" ? (
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-xl">Ambientes</legend>
          {ambientes.map((a) => (
            <div key={a.clave} className="flex flex-col gap-3 border p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <Campo
                  etiqueta="Ambiente"
                  value={a.nombre}
                  maxLength={100}
                  placeholder="Baño"
                  onChange={(e) => cambiarAmbiente(a.clave, { nombre: e.target.value })}
                />
                <Boton
                  type="button"
                  variante="texto"
                  onClick={() => setAmbientes(ambientes.filter((x) => x.clave !== a.clave))}
                  aria-label={`Quitar el ambiente ${a.nombre}`}
                >
                  Quitar ambiente
                </Boton>
              </div>
              {a.items.length ? (
                <ul className="divide-y text-sm">
                  {a.items.map((i, n) => {
                    const item = datos.items.get(i.itemCatalogoId);
                    return (
                      <li key={`${i.itemCatalogoId}-${n}`} className="flex flex-wrap items-end gap-3 py-2">
                        <span className="min-w-48 flex-1">
                          {item?.descripcion ?? "Ítem del catálogo"}
                          {item?.estado === "INACTIVO" ? <span className="etiqueta ml-2 text-tinta/50">Inactivo: se omite al usarla</span> : null}
                        </span>
                        <Campo
                          etiqueta={`Cantidad (${item?.unidad ?? ""})`}
                          inputMode="decimal"
                          className="w-28"
                          value={i.cantidad}
                          onChange={(e) =>
                            cambiarAmbiente(a.clave, {
                              items: a.items.map((x, m) => (m === n ? { ...x, cantidad: e.target.value } : x)),
                            })
                          }
                        />
                        <Boton
                          type="button"
                          variante="texto"
                          onClick={() => cambiarAmbiente(a.clave, { items: a.items.filter((_, m) => m !== n) })}
                          aria-label={`Quitar ${item?.descripcion ?? "el ítem"}`}
                        >
                          Quitar
                        </Boton>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              <BuscadorItems
                alElegir={(i) => {
                  datos.items.set(i.id, i);
                  cambiarAmbiente(a.clave, { items: [...a.items, { itemCatalogoId: i.id, cantidad: cantidadParaMostrar("1") }] });
                }}
              />
            </div>
          ))}
          <Boton
            type="button"
            variante="secundario"
            className="self-start"
            onClick={() => setAmbientes([...ambientes, { clave: nuevoId(), nombre: "", items: [] }])}
          >
            Agregar ambiente
          </Boton>
        </fieldset>
      ) : (
        <p className="text-sm text-tinta/60">Un encargo no lleva ambientes: sus partidas se cargan en cada presupuesto.</p>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xl">Cláusulas</legend>
        {datos.clausulas.map((c) => (
          <label key={c.id} className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={clausulas.has(c.id)}
              onChange={() => {
                const n = new Set(clausulas);
                if (n.has(c.id)) n.delete(c.id);
                else n.add(c.id);
                setClausulas(n);
              }}
            />
            {c.titulo}
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-xl">Plan de cuotas tipo</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5" checked={conPlan} onChange={(e) => setConPlan(e.target.checked)} />
          Incluir un plan tipo
        </label>
        {conPlan ? <EditorCuotas filas={cuotas} errores={erroresCuotas} alCambiar={setCuotas} /> : null}
      </fieldset>

      <Aviso>{error}</Aviso>
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" cargando={guardando}>
          Guardar plantilla
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
