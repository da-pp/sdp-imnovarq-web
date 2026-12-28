"use client";

// Spec 012 (CA-4.3, CA-5.1, H8, H13): lo que hace Administración con la cuenta
// del cliente. Validar un comprobante (monto y fecha prellenados) emite el
// recibo REC; rechazar exige motivo. El pago manual nace validado y la
// devolución sale del saldo a favor, las dos con su comprobante por tus.
import { useState } from "react";
import { VerArchivo } from "@/components/caja-chica/ver-archivo";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { MedioMovimientoCuenta, Moneda, MovimientoCuentaCliente, MovimientoCuentaClienteConResumen } from "@/lib/api/tipos";
import { diaParaMostrar, hoyIso, montoEditable } from "@/lib/cobros";
import {
  armarDevolucion,
  armarPagoManualCuenta,
  armarRechazo,
  armarValidacion,
  type ErroresPago,
  NOMBRE_TIPO_MOVIMIENTO,
  saldoAbsoluto,
} from "@/lib/gastos-cliente";
import { nuevoId } from "@/lib/ids";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

/** Validar (deslizando) o rechazar con motivo un comprobante subido por el cliente. */
export function RevisarComprobante({
  movimiento: m,
  moneda,
  titulo,
  alTerminar,
}: {
  movimiento: MovimientoCuentaCliente;
  moneda: Moneda;
  titulo: string;
  alTerminar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [monto, setMonto] = useState(() => montoEditable(m.montoDeclarado));
  const [fecha, setFecha] = useState(m.fecha);
  const [errores, setErrores] = useState<{ monto?: string; fecha?: string }>({});
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [errorMotivo, setErrorMotivo] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const params = { path: { id: m.id } };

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
    const r = armarValidacion({ version: m.version, monto, fecha, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    void hacer(async () => {
      const res = await pedir<MovimientoCuentaClienteConResumen>(api.POST("/movimientos-cuenta/{id}/validar", { params, body: r.cuerpo }));
      await alTerminar(`Pago validado${res.movimiento.recibo ? `: recibo ${res.movimiento.recibo.numero}` : ""}.`);
    });
  }

  function rechazar() {
    const r = armarRechazo(m.version, motivo);
    if ("error" in r) return setErrorMotivo(r.error);
    setErrorMotivo(undefined);
    void hacer(async () => {
      await pedir(api.POST("/movimientos-cuenta/{id}/rechazar", { params, body: r.cuerpo }));
      await alTerminar("Comprobante rechazado; avisamos al cliente.");
    });
  }

  return (
    <section aria-label={titulo} className="flex flex-col gap-4 border p-4">
      <div>
        <h3 className="text-xl">{titulo}</h3>
        <p className="text-sm text-tinta/55">
          {NOMBRE_TIPO_MOVIMIENTO[m.tipo]} · {diaParaMostrar(m.fecha)} · Declarado {montoParaMostrar(m.montoDeclarado, moneda)}
        </p>
      </div>
      {m.tieneComprobante ? (
        <VerArchivo pedido={() => api.GET("/movimientos-cuenta/{id}/comprobante", { params, parseAs: "blob" })} />
      ) : null}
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
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo etiqueta="Monto acreditado" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
            <Campo
              etiqueta="Fecha de acreditación"
              type="date"
              value={fecha}
              max={hoyIso()}
              onChange={(e) => setFecha(e.target.value)}
              error={errores.fecha}
            />
          </div>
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

function CamposMovimiento({
  medio,
  setMedio,
  monto,
  setMonto,
  fecha,
  setFecha,
  etiquetaFecha,
  errores,
}: {
  medio: MedioMovimientoCuenta;
  setMedio: (m: MedioMovimientoCuenta) => void;
  monto: string;
  setMonto: (m: string) => void;
  fecha: string;
  setFecha: (f: string) => void;
  etiquetaFecha: string;
  errores: ErroresPago;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Selector
        etiqueta="Medio"
        value={medio}
        onChange={(e) => setMedio(e.target.value as MedioMovimientoCuenta)}
        opciones={[
          { valor: "EFECTIVO", texto: "Efectivo" },
          { valor: "TRANSFERENCIA", texto: "Transferencia" },
        ]}
      />
      <Campo etiqueta="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
      <Campo etiqueta={etiquetaFecha} type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
    </div>
  );
}

/** H13: pago en efectivo con recibo firmado o transferencia sin comprobante del cliente. Nace validado, con recibo. */
export function PagoManualCuenta({
  cuentaId,
  obraId,
  moneda,
  sugerido,
  alCancelar,
  alRegistrar,
}: {
  cuentaId: string;
  obraId: string;
  moneda: Moneda;
  sugerido: string;
  alCancelar: () => void;
  alRegistrar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [medio, setMedio] = useState<MedioMovimientoCuenta>("EFECTIVO");
  const [monto, setMonto] = useState(sugerido);
  const [fecha, setFecha] = useState(hoyIso);
  const [adjunto, setAdjunto] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresPago>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function registrar() {
    const r = armarPagoManualCuenta({ id, monto, medio, fecha, adjuntoId: adjunto?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      const res = await pedir<MovimientoCuentaClienteConResumen>(
        api.POST("/cuentas-cliente/{cuentaId}/pagos-manuales", { params: { path: { cuentaId } }, body: r.cuerpo }),
      );
      await alRegistrar(
        `Pago de ${montoParaMostrar(r.cuerpo.monto, moneda)} registrado${res.movimiento.recibo ? `: recibo ${res.movimiento.recibo.numero}` : ""}.`,
      );
    } catch (e) {
      setError(mensajeDeError(e));
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Registrar pago" className="flex flex-col gap-4 border p-4">
      <h3 className="text-xl">Registrar pago ({moneda === "USD" ? "dólares" : "pesos"})</h3>
      <CamposMovimiento
        medio={medio}
        setMedio={setMedio}
        monto={monto}
        setMonto={setMonto}
        fecha={fecha}
        setFecha={setFecha}
        etiquetaFecha="Fecha de acreditación"
        errores={errores}
      />
      <div className="flex flex-col gap-1">
        {adjunto ? <p className="text-sm">Subido: {adjunto.nombre}</p> : null}
        <SubirArchivo
          etiqueta={adjunto ? "Cambiar respaldo" : "Subir recibo firmado o comprobante"}
          destino={{ entidad: "gastos-cliente-comprobante", entidadId: obraId }}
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

/** H8: el estudio devuelve un saldo a favor del cliente, hasta ese saldo, con comprobante. */
export function DevolverSaldo({
  cuentaId,
  obraId,
  moneda,
  saldo,
  alCancelar,
  alRegistrar,
}: {
  cuentaId: string;
  obraId: string;
  moneda: Moneda;
  saldo: string;
  alCancelar: () => void;
  alRegistrar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [medio, setMedio] = useState<MedioMovimientoCuenta>("TRANSFERENCIA");
  const [monto, setMonto] = useState(() => montoEditable(saldoAbsoluto(saldo)));
  const [fecha, setFecha] = useState(hoyIso);
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresPago>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function registrar() {
    const r = armarDevolucion({ id, monto, medio, fecha, comprobanteId: comprobante?.id ?? null, saldo, moneda, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/cuentas-cliente/{cuentaId}/devoluciones", { params: { path: { cuentaId } }, body: r.cuerpo }));
      await alRegistrar(`Devolución de ${montoParaMostrar(r.cuerpo.monto, moneda)} registrada.`);
    } catch (e) {
      setError(mensajeDeError(e));
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Devolver saldo a favor" className="flex flex-col gap-4 border p-4">
      <div>
        <h3 className="text-xl">Devolver saldo a favor</h3>
        <p className="text-sm text-tinta/55">Hasta {montoParaMostrar(saldoAbsoluto(saldo), moneda)}.</p>
      </div>
      <CamposMovimiento
        medio={medio}
        setMedio={setMedio}
        monto={monto}
        setMonto={setMonto}
        fecha={fecha}
        setFecha={setFecha}
        etiquetaFecha="Fecha de la devolución"
        errores={errores}
      />
      <div className="flex flex-col gap-1">
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        <SubirArchivo
          etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante de la devolución"}
          destino={{ entidad: "gastos-cliente-comprobante", entidadId: obraId }}
          alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
        />
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <Deslizar etiqueta="Deslizá para registrar la devolución" cargando={ocupado} alConfirmar={() => void registrar()} />
      <Boton variante="texto" className="self-start" onClick={alCancelar}>
        Cancelar
      </Boton>
    </section>
  );
}
