"use client";

import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CuotaDeCuenta, Moneda, PagoRegistrado } from "@/lib/api/tipos";
import { archivoDeComprobanteInvalido, hoyIso, montoEditable, validarMontoPositivo } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";

/** RF-4: pago en efectivo o por una transferencia sin comprobante del cliente; el adjunto es obligatorio. */
export function PagoManual({
  cuota,
  moneda,
  alCerrar,
  alRegistrar,
}: {
  cuota: CuotaDeCuenta;
  moneda: Moneda;
  alCerrar: () => void;
  alRegistrar: (numeroRecibo: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [medio, setMedio] = useState<"EFECTIVO" | "TRANSFERENCIA">("EFECTIVO");
  const [monto, setMonto] = useState(() => montoEditable(cuota.monto));
  const [fecha, setFecha] = useState(hoyIso);
  const [adjunto, setAdjunto] = useState<File | null>(null);
  const [errores, setErrores] = useState<{ monto?: string; adjunto?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function registrar() {
    const m = validarMontoPositivo(monto);
    const errorAdjunto = adjunto ? archivoDeComprobanteInvalido(adjunto) : "Adjuntá el respaldo (foto del recibo firmado o de la transferencia).";
    setErrores({ monto: "error" in m ? m.error : undefined, adjunto: errorAdjunto ?? undefined });
    if ("error" in m || errorAdjunto || !adjunto) return;
    const formulario = new FormData();
    formulario.append("id", id);
    formulario.append("cuotaId", cuota.id);
    formulario.append("monto", m.monto);
    formulario.append("moneda", moneda);
    formulario.append("medio", medio);
    formulario.append("fechaAcreditacion", fecha);
    formulario.append("adjunto", adjunto);
    setOcupado(true);
    setError(null);
    try {
      const r = await pedir<PagoRegistrado>(api.POST("/pagos", { body: formulario as never, bodySerializer: (b: unknown) => b as FormData }));
      await alRegistrar(r.recibo.numero);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 border p-4 sm:ml-24">
      <h4 className="text-lg">Registrar pago</h4>
      <div className="grid gap-4 sm:grid-cols-2">
        <Selector
          etiqueta="Medio"
          value={medio}
          onChange={(e) => setMedio(e.target.value as typeof medio)}
          opciones={[
            { valor: "EFECTIVO", texto: "Efectivo" },
            { valor: "TRANSFERENCIA", texto: "Transferencia" },
          ]}
        />
        <Campo etiqueta="Monto recibido" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Campo etiqueta="Fecha de acreditación" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} />
        <Campo
          etiqueta="Respaldo (imagen o PDF)"
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => setAdjunto(e.target.files?.[0] ?? null)}
          error={errores.adjunto}
        />
      </div>
      <Aviso>{error}</Aviso>
      <Deslizar etiqueta="Deslizá para registrar el pago" cargando={ocupado} alConfirmar={() => void registrar()} />
      <Boton variante="texto" className="self-start" onClick={alCerrar}>
        Cancelar
      </Boton>
    </div>
  );
}
