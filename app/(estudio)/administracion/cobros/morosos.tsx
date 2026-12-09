"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Moroso } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** RF-8: cuotas vencidas, con los días de atraso y el recordatorio manual. */
export function Morosos({ gestiona }: { gestiona: boolean }) {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<Moroso[]>(api.GET("/morosos", {})), [api]);
  const { datos, error, cargando } = useCarga(cargar);
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  async function recordar(m: Moroso) {
    setOcupado(m.cuota.id);
    try {
      await pedir(api.POST("/cuotas/{id}/recordar", { params: { path: { id: m.cuota.id } } }));
      setAviso({ tipo: "exito", texto: `Le recordamos a ${m.cliente.nombre} la cuota ${m.cuota.numero}.` });
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos?.length) return <EstadoVacio titulo="No hay cuotas vencidas" pista="Las cuotas vencidas sin pagar aparecen acá." />;

  return (
    <div className="flex flex-col gap-4">
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}
      <table className="w-full text-sm">
        <thead className="etiqueta text-left text-tinta/60">
          <tr>
            <th className="py-2">Cliente</th>
            <th>Presupuesto</th>
            <th>Cuota</th>
            <th className="text-right">Monto</th>
            <th>Venció</th>
            <th className="text-right">Atraso</th>
            {gestiona ? <th /> : null}
          </tr>
        </thead>
        <tbody className="divide-y border-y">
          {datos.map((m) => (
            <tr key={m.cuota.id}>
              <td className="py-2">{m.cliente.nombre}</td>
              <td>{m.presupuesto.codigo}</td>
              <td>{m.cuota.esSena ? "Seña" : `Cuota ${m.cuota.numero}`}</td>
              <td className="text-right tabular-nums">{montoParaMostrar(m.cuota.monto, m.cuota.moneda)}</td>
              <td>{diaParaMostrar(m.cuota.fechaPrevista)}</td>
              <td className="text-right tabular-nums">{m.diasDeAtraso} días</td>
              {gestiona ? (
                <td className="text-right">
                  <Boton variante="texto" cargando={ocupado === m.cuota.id} onClick={() => void recordar(m)}>
                    Recordar
                  </Boton>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
