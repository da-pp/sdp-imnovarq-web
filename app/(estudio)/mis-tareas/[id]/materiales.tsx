"use client";

// Spec 009 (RF-1, RF-4): materiales de la tarea del contratista, pensado para
// el celular. Pedidos con su estado, "Pedir más", entregas y recepción.
import { useCallback, useState } from "react";
import { Recibir, TarjetaEntrega } from "@/components/materiales/entrega";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { PedidoMaterial, SugerenciaMaterial } from "@/lib/api/tipos";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import { type Entrega, NOMBRE_ESTADO_PEDIDO } from "@/lib/materiales";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export type PedidoNuevo = { id: string; material: string; cantidad: string; unidad: string; fechaNecesaria: string; nota: string };

const CANTIDAD = /^\d{1,9}([.,]\d{1,3})?$/;

export const pedidoVacio = (): PedidoNuevo => ({
  id: crypto.randomUUID(),
  material: "",
  cantidad: "",
  unidad: "",
  fechaNecesaria: hoyIso(),
  nota: "",
});

export const pedidosValidos = (ps: PedidoNuevo[]) =>
  ps.every((p) => p.material.trim() && CANTIDAD.test(p.cantidad.trim()) && Number(p.cantidad.replace(",", ".")) > 0 && p.fechaNecesaria);

/** Cuerpo de cada pedido para la API (el id lo pone el cliente: reintentar no duplica). */
export const cuerpoPedidos = (ps: PedidoNuevo[]) =>
  ps.map((p) => ({
    id: p.id,
    material: p.material.trim(),
    cantidad: p.cantidad.trim().replace(",", "."),
    ...(p.unidad.trim() ? { unidad: p.unidad.trim() } : {}),
    ...(p.nota.trim() ? { nota: p.nota.trim() } : {}),
    fechaNecesaria: p.fechaNecesaria,
  }));

/** Campos de los pedidos con sugerencias de los ítems de la tarea (CA-1.1). */
export function FormPedidos({
  pedidos,
  setPedidos,
  sugerencias,
}: {
  pedidos: PedidoNuevo[];
  setPedidos: (f: (ps: PedidoNuevo[]) => PedidoNuevo[]) => void;
  sugerencias: SugerenciaMaterial[];
}) {
  const cambiar = (i: number, c: Partial<PedidoNuevo>) => setPedidos((ps) => ps.map((p, k) => (k === i ? { ...p, ...c } : p)));
  return (
    <>
      <datalist id="sugerencias-material">
        {sugerencias.map((s) => (
          <option key={`${s.material}|${s.unidad}`} value={s.material} />
        ))}
      </datalist>
      {pedidos.map((p, i) => (
        <fieldset key={p.id} className="flex flex-col gap-2 border-b pb-3">
          <legend className="etiqueta text-tinta/60">Material {i + 1}</legend>
          <Campo
            etiqueta="Qué"
            list="sugerencias-material"
            value={p.material}
            onChange={(e) => {
              const s = sugerencias.find((x) => x.material === e.target.value);
              cambiar(i, { material: e.target.value, ...(s && !p.unidad ? { unidad: s.unidad } : {}) });
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Cantidad" inputMode="decimal" value={p.cantidad} onChange={(e) => cambiar(i, { cantidad: e.target.value })} />
            <Campo etiqueta="Unidad" value={p.unidad} onChange={(e) => cambiar(i, { unidad: e.target.value })} />
          </div>
          <Campo etiqueta="Lo necesito el" type="date" value={p.fechaNecesaria} onChange={(e) => cambiar(i, { fechaNecesaria: e.target.value })} />
          <Campo etiqueta="Nota (opcional)" placeholder="Color, marca, medida" value={p.nota} onChange={(e) => cambiar(i, { nota: e.target.value })} />
          <Boton variante="texto" className="self-start" onClick={() => setPedidos((ps) => ps.filter((_, k) => k !== i))}>
            Quitar
          </Boton>
        </fieldset>
      ))}
    </>
  );
}

type Datos = { pedidos: PedidoMaterial[]; entregas: Entrega[]; sugerencias: SugerenciaMaterial[] };

/** CA-1.3, CA-4.1 a 4.3: lo pedido, lo que viene y "Pedir más". */
export function MaterialesDeTarea({ tareaId, puedePedir }: { tareaId: string; puedePedir: boolean }) {
  const { api, usuario } = useSesion();
  const cargar = useCallback(async (): Promise<Datos> => {
    const [pedidos, entregas, sugerencias] = await Promise.all([
      pedir<PedidoMaterial[]>(api.GET("/mis-pedidos-material", { params: { query: { tareaId } } })),
      pedir<Entrega[]>(api.GET("/mis-entregas")),
      pedir<SugerenciaMaterial[]>(api.GET("/tareas/{id}/sugerencias-material", { params: { path: { id: tareaId } } })).catch(() => []),
    ]);
    return {
      pedidos,
      entregas: entregas.filter((e) => e.pedidos?.some((l) => l.tareaId === tareaId) || (e.receptorUsuarioId === usuario?.id && !e.pedidos?.length)),
      sugerencias,
    };
  }, [api, tareaId, usuario?.id]);
  const { datos, error, recargar } = useCarga(cargar);
  const [nuevos, setNuevos] = useState<PedidoNuevo[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  if (!datos.pedidos.length && !datos.entregas.length && !puedePedir) return null;

  async function pedirMas() {
    setEnviando(true);
    setAviso(null);
    try {
      await pedir(api.POST("/tareas/{id}/pedidos-material", { params: { path: { id: tareaId } }, body: { pedidos: cuerpoPedidos(nuevos) } }));
      setNuevos([]);
      await recargar();
    } catch (e) {
      setAviso(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Materiales" className="flex flex-col gap-3">
      <h2 className="etiqueta text-tinta/60">Materiales</h2>
      {datos.pedidos.length ? (
        <ul className="flex flex-col gap-1 text-sm">
          {datos.pedidos.map((p) => (
            <li key={p.id} className="flex justify-between gap-3 border-b py-1">
              <span>
                {p.material} · {Number(p.cantidad).toLocaleString("es-AR")} {p.unidad ?? ""}
                <span className="block text-xs text-tinta/60">
                  Para el {diaParaMostrar(p.fechaNecesaria)}
                  {p.cantidadOriginal ? ` · la Arquitecta lo ajustó (pediste ${Number(p.cantidadOriginal).toLocaleString("es-AR")})` : ""}
                  {p.motivoRechazo ? ` · ${p.motivoRechazo}` : ""}
                </span>
              </span>
              <span className="etiqueta shrink-0">{NOMBRE_ESTADO_PEDIDO[p.estado]}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {datos.entregas.map((e) => (
        <TarjetaEntrega key={e.id} e={e}>
          <Recibir e={e} alCambiar={recargar} />
        </TarjetaEntrega>
      ))}
      {puedePedir ? (
        <div className="flex flex-col gap-3">
          <FormPedidos pedidos={nuevos} setPedidos={setNuevos} sugerencias={datos.sugerencias} />
          <Boton variante="secundario" onClick={() => setNuevos((ps) => [...ps, pedidoVacio()])}>
            Pedir más material
          </Boton>
          {nuevos.length ? (
            <Boton cargando={enviando} disabled={!pedidosValidos(nuevos)} onClick={pedirMas}>
              Enviar {nuevos.length === 1 ? "pedido" : `${nuevos.length} pedidos`}
            </Boton>
          ) : null}
          {aviso ? <Aviso>{aviso}</Aviso> : null}
        </div>
      ) : null}
    </section>
  );
}
