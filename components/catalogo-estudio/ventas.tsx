"use client";

// Spec 013 (CA-4.2, H7): lo que hace Administración con el cobro de una venta
// del catálogo. Validar el comprobante (deslizando, con la fecha de
// acreditación) emite el recibo REC; rechazar exige motivo y el cliente puede
// volver a subir. El pago manual (efectivo con recibo firmado) nace validado.
import { useState } from "react";
import { VerArchivo } from "@/components/caja-chica/ver-archivo";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { MedioPagoVenta, PagoVentaCatalogo, PagoVentaParaRevisar } from "@/lib/api/tipos";
import { armarPagoManualVenta, armarValidacionVenta, type ErroresPagoVenta } from "@/lib/catalogo-estudio";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { armarMotivo } from "@/lib/terminaciones";

/** Validar (deslizando) o rechazar con motivo el comprobante de una venta. */
export function RevisarPagoVenta({ item, alTerminar }: { item: PagoVentaParaRevisar; alTerminar: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const { pago } = item;
  const [fecha, setFecha] = useState(pago.fecha);
  const [errorFecha, setErrorFecha] = useState<string | undefined>();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [errorMotivo, setErrorMotivo] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const params = { path: { id: pago.id } };
  const titulo = `${item.cliente.nombre} · ${item.obra.nombre}`;

  async function hacer(f: () => Promise<void>) {
    setError(null);
    setOcupado(true);
    try {
      await f();
    } catch (e) {
      setError(mensajeDeError(e));
      setOcupado(false);
    }
  }

  function validar() {
    const r = armarValidacionVenta({ version: pago.version, fecha, hoy: hoyIso() });
    if ("error" in r) return setErrorFecha(r.error);
    setErrorFecha(undefined);
    void hacer(async () => {
      const res = await pedir<PagoVentaCatalogo>(api.POST("/catalogo-estudio/pagos/{id}/validar", { params, body: r.cuerpo }));
      await alTerminar(`Pago validado${res.pago.recibo ? `: recibo ${res.pago.recibo.numero}` : ""}.`);
    });
  }

  function rechazar() {
    const r = armarMotivo(pago.version, motivo, "Contá por qué lo rechazás.");
    if ("error" in r) return setErrorMotivo(r.error);
    setErrorMotivo(undefined);
    void hacer(async () => {
      await pedir(api.POST("/catalogo-estudio/pagos/{id}/rechazar", { params, body: r.cuerpo }));
      await alTerminar("Comprobante rechazado; avisamos al cliente.");
    });
  }

  return (
    <section aria-label={titulo} className="flex flex-col gap-4 border p-4">
      <div>
        <h3 className="text-xl">{titulo}</h3>
        <p className="text-sm text-tinta/70">{item.venta.descripcion}</p>
        <p className="text-sm text-tinta/55">
          Transferencia del {diaParaMostrar(pago.fecha)} · Total {montoParaMostrar(item.venta.total)}
        </p>
      </div>
      <VerArchivo pedido={() => api.GET("/catalogo-estudio/pagos/{id}/comprobante", { params, parseAs: "blob" })} />
      {rechazando ? (
        <div className="flex flex-col gap-3">
          <AreaTexto etiqueta="Motivo del rechazo" value={motivo} maxLength={2000} onChange={(e) => setMotivo(e.target.value)} error={errorMotivo} />
          <div className="flex flex-wrap gap-4">
            <Boton variante="secundario" cargando={ocupado} onClick={rechazar}>
              Rechazar comprobante
            </Boton>
            <Boton variante="texto" type="button" onClick={() => setRechazando(false)}>
              Cancelar
            </Boton>
          </div>
        </div>
      ) : (
        <>
          <Campo etiqueta="Fecha de acreditación" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errorFecha} />
          <Deslizar etiqueta="Deslizá para validar el pago" cargando={ocupado} alConfirmar={validar} />
          <Boton variante="texto" className="self-start" onClick={() => setRechazando(true)}>
            Rechazar
          </Boton>
        </>
      )}
      {error ? <Aviso>{error}</Aviso> : null}
    </section>
  );
}

/** H7: pago en efectivo con recibo firmado o transferencia sin comprobante del cliente, por el total. */
export function PagoManualVenta({
  ventaId,
  obraId,
  total,
  alCancelar,
  alRegistrar,
}: {
  ventaId: string;
  obraId: string;
  total: string;
  alCancelar: () => void;
  alRegistrar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [medio, setMedio] = useState<MedioPagoVenta>("EFECTIVO");
  const [fecha, setFecha] = useState(hoyIso);
  const [adjunto, setAdjunto] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresPagoVenta>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function registrar() {
    const r = armarPagoManualVenta({ id, medio, fecha, adjuntoId: adjunto?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      const res = await pedir<PagoVentaCatalogo>(
        api.POST("/catalogo-estudio/ventas/{id}/pagos-manuales", { params: { path: { id: ventaId } }, body: r.cuerpo }),
      );
      await alRegistrar(`Pago de ${montoParaMostrar(total)} registrado${res.pago.recibo ? `: recibo ${res.pago.recibo.numero}` : ""}.`);
    } catch (e) {
      setError(mensajeDeError(e));
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Registrar pago de la venta" className="flex flex-col gap-4 border p-4">
      <h3 className="text-xl">Registrar pago por {montoParaMostrar(total)}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Selector
          etiqueta="Medio"
          value={medio}
          onChange={(e) => setMedio(e.target.value as MedioPagoVenta)}
          opciones={[
            { valor: "EFECTIVO", texto: "Efectivo" },
            { valor: "TRANSFERENCIA", texto: "Transferencia" },
          ]}
        />
        <Campo etiqueta="Fecha de acreditación" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      <div className="flex flex-col gap-1">
        {adjunto ? <p className="text-sm">Subido: {adjunto.nombre}</p> : null}
        <SubirArchivo
          etiqueta={adjunto ? "Cambiar respaldo" : "Subir recibo firmado o comprobante"}
          destino={{ entidad: "catalogo-venta-comprobante", entidadId: obraId }}
          alSubir={(archivoId, nombre) => setAdjunto({ id: archivoId, nombre })}
        />
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <Deslizar etiqueta="Deslizá para registrar el pago" cargando={ocupado} alConfirmar={() => void registrar()} />
      <Boton variante="texto" className="self-start" onClick={alCancelar}>
        Cancelar
      </Boton>
    </section>
  );
}
