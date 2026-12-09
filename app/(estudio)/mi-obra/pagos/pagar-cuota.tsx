"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type {
  Comprobante,
  CuotaDeCuenta,
  DatosTransferencia,
  Moneda,
} from "@/lib/api/tipos";
import {
  archivoDeComprobanteInvalido,
  faltaDeclarar,
  hoyIso,
  validarMontoPositivo,
} from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** CA-1.1 y CA-1.2: los datos para transferir y la subida del comprobante. */
export function PagarCuota({
  cuota,
  moneda,
  alCerrar,
  alSubir,
}: {
  cuota: CuotaDeCuenta;
  moneda: Moneda;
  alCerrar: () => void;
  alSubir: () => Promise<void>;
}) {
  const { api } = useSesion();
  const cargar = useCallback(
    () =>
      pedir<DatosTransferencia>(
        api.GET("/cuotas/{id}/datos-transferencia", {
          params: { path: { id: cuota.id } },
        }),
      ),
    [api, cuota.id],
  );
  const { datos, error: errorCarga } = useCarga(cargar);
  const [monto, setMonto] = useState(() =>
    faltaDeclarar(cuota, cuota.comprobantes).replace(".", ","),
  );
  const [fecha, setFecha] = useState(hoyIso);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errores, setErrores] = useState<{ monto?: string; archivo?: string }>(
    {},
  );
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(ev: React.FormEvent) {
    ev.preventDefault();
    const m = validarMontoPositivo(monto);
    const errorArchivo = archivo
      ? archivoDeComprobanteInvalido(archivo)
      : "Adjuntá el comprobante.";
    const nuevos = {
      monto: "error" in m ? m.error : undefined,
      archivo: errorArchivo ?? undefined,
    };
    setErrores(nuevos);
    if (nuevos.monto || nuevos.archivo || !("monto" in m) || !archivo) return;
    const formulario = new FormData();
    formulario.append("monto", m.monto);
    formulario.append("fecha", fecha);
    formulario.append("archivo", archivo);
    setEnviando(true);
    setError(null);
    try {
      await pedir<Comprobante>(
        api.POST("/cuotas/{id}/comprobantes", {
          params: { path: { id: cuota.id } },
          body: formulario as never,
          bodySerializer: (b: unknown) => b as FormData,
        }),
      );
      await alSubir();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 border p-4 sm:ml-24">
      <div>
        <h3 className="text-lg">
          Transferí {montoParaMostrar(cuota.monto, moneda)}
        </h3>
        <p className="text-sm text-tinta/55">
          No hay pagos parciales: si lo pagás en varias transferencias, subí un
          comprobante por cada una.
        </p>
      </div>
      <Aviso>{errorCarga}</Aviso>
      {datos ? (
        datos.cuentas.length ? (
          <ul
            aria-label="Cuentas para transferir"
            className="flex flex-col gap-3 text-sm"
          >
            {datos.cuentas.map((c) => (
              <li
                key={`${c.banco}-${c.alias ?? c.cbu}`}
                className="grid grid-cols-[7rem_1fr] gap-1"
              >
                <span className="text-tinta/60">Banco</span>
                <span>{c.banco}</span>
                <span className="text-tinta/60">Titular</span>
                <span>{c.titular}</span>
                <span className="text-tinta/60">CUIT</span>
                <span className="tabular-nums">{c.cuit}</span>
                {c.cbu ? (
                  <>
                    <span className="text-tinta/60">CBU</span>
                    <span className="tabular-nums select-all">{c.cbu}</span>
                  </>
                ) : null}
                {c.alias ? (
                  <>
                    <span className="text-tinta/60">Alias</span>
                    <span className="select-all">{c.alias}</span>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <Aviso>
            El estudio todavía no cargó una cuenta en{" "}
            {moneda === "USD" ? "dólares" : "pesos"}. Consultales cómo pagar.
          </Aviso>
        )
      ) : null}

      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => void enviar(e)}
        noValidate
      >
        <Campo
          etiqueta="Monto transferido"
          inputMode="decimal"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          error={errores.monto}
        />
        <Campo
          etiqueta="Fecha de la transferencia"
          type="date"
          value={fecha}
          max={hoyIso()}
          onChange={(e) => setFecha(e.target.value)}
        />
        <Campo
          etiqueta="Comprobante (imagen o PDF, hasta 10 MB)"
          type="file"
          accept="image/*,application/pdf"
          className="sm:col-span-2"
          onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
          error={errores.archivo}
        />
        <Aviso>{error}</Aviso>
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <Boton type="submit" cargando={enviando}>
            Enviar comprobante
          </Boton>
          <Boton type="button" variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </div>
  );
}
