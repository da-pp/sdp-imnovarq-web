"use client";

// Spec 012: lo que hace la Arquitecta con la cuenta del cliente, primero para
// el celular. Configurar la cuenta de una moneda (CA-1.1, CA-1.2), cargar un
// gasto con o sin ticket (CA-2.1 a CA-2.3) y pedir la aprobación previa
// (CA-3.1). Ante 409 APROBACION_PREVIA_REQUERIDA el gasto ofrece pedirla con
// los mismos datos.
import { useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type {
  ANombreDeGasto,
  CuentaCliente,
  GastoClienteConResumen,
  ModalidadCuentaCliente,
  Moneda,
  SolicitudGastoCliente,
} from "@/lib/api/tipos";
import { hoyIso, montoEditable } from "@/lib/cobros";
import {
  aprobacionPrevia,
  armarCuenta,
  armarGastoCliente,
  armarSolicitud,
  type ErroresCuenta,
  type ErroresGastoCliente,
  type ErroresSolicitud,
  NOMBRE_MONEDA,
  saldoNoCero,
  solicitudesDisponibles,
  superaUmbral,
} from "@/lib/gastos-cliente";
import { nuevoId } from "@/lib/ids";
import { aDecimalApi, montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

/** CA-1.1, CA-1.2 y H7: modalidad, umbral y mínimo; vacío usa el valor por defecto. */
export function ConfigurarCuenta({
  obraId,
  moneda,
  cuenta,
  alCancelar,
  alGuardar,
}: {
  obraId: string;
  moneda: Moneda;
  cuenta: CuentaCliente | null;
  alCancelar: () => void;
  alGuardar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [modalidad, setModalidad] = useState<ModalidadCuentaCliente>(cuenta?.modalidad ?? "CUENTA_CORRIENTE");
  const [umbral, setUmbral] = useState(cuenta && !cuenta.umbralPorDefecto ? montoEditable(cuenta.umbral) : "");
  const [minimo, setMinimo] = useState(cuenta && !cuenta.minimoPorDefecto ? montoEditable(cuenta.minimoReposicion) : "");
  const [errores, setErrores] = useState<ErroresCuenta>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function guardar() {
    const r = armarCuenta({ modalidad, umbral, minimo, version: cuenta?.version });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setEnviando(true);
    try {
      await pedir(api.PUT("/obras/{obraId}/cuenta-cliente/{moneda}", { params: { path: { obraId, moneda } }, body: r.cuerpo }));
      await alGuardar(`Cuenta en ${NOMBRE_MONEDA[moneda].toLowerCase()} guardada.`);
    } catch (e) {
      setError(saldoNoCero(e) ?? mensajeDeError(e));
      setEnviando(false);
    }
  }

  return (
    <section aria-label={`Configurar cuenta en ${NOMBRE_MONEDA[moneda].toLowerCase()}`} className="flex flex-col gap-4 border p-4">
      <h3 className="text-xl">
        {cuenta ? "Cambiar" : "Configurar"} cuenta en {NOMBRE_MONEDA[moneda].toLowerCase()}
      </h3>
      <fieldset className="flex flex-col gap-2">
        <legend className="etiqueta text-tinta/60">Modalidad (la elige el cliente)</legend>
        {(
          [
            ["CUENTA_CORRIENTE", "Cuenta corriente", "El estudio compra y el cliente paga lo gastado."],
            ["FONDO_ANTICIPADO", "Fondo anticipado", "El cliente deposita un fondo y los gastos se descuentan."],
          ] as const
        ).map(([valor, texto, ayuda]) => (
          <label key={valor} className="flex min-h-11 items-start gap-3 py-1">
            <input type="radio" name={`modalidad-${moneda}`} className="mt-1.5" checked={modalidad === valor} onChange={() => setModalidad(valor)} />
            <span>
              {texto}
              <span className="block text-xs text-tinta/60">{ayuda}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="Umbral de aprobación previa"
          inputMode="decimal"
          value={umbral}
          placeholder="Por defecto"
          onChange={(e) => setUmbral(e.target.value)}
          error={errores.umbral}
          ayuda={cuenta?.umbralPorDefecto ? `Vacío usa el valor por defecto (${montoParaMostrar(cuenta.umbral, moneda)}).` : "Vacío usa el valor por defecto."}
        />
        {modalidad === "FONDO_ANTICIPADO" ? (
          <Campo
            etiqueta="Mínimo de reposición del fondo"
            inputMode="decimal"
            value={minimo}
            placeholder="Por defecto"
            onChange={(e) => setMinimo(e.target.value)}
            error={errores.minimo}
            ayuda="Vacío usa el 20 % del último depósito."
          />
        ) : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void guardar()}>
          Guardar cuenta
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}

export type BorradorSolicitud = { cuentaId: string; concepto: string; monto: string; proveedor: string };

const opcionesCuenta = (cuentas: readonly CuentaCliente[]) => cuentas.map((c) => ({ valor: c.id, texto: NOMBRE_MONEDA[c.moneda] }));

/** CA-2.1 a CA-2.3, CA-3.1, CA-3.2 y H2: sin ticket queda Pendiente de aceptación. */
export function CargarGastoCliente({
  obraId,
  cuentas,
  solicitudes,
  alCancelar,
  alCargar,
  alPedirAprobacion,
}: {
  obraId: string;
  cuentas: readonly CuentaCliente[];
  solicitudes: readonly SolicitudGastoCliente[];
  alCancelar: () => void;
  alCargar: (texto: string) => Promise<void>;
  alPedirAprobacion: (b: BorradorSolicitud) => void;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [cuentaId, setCuentaId] = useState(cuentas[0]?.id ?? "");
  const [concepto, setConcepto] = useState("");
  const [proveedor, setProveedor] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyIso);
  const [aNombreDe, setANombreDe] = useState<ANombreDeGasto>("CLIENTE");
  const [ticket, setTicket] = useState<{ id: string; nombre: string } | null>(null);
  const [solicitudId, setSolicitudId] = useState("");
  const [errores, setErrores] = useState<ErroresGastoCliente>({});
  const [error, setError] = useState<string | null>(null);
  const [faltaAprobacion, setFaltaAprobacion] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cuenta = cuentas.find((c) => c.id === cuentaId);
  const disponibles = solicitudesDisponibles(solicitudes, cuentaId);
  const legible = aDecimalApi(monto);
  const supera = !solicitudId && cuenta && typeof legible === "string" && superaUmbral(legible, cuenta.umbral);

  async function cargar() {
    setError(null);
    setFaltaAprobacion(null);
    const r = armarGastoCliente({ id, concepto, proveedor, monto, fecha, aNombreDe, ticketId: ticket?.id ?? null, solicitudId, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setEnviando(true);
    try {
      const res = await pedir<GastoClienteConResumen>(api.POST("/cuentas-cliente/{cuentaId}/gastos", { params: { path: { cuentaId } }, body: r.cuerpo }));
      await alCargar(
        res.gasto.estado === "PENDIENTE_ACEPTACION"
          ? `Gasto cargado sin ticket: queda pendiente hasta que el cliente lo acepte.`
          : `Gasto cargado: ${montoParaMostrar(res.gasto.monto, cuenta?.moneda)}.`,
      );
    } catch (e) {
      const previa = aprobacionPrevia(e);
      if (previa) setFaltaAprobacion(previa);
      else setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Cargar gasto" className="flex flex-col gap-4 border p-4">
      <h3 className="text-xl">Cargar gasto</h3>
      {cuentas.length > 1 ? (
        <Selector
          etiqueta="Moneda"
          value={cuentaId}
          onChange={(e) => {
            setCuentaId(e.target.value);
            setSolicitudId("");
          }}
          opciones={opcionesCuenta(cuentas)}
        />
      ) : null}
      {disponibles.length ? (
        <Selector
          etiqueta="Solicitud aprobada (opcional)"
          value={solicitudId}
          onChange={(e) => setSolicitudId(e.target.value)}
          opciones={[
            { valor: "", texto: "Sin solicitud" },
            ...disponibles.map((s) => ({ valor: s.id, texto: `${s.concepto} · ${montoParaMostrar(s.montoEstimado, cuenta?.moneda)}` })),
          ]}
        />
      ) : null}
      <Campo etiqueta="Concepto" value={concepto} maxLength={200} onChange={(e) => setConcepto(e.target.value)} error={errores.concepto} />
      <Campo etiqueta="Proveedor" value={proveedor} maxLength={200} onChange={(e) => setProveedor(e.target.value)} error={errores.proveedor} />
      <div className="grid grid-cols-2 gap-4">
        <Campo etiqueta="Monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Campo etiqueta="Fecha" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      <Selector
        etiqueta="Comprobante a nombre de"
        value={aNombreDe}
        onChange={(e) => setANombreDe(e.target.value as ANombreDeGasto)}
        opciones={[
          { valor: "CLIENTE", texto: "El cliente" },
          { valor: "ESTUDIO", texto: "El estudio" },
        ]}
      />
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Ticket o foto (foto o PDF)</p>
        {ticket ? <p className="text-sm">Subido: {ticket.nombre}</p> : null}
        <SubirArchivo
          variante={ticket ? "secundario" : "principal"}
          etiqueta={ticket ? "Cambiar foto del ticket" : "Sacar foto del ticket"}
          destino={{ entidad: "gastos-cliente-ticket", entidadId: obraId }}
          alSubir={(archivoId, nombre) => setTicket({ id: archivoId, nombre })}
        />
        {!ticket ? <p className="text-xs text-tinta/60">Sin ticket, el gasto queda pendiente hasta que el cliente lo acepte.</p> : null}
      </div>
      {supera ? <Aviso>Supera el umbral de {montoParaMostrar(cuenta.umbral, cuenta.moneda)}: hace falta la aprobación previa del cliente.</Aviso> : null}
      {faltaAprobacion ? (
        <div className="flex flex-col gap-3">
          <Aviso>{faltaAprobacion}</Aviso>
          <Boton
            variante="secundario"
            className="self-start"
            onClick={() => alPedirAprobacion({ cuentaId, concepto, monto, proveedor })}
          >
            Pedir aprobación con estos datos
          </Boton>
        </div>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void cargar()}>
          Guardar gasto
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}

/** CA-3.1: la Arquitecta pide la aprobación antes de comprar (aunque no supere el umbral, H3). */
export function PedirAprobacion({
  cuentas,
  borrador,
  alCancelar,
  alEnviar,
}: {
  cuentas: readonly CuentaCliente[];
  borrador: BorradorSolicitud | null;
  alCancelar: () => void;
  alEnviar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [cuentaId, setCuentaId] = useState(borrador?.cuentaId ?? cuentas[0]?.id ?? "");
  const [concepto, setConcepto] = useState(borrador?.concepto ?? "");
  const [monto, setMonto] = useState(borrador?.monto ?? "");
  const [proveedor, setProveedor] = useState(borrador?.proveedor ?? "");
  const [nota, setNota] = useState("");
  const [errores, setErrores] = useState<ErroresSolicitud>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setError(null);
    const r = armarSolicitud({ id, concepto, montoEstimado: monto, proveedor, nota });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setEnviando(true);
    try {
      await pedir(api.POST("/cuentas-cliente/{cuentaId}/solicitudes", { params: { path: { cuentaId } }, body: r.cuerpo }));
      await alEnviar("Solicitud enviada: le avisamos al cliente para que la apruebe.");
    } catch (e) {
      setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Pedir aprobación" className="flex flex-col gap-4 border p-4">
      <h3 className="text-xl">Pedir aprobación</h3>
      {cuentas.length > 1 ? <Selector etiqueta="Moneda" value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} opciones={opcionesCuenta(cuentas)} /> : null}
      <Campo etiqueta="Qué hay que comprar" value={concepto} maxLength={200} onChange={(e) => setConcepto(e.target.value)} error={errores.concepto} />
      <div className="grid grid-cols-2 gap-4">
        <Campo etiqueta="Monto estimado" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} error={errores.monto} />
        <Campo etiqueta="Proveedor (opcional)" value={proveedor} maxLength={200} onChange={(e) => setProveedor(e.target.value)} error={errores.proveedor} />
      </div>
      <AreaTexto etiqueta="Nota para el cliente (opcional)" value={nota} maxLength={500} onChange={(e) => setNota(e.target.value)} error={errores.nota} />
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} onClick={() => void enviar()}>
          Enviar solicitud
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
