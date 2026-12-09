"use client";

import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ComprobanteParaRevisar } from "@/lib/api/tipos";
import { agruparPorCuota, diaParaMostrar, montoEditable, validarMontoPositivo } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Grupo = ReturnType<typeof agruparPorCuota<ComprobanteParaRevisar>>[number];

/** RF-2: los comprobantes en revisión, por cuota, para validar o rechazar. */
export function PorValidar() {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<ComprobanteParaRevisar[]>(api.GET("/comprobantes", { params: { query: { estado: "SUBIDO" } } })),
    [api],
  );
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [hecho, setHecho] = useState<string | null>(null);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  const grupos = agruparPorCuota(datos ?? []);

  return (
    <div className="flex flex-col gap-6">
      {hecho ? <Aviso tipo="exito">{hecho}</Aviso> : null}
      {grupos.length ? (
        grupos.map((g) => (
          <GrupoCuota
            key={g.cuota.id}
            g={g}
            alTerminar={async (mensaje) => {
              setHecho(mensaje);
              await recargar();
            }}
          />
        ))
      ) : (
        <EstadoVacio titulo="No hay comprobantes por validar" pista="Cuando un cliente suba uno, aparece acá." />
      )}
    </div>
  );
}

function GrupoCuota({ g, alTerminar }: { g: Grupo; alTerminar: (mensaje: string) => Promise<void> }) {
  const { api } = useSesion();
  const { cuota } = g;
  const [monto, setMonto] = useState(() => montoEditable(g.declarado));
  const [fecha, setFecha] = useState(g.ultimaFecha);
  const [errorMonto, setErrorMonto] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [idValidacion] = useState(nuevoId);
  const primero = g.comprobantes[0];

  async function validar() {
    const m = validarMontoPositivo(monto);
    if ("error" in m) return setErrorMonto(m.error);
    setErrorMonto(undefined);
    setOcupado(true);
    setError(null);
    try {
      await pedir(
        api.POST("/cuotas/{id}/validar", {
          params: { path: { id: cuota.id } },
          body: {
            id: idValidacion,
            version: cuota.version,
            montoRecibido: m.monto,
            fechaAcreditacion: fecha,
            comprobantes: g.comprobantes.map((c) => c.id),
          },
        }),
      );
      await alTerminar(`Pago validado: ${primero.cliente.nombre}, ${cuota.esSena ? "seña" : `cuota ${cuota.numero}`}.`);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-label={`${primero.cliente.nombre}, cuota ${cuota.numero}`} className="flex flex-col gap-4 border p-4">
      <div>
        <h2 className="text-xl">
          {primero.cliente.nombre} · {cuota.esSena ? "Seña" : `Cuota ${cuota.numero}`}
        </h2>
        <p className="text-sm text-tinta/55">
          {primero.presupuesto.codigo} · {primero.presupuesto.objeto} · Cuota de {montoParaMostrar(cuota.monto, cuota.moneda)}
        </p>
      </div>
      <ul aria-label="Comprobantes" className="divide-y border-y text-sm">
        {g.comprobantes.map((c) => (
          <Comprobante key={c.id} c={c} alRechazar={() => alTerminar("Comprobante rechazado; avisamos al cliente.")} />
        ))}
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Monto recibido" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errorMonto} />
        <Campo etiqueta="Fecha de acreditación" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>
      <Aviso>{error}</Aviso>
      <Deslizar etiqueta="Deslizá para validar el pago" cargando={ocupado} alConfirmar={() => void validar()} />
    </section>
  );
}

function Comprobante({ c, alRechazar }: { c: ComprobanteParaRevisar; alRechazar: () => Promise<void> }) {
  const { api } = useSesion();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function rechazar() {
    if (!motivo.trim()) return setError("Escribí el motivo: se lo mostramos al cliente.");
    setOcupado(true);
    setError(null);
    try {
      await pedir(api.POST("/comprobantes/{id}/rechazar", { params: { path: { id: c.id } }, body: { motivo: motivo.trim() } }));
      await alRechazar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          {diaParaMostrar(c.fecha)} · {montoParaMostrar(c.montoDeclarado, c.cuota.moneda)}
        </span>
        <span className="flex gap-4">
          <Boton
            variante="texto"
            onClick={() =>
              void abrirArchivo(() =>
                api.GET("/comprobantes/{id}/archivo", { params: { path: { id: c.id } }, parseAs: "blob" }),
              ).catch((e) => setError(mensajeDeError(e)))
            }
          >
            Ver comprobante
          </Boton>
          <Boton variante="texto" onClick={() => setRechazando(!rechazando)}>
            Rechazar
          </Boton>
        </span>
      </div>
      {rechazando ? (
        <div className="flex flex-col gap-3">
          <AreaTexto etiqueta="Motivo del rechazo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Boton variante="secundario" className="self-start" cargando={ocupado} onClick={() => void rechazar()}>
            Rechazar comprobante
          </Boton>
        </div>
      ) : null}
      <Aviso>{error}</Aviso>
    </li>
  );
}
