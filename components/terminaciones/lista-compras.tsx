"use client";

// Spec 013 (RF-6, CA-6.1, regla 5): la lista de compras de la obra, una sola,
// para la Arquitecta (H8). Consolida pedidos de materiales de la 009,
// elecciones del cliente (con su venta del catálogo) y compras directas, cada
// uno Por comprar, Comprado o Entregado, con filtro por estado y enlaces.
import Link from "next/link";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { ListaComprasObra } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_VENTA } from "@/lib/catalogo-estudio";
import { diaParaMostrar } from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { enlaceDeItem, type FiltroLista, filtrarLista, NOMBRE_ESTADO_COMPRA, NOMBRE_ORIGEN_LISTA, NOMBRE_VIA } from "@/lib/terminaciones";
import { useCarga } from "@/lib/use-carga";

const FILTROS: { valor: FiltroLista; texto: string }[] = [
  { valor: "TODOS", texto: "Todos" },
  { valor: "POR_COMPRAR", texto: "Por comprar" },
  { valor: "COMPRADO", texto: "Comprado" },
  { valor: "ENTREGADO", texto: "Entregado" },
];

/** Quien la usa le cambia la `key` para volver a pedirla cuando cambió algo en la página. */
export function ListaCompras({ obraId }: { obraId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<ListaComprasObra>(api.GET("/obras/{obraId}/lista-compras", { params: { path: { obraId } } })),
    [api, obraId],
  );
  const { datos, error } = useCarga(cargar);
  const [filtro, setFiltro] = useState<FiltroLista>("TODOS");

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status">Cargando…</p>;
  const { resumen } = datos;
  const items = filtrarLista(datos.items, filtro);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-tinta/70">
        {resumen.porComprar} por comprar · {resumen.comprado} comprados · {resumen.entregado} entregados
      </p>
      <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-1">
        {FILTROS.map((f) => (
          <button
            key={f.valor}
            type="button"
            aria-pressed={filtro === f.valor}
            onClick={() => setFiltro(f.valor)}
            className="etiqueta min-h-11 px-3 text-tinta/60 aria-pressed:bg-tinta aria-pressed:text-marfil"
          >
            {f.texto}
          </button>
        ))}
      </div>
      {items.length ? (
        <ul className="divide-y border-y">
          {items.map((i) => (
            <li key={`${i.origen}-${i.id}`} className="flex flex-col gap-0.5 py-2 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={enlaceDeItem(obraId, i)} className="underline underline-offset-4">
                  {i.descripcion}
                </Link>
                <span className="etiqueta" data-estado={i.estado}>
                  {NOMBRE_ESTADO_COMPRA[i.estado]}
                </span>
              </div>
              <span className="text-xs text-tinta/60">
                {NOMBRE_ORIGEN_LISTA[i.origen]}
                {i.detalle ? ` · ${i.detalle}` : ""}
                {i.via ? ` · ${NOMBRE_VIA[i.via]}` : ""}
                {i.fecha ? ` · ${diaParaMostrar(i.fecha.slice(0, 10))}` : ""}
                {i.venta ? ` · Venta ${montoParaMostrar(i.venta.total)} (${NOMBRE_ESTADO_VENTA[i.venta.estado].toLowerCase()})` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EstadoVacio
          compacto
          titulo={datos.items.length ? "No hay compras en ese estado" : "La lista de compras está vacía"}
          pista="Suma los pedidos de materiales aprobados, las elecciones del cliente y sus compras directas."
        />
      )}
    </div>
  );
}
