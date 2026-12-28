"use client";

// Spec 014 (CA-5.1, H9): pagos al proveedor del encargo. Solo Administración
// registra (monto, moneda libre, fecha, medio y comprobante por tus
// `encargo-pago-proveedor`) y anula con motivo; la Arquitecta los ve. No se
// borran: el anulado deja de sumar.
import { useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { EncargoEstudio, MedioPagoProveedor, Moneda, PagoProveedorEncargo } from "@/lib/api/tipos";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import {
  armarAnulacionPago,
  armarPagoProveedor,
  type ErroresPagoProveedor,
  montosPorMoneda,
  NOMBRE_ESTADO_PAGO_PROVEEDOR,
  NOMBRE_MEDIO_PAGO_PROVEEDOR,
} from "@/lib/encargos";
import { nuevoId } from "@/lib/ids";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

export function PagosProveedor({ e, alCambiar }: { e: EncargoEstudio; alCambiar: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const [registrando, setRegistrando] = useState(false);
  const [anulando, setAnulando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ver = (p: PagoProveedorEncargo) =>
    void abrirArchivo(() => api.GET("/pagos-proveedor/{id}/comprobante", { params: { path: { id: p.id } }, parseAs: "blob" })).catch((err) =>
      setError(mensajeDeError(err)),
    );

  return (
    <div className="flex flex-col gap-3" data-testid="pagos-proveedor">
      <dl className="grid max-w-md grid-cols-2 gap-1 text-sm">
        <dt className="text-tinta/60">Cobrado al cliente</dt>
        <dd className="text-right tabular-nums">{montosPorMoneda(e.totales.cobrado, e.moneda)}</dd>
        <dt className="text-tinta/60">Pagado al proveedor</dt>
        <dd className="text-right tabular-nums" data-testid="pagado-proveedor">
          {montosPorMoneda(e.pagado, e.moneda)}
        </dd>
      </dl>
      {error ? <Aviso>{error}</Aviso> : null}
      {e.pagosProveedor.length ? (
        <ul aria-label="Pagos al proveedor" className="divide-y border-y">
          {e.pagosProveedor.map((p) => (
            <li key={p.id} className="flex flex-col gap-1 py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className={p.estado === "ANULADO" ? "text-tinta/50 line-through" : ""}>
                  {diaParaMostrar(p.fecha)} · {NOMBRE_MEDIO_PAGO_PROVEEDOR[p.medio]} · <span className="tabular-nums">{montoParaMostrar(p.monto, p.moneda)}</span>
                </span>
                <span className="flex flex-wrap items-center gap-x-4">
                  {p.estado === "ANULADO" ? <span className="etiqueta border px-2 py-0.5">{NOMBRE_ESTADO_PAGO_PROVEEDOR.ANULADO}</span> : null}
                  <Boton variante="texto" onClick={() => ver(p)}>
                    Ver comprobante
                  </Boton>
                  {e.puedo.anularPago && p.estado === "REGISTRADO" ? (
                    <Boton variante="texto" onClick={() => setAnulando(anulando === p.id ? null : p.id)}>
                      Anular
                    </Boton>
                  ) : null}
                </span>
              </div>
              {p.notas ? <span className="text-xs text-tinta/60">{p.notas}</span> : null}
              {p.motivoAnulacion ? <span className="text-xs text-tinta/60">Anulado: {p.motivoAnulacion}</span> : null}
              {anulando === p.id ? (
                <Anular
                  pago={p}
                  alTerminar={async () => {
                    setAnulando(null);
                    await alCambiar("Pago anulado: ya no suma a lo pagado.");
                  }}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">Todavía no hay pagos al proveedor.</p>
      )}
      {e.puedo.registrarPago ? (
        registrando ? (
          <RegistrarPago
            e={e}
            alTerminar={async (t) => {
              setRegistrando(false);
              await alCambiar(t);
            }}
            alCancelar={() => setRegistrando(false)}
          />
        ) : (
          <Boton className="self-start" onClick={() => setRegistrando(true)}>
            Registrar pago al proveedor
          </Boton>
        )
      ) : null}
    </div>
  );
}

function RegistrarPago({ e, alTerminar, alCancelar }: { e: EncargoEstudio; alTerminar: (texto: string) => Promise<void>; alCancelar: () => void }) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [f, setF] = useState({ monto: "", moneda: e.moneda as Moneda, fecha: hoyIso(), medio: "TRANSFERENCIA" as MedioPagoProveedor, notas: "" });
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresPagoProveedor>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function guardar() {
    const r = armarPagoProveedor({ id, ...f, comprobanteId: comprobante?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/encargos/{id}/pagos-proveedor", { params: { path: { id: e.id } }, body: r.cuerpo }));
      await alTerminar(`Pago de ${montoParaMostrar(r.cuerpo.monto, r.cuerpo.moneda)} registrado.`);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border p-3" aria-label="Registrar pago al proveedor">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Monto" inputMode="decimal" value={f.monto} onChange={(ev) => setF({ ...f, monto: ev.target.value })} error={errores.monto} />
        <Selector
          etiqueta="Moneda"
          value={f.moneda}
          onChange={(ev) => setF({ ...f, moneda: ev.target.value as Moneda })}
          opciones={[
            { valor: "ARS", texto: "Pesos" },
            { valor: "USD", texto: "Dólares" },
          ]}
        />
        <Campo etiqueta="Fecha" type="date" value={f.fecha} max={hoyIso()} onChange={(ev) => setF({ ...f, fecha: ev.target.value })} error={errores.fecha} />
        <Selector
          etiqueta="Medio"
          value={f.medio}
          onChange={(ev) => setF({ ...f, medio: ev.target.value as MedioPagoProveedor })}
          opciones={[
            { valor: "TRANSFERENCIA", texto: NOMBRE_MEDIO_PAGO_PROVEEDOR.TRANSFERENCIA },
            { valor: "EFECTIVO", texto: NOMBRE_MEDIO_PAGO_PROVEEDOR.EFECTIVO },
          ]}
        />
      </div>
      <Campo etiqueta="Notas (opcional)" value={f.notas} maxLength={500} onChange={(ev) => setF({ ...f, notas: ev.target.value })} error={errores.notas} />
      {comprobante ? (
        <p className="text-sm">Comprobante: {comprobante.nombre}</p>
      ) : (
        <SubirArchivo
          etiqueta="Subir comprobante"
          destino={{ entidad: "encargo-pago-proveedor", entidadId: e.id }}
          alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
        />
      )}
      {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-3">
        <Boton cargando={ocupado} onClick={() => void guardar()}>
          Guardar pago
        </Boton>
        <Boton variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}

function Anular({ pago, alTerminar }: { pago: PagoProveedorEncargo; alTerminar: () => Promise<void> }) {
  const { api } = useSesion();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function anular() {
    const r = armarAnulacionPago(pago.version, motivo);
    if ("error" in r) return setError(r.error);
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/pagos-proveedor/{id}/anular", { params: { path: { id: pago.id } }, body: r.cuerpo }));
      await alTerminar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border p-3">
      <Campo etiqueta="Motivo de la anulación" value={motivo} maxLength={500} onChange={(ev) => setMotivo(ev.target.value)} />
      {error ? <Aviso>{error}</Aviso> : null}
      <Boton variante="secundario" className="self-start" cargando={ocupado} onClick={() => void anular()}>
        Anular pago
      </Boton>
    </div>
  );
}
