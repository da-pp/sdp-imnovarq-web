"use client";

// Spec 013 en el panel de cobros (plan §6.10, CA-4.2, CA-4.3, regla 4): las
// ventas del catálogo del estudio se cobran aparte de las cuotas y de la cuenta
// del cliente. Administración valida o rechaza los comprobantes y registra
// pagos en efectivo; la lista de ventas trae total, costo y margen para el
// contador (el resumen suma solo las cobradas). La Arquitecta la ve en lectura.
import Link from "next/link";
import { useCallback, useState } from "react";
import { PagoManualVenta, RevisarPagoVenta } from "@/components/catalogo-estudio/ventas";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { PagoVentaParaRevisar, VentasCatalogoEstudio } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_VENTA } from "@/lib/catalogo-estudio";
import { diaParaMostrar } from "@/lib/cobros";
import { cantidadParaMostrar, montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Datos = { pagos: PagoVentaParaRevisar[]; ventas: VentasCatalogoEstudio };

export function VentasDelCatalogo({ gestiona }: { gestiona: boolean }) {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<Datos> => {
    const [pagos, ventas] = await Promise.all([
      gestiona
        ? pedir<PagoVentaParaRevisar[]>(api.GET("/catalogo-estudio/pagos", { params: { query: { estado: "SUBIDO" } } }))
        : Promise.resolve([]),
      pedir<VentasCatalogoEstudio>(api.GET("/catalogo-estudio/ventas", { params: { query: {} } })),
    ]);
    return { pagos, ventas };
  }, [api, gestiona]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pagando, setPagando] = useState<string | null>(null);

  async function hecho(texto: string) {
    setPagando(null);
    setAviso(texto);
    await recargar();
  }

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const { ventas, resumen } = datos.ventas;

  return (
    <div className="flex flex-col gap-8">
      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}

      {gestiona ? (
        <section aria-label="Comprobantes de ventas del catálogo" className="flex flex-col gap-4">
          <h2 className="text-2xl">Comprobantes por validar</h2>
          {datos.pagos.length ? (
            datos.pagos.map((p) => <RevisarPagoVenta key={p.pago.id} item={p} alTerminar={hecho} />)
          ) : (
            <EstadoVacio compacto titulo="No hay comprobantes de ventas por validar" pista="Cuando un cliente pague un producto del catálogo, aparece acá." />
          )}
        </section>
      ) : null}

      <section aria-label="Ventas cobradas" className="flex flex-col gap-2">
        <h2 className="text-2xl">Cobradas</h2>
        <dl className="grid max-w-md grid-cols-2 gap-x-4 gap-y-1 border p-4 text-sm">
          <dt className="text-tinta/60">Total</dt>
          <dd className="text-right tabular-nums">{montoParaMostrar(resumen.total)}</dd>
          <dt className="text-tinta/60">Costo</dt>
          <dd className="text-right tabular-nums">{montoParaMostrar(resumen.costo)}</dd>
          <dt className="text-tinta/60">Margen</dt>
          <dd className="text-right tabular-nums">{montoParaMostrar(resumen.margen)}</dd>
        </dl>
      </section>

      <section aria-label="Ventas del catálogo" className="flex flex-col gap-4">
        <h2 className="text-2xl">Ventas</h2>
        {ventas.length ? (
          <ul className="flex flex-col gap-3">
            {ventas.map((v) => (
              <li key={v.id} aria-label={`Venta de ${v.lineas[0]?.descripcion ?? "producto"} · ${v.obra.nombre}`} className="flex flex-col gap-2 border p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/obras/${v.obra.id}`} className="text-lg underline underline-offset-4">
                    {v.obra.nombre}
                  </Link>
                  <span className="etiqueta text-tinta/60" data-estado={v.estado}>
                    {NOMBRE_ESTADO_VENTA[v.estado]}
                  </span>
                </div>
                <p className="text-sm text-tinta/70">
                  {v.cliente.nombre} · {diaParaMostrar(v.creadaEn.slice(0, 10))}
                </p>
                <ul className="text-sm">
                  {v.lineas.map((l, i) => (
                    <li key={i}>
                      {cantidadParaMostrar(l.cantidad)} × {l.descripcion} a {montoParaMostrar(l.precioUnitario)} (costo {montoParaMostrar(l.costoUnitario)})
                    </li>
                  ))}
                </ul>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-tinta/60">Total</dt>
                    <dd className="tabular-nums">{montoParaMostrar(v.total)}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta/60">Costo</dt>
                    <dd className="tabular-nums">{montoParaMostrar(v.costo)}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta/60">Margen</dt>
                    <dd className="tabular-nums">{montoParaMostrar(v.margen)}</dd>
                  </div>
                </dl>
                {v.recibo ? <p className="text-sm">Recibo {v.recibo}</p> : null}
                {gestiona && v.estado === "POR_COBRAR" ? (
                  pagando === v.id ? (
                    <PagoManualVenta ventaId={v.id} obraId={v.obra.id} total={v.total} alCancelar={() => setPagando(null)} alRegistrar={hecho} />
                  ) : (
                    <Boton variante="secundario" className="self-start" onClick={() => setPagando(v.id)}>
                      Registrar pago
                    </Boton>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EstadoVacio compacto titulo="Todavía no hay ventas del catálogo" pista="Se generan cuando un cliente elige un producto del catálogo en una selección de terminaciones." />
        )}
      </section>
    </div>
  );
}
