"use client";

import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { LiquidacionCancelacion } from "@/lib/api/tipos";
import { archivoDeComprobanteInvalido, hoyIso } from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

/**
 * T036: Administración registra que el estudio devolvió el saldo a favor del
 * cliente, por el total, con el comprobante de su transferencia o el recibo
 * firmado. Se emite la constancia de devolución.
 */
export function RegistrarDevolucion({
  obraId,
  liquidacion,
  alCerrar,
  alRegistrar,
}: {
  obraId: string;
  liquidacion: LiquidacionCancelacion;
  alCerrar: () => void;
  alRegistrar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const [medio, setMedio] = useState<"TRANSFERENCIA" | "EFECTIVO">(
    "TRANSFERENCIA",
  );
  const [fecha, setFecha] = useState(hoyIso);
  const [adjunto, setAdjunto] = useState<File | null>(null);
  const [errorAdjunto, setErrorAdjunto] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function registrar() {
    const e = adjunto
      ? archivoDeComprobanteInvalido(adjunto)
      : "Adjuntá el comprobante de la transferencia o el recibo firmado.";
    setErrorAdjunto(e ?? undefined);
    if (e || !adjunto) return;
    const formulario = new FormData();
    formulario.append("moneda", liquidacion.moneda);
    formulario.append("medio", medio);
    formulario.append("fecha", fecha);
    formulario.append("adjunto", adjunto);
    setOcupado(true);
    setError(null);
    try {
      await pedir(
        api.POST("/obras/{id}/liquidacion-cancelacion/devolucion", {
          params: { path: { id: obraId } },
          body: formulario as never,
          bodySerializer: (b: unknown) => b as FormData,
        }),
      );
      await alRegistrar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div
      className="flex flex-col gap-4 border p-4"
      aria-label="Registrar la devolución"
    >
      <p className="text-sm">
        Se devuelve el total:{" "}
        <strong className="tabular-nums">
          {montoParaMostrar(liquidacion.saldo, liquidacion.moneda)}
        </strong>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Selector
          etiqueta="Medio"
          value={medio}
          onChange={(e) => setMedio(e.target.value as typeof medio)}
          opciones={[
            { valor: "TRANSFERENCIA", texto: "Transferencia" },
            { valor: "EFECTIVO", texto: "Efectivo" },
          ]}
        />
        <Campo
          etiqueta="Fecha"
          type="date"
          value={fecha}
          max={hoyIso()}
          onChange={(e) => setFecha(e.target.value)}
        />
        <Campo
          etiqueta="Comprobante (imagen o PDF)"
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => setAdjunto(e.target.files?.[0] ?? null)}
          error={errorAdjunto}
        />
      </div>
      <Aviso>{error}</Aviso>
      <Deslizar
        etiqueta="Deslizá para registrar la devolución"
        cargando={ocupado}
        alConfirmar={() => void registrar()}
      />
      <Boton variante="texto" className="self-start" onClick={alCerrar}>
        Cancelar
      </Boton>
    </div>
  );
}
