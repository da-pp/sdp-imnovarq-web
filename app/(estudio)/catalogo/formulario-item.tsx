"use client";

import { type FormEvent, useId, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { ItemCatalogo, Rubro } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { aDecimalApi, margenDeItem, montoParaMostrar, porcentajeParaMostrar, UNIDADES } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

const MONTOS = [
  { campo: "costoMo", etiqueta: "Costo mano de obra" },
  { campo: "precioMo", etiqueta: "Precio mano de obra" },
  { campo: "costoMat", etiqueta: "Costo materiales" },
  { campo: "precioMat", etiqueta: "Precio materiales" },
] as const;

const aTexto = (v: string | null | undefined) => (v ? v.replace(".", ",") : "");

/** CA-1.1, CA-1.3: alta o edición de un ítem, con el margen calculado mientras se escribe. */
export function FormularioItem({
  rubros,
  item,
  alGuardar,
  alCancelar,
}: {
  rubros: Rubro[];
  item: ItemCatalogo | null;
  alGuardar: (i: ItemCatalogo) => void | Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const listaUnidades = useId();
  const [id] = useState(() => nuevoId());
  const [d, setD] = useState({
    rubroId: item?.rubroId ?? rubros[0]?.id ?? "",
    descripcion: item?.descripcion ?? "",
    unidad: item?.unidad ?? "m²",
    costoMo: aTexto(item?.costoMo),
    precioMo: aTexto(item?.precioMo),
    costoMat: aTexto(item?.costoMat),
    precioMat: aTexto(item?.precioMat),
    rendimiento: aTexto(item?.rendimiento),
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const margen = margenDeItem(d);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const invalidos: Record<string, string> = {};
    const montos = Object.fromEntries(
      MONTOS.map(({ campo }) => {
        const v = aDecimalApi(d[campo] || "0");
        if (v == null) invalidos[campo] = "Ingresá un monto, por ejemplo 1.250,50";
        return [campo, v ?? "0.00"];
      }),
    ) as Record<(typeof MONTOS)[number]["campo"], string>;
    const rendimiento = aDecimalApi(d.rendimiento, 3);
    if (rendimiento === undefined) invalidos.rendimiento = "Ingresá una cantidad, por ejemplo 12,5";
    if (!d.descripcion.trim()) invalidos.descripcion = "La descripción es obligatoria";
    setErrores(invalidos);
    if (Object.keys(invalidos).length) return;

    const cuerpo = {
      rubroId: d.rubroId,
      descripcion: d.descripcion.trim(),
      unidad: d.unidad.trim(),
      ...montos,
      rendimiento: rendimiento ?? null,
    };
    setGuardando(true);
    setError(null);
    try {
      const guardado = item
        ? await pedir<ItemCatalogo>(api.PATCH("/items-catalogo/{id}", { params: { path: { id: item.id } }, body: cuerpo }))
        : await pedir<ItemCatalogo>(api.POST("/items-catalogo", { body: { ...cuerpo, id } }));
      await alGuardar(guardado);
    } catch (e) {
      setError(mensajeDeError(e));
      setErrores(erroresPorCampo(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-5 border p-4 sm:p-6" aria-label={item ? "Editar ítem" : "Nuevo ítem"}>
      <h3 className="text-xl">{item ? "Editar ítem" : "Nuevo ítem"}</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_14rem_8rem]">
        <Campo
          etiqueta="Descripción"
          value={d.descripcion}
          maxLength={300}
          required
          error={errores.descripcion}
          onChange={(e) => setD({ ...d, descripcion: e.target.value })}
        />
        <Selector
          etiqueta="Rubro"
          value={d.rubroId}
          onChange={(e) => setD({ ...d, rubroId: e.target.value })}
          opciones={rubros.map((r) => ({ valor: r.id, texto: r.nombre }))}
        />
        <Campo
          etiqueta="Unidad"
          value={d.unidad}
          list={listaUnidades}
          maxLength={20}
          required
          onChange={(e) => setD({ ...d, unidad: e.target.value })}
        />
        <datalist id={listaUnidades}>
          {UNIDADES.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {MONTOS.map(({ campo, etiqueta }) => (
          <Campo
            key={campo}
            etiqueta={etiqueta}
            inputMode="decimal"
            value={d[campo]}
            error={errores[campo]}
            onChange={(e) => setD({ ...d, [campo]: e.target.value })}
          />
        ))}
        <Campo
          etiqueta="Rendimiento por jornada"
          inputMode="decimal"
          value={d.rendimiento}
          error={errores.rendimiento}
          ayuda="Opcional; lo usa el cronograma"
          onChange={(e) => setD({ ...d, rendimiento: e.target.value })}
        />
      </div>
      <p aria-live="polite" className="text-sm">
        Margen:{" "}
        <strong className="font-normal tabular-nums">
          {margen ? `${montoParaMostrar(margen.margen)} · ${porcentajeParaMostrar(margen.margenPct)}` : "—"}
        </strong>
      </p>
      <Aviso>{error}</Aviso>
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" cargando={guardando}>
          Guardar
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
