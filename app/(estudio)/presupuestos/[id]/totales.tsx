"use client";

import { Seccion } from "@/components/ui/seccion";
import { montoParaMostrar, porcentajeParaMostrar } from "@/lib/presupuestos";
import { useEditor } from "./contexto";

/** CA-8.1 a CA-8.5 y CA-9.1: renglones de cierre y margen (solo esta vista lo ve). */
export function Totales() {
  const { p, rubros } = useEditor();
  const t = p.totales;
  const m = (v: string | null | undefined) => montoParaMostrar(v, p.moneda);
  const nombreRubro = (id: string | null) => rubros.find((r) => r.id === id)?.nombre ?? "Sin rubro";

  return (
    <Seccion titulo="Totales y margen">
      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
        <dl aria-label="Totales" className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
          <dt className="text-tinta/60">Subtotal</dt>
          <dd className="text-right tabular-nums">{m(t.subtotal)}</dd>
          <dt className="text-tinta/60">Imprevistos ({porcentajeParaMostrar(p.pctImprevistos)})</dt>
          <dd className="text-right tabular-nums">{m(t.imprevistos)}</dd>
          {t.iva != null ? (
            <>
              <dt className="text-tinta/60">IVA</dt>
              <dd className="text-right tabular-nums">{m(t.iva)}</dd>
            </>
          ) : null}
          <dt className="border-t pt-2 text-base">Total</dt>
          <dd className="border-t pt-2 text-right text-base tabular-nums" data-testid="total">
            {m(t.total)}
          </dd>
          {t.totalAceptado != null && t.totalAceptado !== t.total ? (
            <>
              <dt className="text-tinta/60">Total aceptado</dt>
              <dd className="text-right tabular-nums">{m(t.totalAceptado)}</dd>
            </>
          ) : null}
        </dl>
        <dl aria-label="Margen" className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
          <dt className="text-tinta/60">Costo</dt>
          <dd className="text-right tabular-nums">{m(t.costo)}</dd>
          <dt className="text-tinta/60">Margen</dt>
          <dd className="text-right tabular-nums" data-testid="margen">
            {m(t.margen)} · {porcentajeParaMostrar(t.margenPct)}
          </dd>
        </dl>
      </div>
      {p.tipo === "OBRA" && t.porRubro.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-sm">
            <caption className="etiqueta pb-2 text-left text-tinta/60">Por rubro</caption>
            <thead>
              <tr className="etiqueta border-b text-left text-tinta/55">
                <th className="py-2 font-normal">Rubro</th>
                <th className="py-2 text-right font-normal">Precio</th>
                <th className="py-2 text-right font-normal">Costo</th>
                <th className="py-2 text-right font-normal">Margen</th>
              </tr>
            </thead>
            <tbody>
              {t.porRubro.map((r) => (
                <tr key={r.rubroId ?? "sin"} className="border-b">
                  <td className="py-2">{nombreRubro(r.rubroId)}</td>
                  <td className="py-2 text-right tabular-nums">{m(r.precio)}</td>
                  <td className="py-2 text-right tabular-nums">{m(r.costo)}</td>
                  <td className="py-2 text-right tabular-nums">
                    {m(r.margen)} · {porcentajeParaMostrar(r.margenPct)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Seccion>
  );
}
