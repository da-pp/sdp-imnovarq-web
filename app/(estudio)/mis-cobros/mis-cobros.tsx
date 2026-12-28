"use client";

// Spec 010 RF-10 (CA-10.1): lo que el contratista cobró y lo que le falta, por
// tarea, con sus anticipos y pagos y la descarga de los comprobantes. La API
// solo manda lo suyo.
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { MisCobros as DatosMisCobros } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { NOMBRE_MEDIO, totalesMisCobros } from "@/lib/pagos-contratistas";
import { montoParaMostrar } from "@/lib/presupuestos";
import { NOMBRE_ESTADO_TAREA } from "@/lib/tareas";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const TH = "etiqueta py-1 font-normal text-tinta/60";
const estado = (e: string) => NOMBRE_ESTADO_TAREA[e as keyof typeof NOMBRE_ESTADO_TAREA] ?? e;

export function MisCobros() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<DatosMisCobros>(api.GET("/mis-cobros")), [api]);
  const { datos, error, cargando } = useCarga(cargar);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const descargar = (pedido: Parameters<typeof abrirArchivo>[0]) => void abrirArchivo(pedido).catch((e) => setErrorArchivo(mensajeDeError(e)));
  const totales = totalesMisCobros(datos?.tareas ?? []);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="font-serif text-4xl">Mis cobros</h1>
        <p className="text-sm text-tinta/70">Lo aprobado de tus tareas, los anticipos, lo que ya cobraste y lo que te falta cobrar.</p>
      </header>
      {error ? <Aviso>{error}</Aviso> : null}
      {errorArchivo ? <Aviso>{errorArchivo}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}

      {datos ? (
        <section aria-label="Por tarea" className="flex flex-col gap-2">
          <h2 className="font-serif text-2xl">Por tarea</h2>
          {!datos.tareas.length ? (
            <EstadoVacio titulo="Todavía no hay tareas aprobadas" pista="Cuando la Arquitecta apruebe una tarea tuya, aparece acá." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left">
                    <th className={TH}>Tarea</th>
                    <th className={`${TH} text-right`}>Aprobado</th>
                    <th className={`${TH} text-right`}>Anticipos</th>
                    <th className={`${TH} text-right`}>Pagado</th>
                    <th className={`${TH} text-right`}>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.tareas.map((t) => (
                    <tr key={t.tareaId} className="border-t align-top">
                      <td className="py-2">
                        {t.titulo}
                        <span className="block text-xs text-tinta/60">
                          {t.obra.nombre} · {estado(t.estado)}
                        </span>
                      </td>
                      <td className="py-2 text-right tabular-nums">{montoParaMostrar(t.aprobado)}</td>
                      <td className="py-2 text-right tabular-nums">{montoParaMostrar(t.anticipos)}</td>
                      <td className="py-2 text-right tabular-nums">{montoParaMostrar(t.pagado)}</td>
                      <td className="py-2 text-right font-medium tabular-nums">{montoParaMostrar(t.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 font-medium">
                    <td className="py-2">Total</td>
                    <td className="py-2 text-right tabular-nums">{montoParaMostrar(totales.aprobado)}</td>
                    <td className="py-2 text-right tabular-nums">{montoParaMostrar(totales.anticipos)}</td>
                    <td className="py-2 text-right tabular-nums">{montoParaMostrar(totales.pagado)}</td>
                    <td className="py-2 text-right tabular-nums">{montoParaMostrar(totales.saldo)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {datos?.anticipos.length ? (
        <section aria-label="Anticipos" className="flex flex-col gap-2">
          <h2 className="font-serif text-2xl">Anticipos</h2>
          <ul className="flex flex-col">
            {datos.anticipos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm">
                <span>
                  {diaParaMostrar(a.fecha)} · {a.tarea ? a.tarea.titulo : a.obra.nombre}
                  <span className="block text-xs text-tinta/60">
                    {a.tarea ? `${a.obra.nombre} · ` : ""}
                    {NOMBRE_MEDIO[a.medio]} · {montoParaMostrar(a.monto)} · Queda por descontar {montoParaMostrar(a.saldo)}
                  </span>
                </span>
                {a.tieneComprobante ? (
                  <Boton
                    variante="texto"
                    onClick={() => descargar(() => api.GET("/anticipos/{id}/comprobante", { params: { path: { id: a.id } }, parseAs: "blob" }))}
                  >
                    Comprobante
                  </Boton>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {datos?.pagos.length ? (
        <section aria-label="Pagos" className="flex flex-col gap-2">
          <h2 className="font-serif text-2xl">Pagos</h2>
          <ul className="flex flex-col">
            {datos.pagos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm">
                <span>
                  {diaParaMostrar(p.fecha)} · {montoParaMostrar(p.monto)}
                  <span className="block text-xs text-tinta/60">
                    {NOMBRE_MEDIO[p.medio]} · {p.tareaIds.length} {p.tareaIds.length === 1 ? "tarea" : "tareas"} por {montoParaMostrar(p.totalTareas)}
                    {p.totalDescontado !== "0.00" ? ` · Anticipos descontados ${montoParaMostrar(p.totalDescontado)}` : ""}
                  </span>
                </span>
                {p.tieneComprobante ? (
                  <Boton
                    variante="texto"
                    onClick={() =>
                      descargar(() => api.GET("/pagos-contratistas/{id}/comprobante", { params: { path: { id: p.id } }, parseAs: "blob" }))
                    }
                  >
                    Comprobante
                  </Boton>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
