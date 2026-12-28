"use client";

// Spec 010 RF-8 y RF-9 (CA-8.1 a CA-8.5, CA-9.2): Administración paga a cada
// contratista las tareas aprobadas que elige, con la cuenta confirmada, los
// anticipos que descuenta y el comprobante. La API vuelve a validar todo y
// calcula el monto que vale; acá es una vista previa.
import { useCallback, useEffect, useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { APagarContratista, MedioPagoContratista, PagoContratista, PropuestaPagoContratista } from "@/lib/api/tipos";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import {
  armarPago,
  descuentosEditables,
  type ErroresPago,
  NOMBRE_MEDIO,
  nombreContratista,
  resumenPago,
  TEXTO_MOTIVO_DESCUENTO,
} from "@/lib/pagos-contratistas";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function PagosAContratistas() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<APagarContratista[]>(api.GET("/pagos-contratistas/a-pagar", { params: { query: {} } })), [api]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">Administración</p>
        <h1 className="font-serif text-4xl">A pagar</h1>
        <p className="text-sm text-tinta/70">
          Tareas aprobadas por la Arquitecta que todavía no se pagaron. Elegí las tareas, revisá los anticipos a descontar y registrá el pago.
        </p>
      </header>
      {error ? <Aviso>{error}</Aviso> : null}
      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos && !datos.length ? <EstadoVacio titulo="Nada para pagar" pista="Cuando se apruebe una tarea, aparece acá." /> : null}
      {(datos ?? []).map((g) => (
        <PagoDeContratista
          // Después de un pago cambian sus tareas: el formulario vuelve a empezar.
          key={`${g.contratista.id}:${g.tareas.map((t) => t.tareaId).join(",")}:${g.anticipos.map((a) => a.saldo).join(",")}`}
          grupo={g}
          alRegistrar={async (p) => {
            setAviso(`Pago a ${nombreContratista(g.contratista)} registrado por ${montoParaMostrar(p.monto)}.`);
            await recargar();
          }}
        />
      ))}
    </div>
  );
}

function PagoDeContratista({ grupo: g, alRegistrar }: { grupo: APagarContratista; alRegistrar: (p: PagoContratista) => Promise<void> }) {
  const { api } = useSesion();
  const [id, setId] = useState(nuevoId);
  const [elegidas, setElegidas] = useState<string[]>(() => g.tareas.map((t) => t.tareaId));
  const [propuesta, setPropuesta] = useState<PropuestaPagoContratista | null>(null);
  const [descuentos, setDescuentos] = useState<Record<string, string>>({});
  const [medio, setMedio] = useState<MedioPagoContratista>("TRANSFERENCIA");
  const [fecha, setFecha] = useState(hoyIso);
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresPago>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const tareas = g.tareas.filter((t) => elegidas.includes(t.tareaId));
  const resumen = resumenPago(tareas, descuentos);

  // CA-9.2: la API propone cuánto descontar de cada anticipo para las tareas elegidas.
  useEffect(() => {
    let vivo = true;
    if (!elegidas.length || !g.anticipos.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPropuesta(null);
      setDescuentos({});
      return;
    }
    void pedir<PropuestaPagoContratista>(
      api.POST("/pagos-contratistas/propuesta", { body: { contratistaId: g.contratista.id, tareaIds: elegidas } }),
    )
      .then((p) => {
        if (!vivo) return;
        setPropuesta(p);
        setDescuentos(descuentosEditables(p));
      })
      .catch((e) => vivo && setError(mensajeDeError(e)));
    return () => {
      vivo = false;
    };
  }, [api, g.contratista.id, g.anticipos.length, elegidas]);

  async function registrar() {
    setError(null);
    const r = armarPago({
      id,
      contratistaId: g.contratista.id,
      tareas,
      anticipos: g.anticipos,
      descuentos,
      medio,
      fecha,
      comprobanteId: comprobante?.id ?? null,
      hoy: hoyIso(),
    });
    if ("errores" in r) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const pago = await pedir<PagoContratista>(api.POST("/pagos-contratistas", { body: r.cuerpo }));
      setId(nuevoId());
      setComprobante(null);
      await alRegistrar(pago);
    } catch (e) {
      const motivo = e instanceof ErrorApi ? (e.problema.detalle as { motivo?: string } | undefined)?.motivo : undefined;
      setError(motivo && TEXTO_MOTIVO_DESCUENTO[motivo] ? TEXTO_MOTIVO_DESCUENTO[motivo] : mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  const sugerido = (anticipoId: string) => propuesta?.descuentos.find((d) => d.anticipoId === anticipoId)?.monto;

  return (
    <section aria-label={nombreContratista(g.contratista)} className="flex flex-col gap-4 border p-4">
      <h2 className="flex flex-wrap items-baseline justify-between gap-4 border-b pb-1">
        <span className="font-serif text-2xl">{nombreContratista(g.contratista)}</span>
        <span>{montoParaMostrar(g.total)}</span>
      </h2>

      <div className="text-sm">
        <p className="etiqueta text-tinta/60">Cuenta confirmada</p>
        {g.cuenta && (g.cuenta.cbu || g.cuenta.alias) ? (
          <p>
            {g.cuenta.banco ? `${g.cuenta.banco} · ` : ""}
            {g.cuenta.cbu ? `CBU ${g.cuenta.cbu}` : ""}
            {g.cuenta.cbu && g.cuenta.alias ? " · " : ""}
            {g.cuenta.alias ? `Alias ${g.cuenta.alias}` : ""}
          </p>
        ) : (
          <p className="text-tinta/70">Sin cuenta cargada en el legajo.</p>
        )}
      </div>
      {g.cuenta?.cambioPendiente ? (
        <Aviso>Hay un cambio de CBU pendiente de confirmar: el pago va a la cuenta confirmada de arriba. Confirmalo antes en el legajo si corresponde.</Aviso>
      ) : null}

      <fieldset className="flex flex-col gap-1">
        <legend className="etiqueta text-tinta/60">Tareas</legend>
        {g.tareas.map((t) => (
          <label key={t.tareaId} className="flex min-h-11 items-center gap-3 border-t text-sm">
            <input
              type="checkbox"
              checked={elegidas.includes(t.tareaId)}
              onChange={(e) => setElegidas((xs) => (e.target.checked ? [...xs, t.tareaId] : xs.filter((x) => x !== t.tareaId)))}
            />
            <span className="flex-1">
              {t.titulo}
              <span className="block text-xs text-tinta/60">
                {t.obra.nombre}
                {t.aprobadaEn ? ` · Aprobada el ${diaParaMostrar(t.aprobadaEn.slice(0, 10))}` : ""}
              </span>
            </span>
            <span className="tabular-nums">{montoParaMostrar(t.monto)}</span>
          </label>
        ))}
        {errores.tareas ? <p className="text-xs">{errores.tareas}</p> : null}
      </fieldset>

      {g.anticipos.length ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="etiqueta text-tinta/60">Anticipos a descontar</legend>
          {g.anticipos.map((a) => (
            <div key={a.id} className="grid items-end gap-2 sm:grid-cols-[1fr_12rem]">
              <p className="text-sm">
                {a.tarea ? a.tarea.titulo : a.obra.nombre}
                <span className="block text-xs text-tinta/60">
                  {a.tarea ? `${a.obra.nombre} · ` : ""}
                  {diaParaMostrar(a.fecha)} · Saldo {montoParaMostrar(a.saldo)}
                  {sugerido(a.id) ? ` · Propuesto ${montoParaMostrar(sugerido(a.id))}` : ""}
                </span>
              </p>
              <Campo
                etiqueta="Descontar"
                inputMode="decimal"
                value={descuentos[a.id] ?? ""}
                onChange={(e) => setDescuentos((d) => ({ ...d, [a.id]: e.target.value }))}
                error={errores.porAnticipo?.[a.id]}
              />
            </div>
          ))}
          {errores.descuentos ? <p className="text-xs">{errores.descuentos}</p> : null}
        </fieldset>
      ) : null}

      <dl className="grid grid-cols-3 gap-2 border-t pt-2 text-sm">
        <div>
          <dt className="etiqueta text-tinta/60">Tareas</dt>
          <dd className="tabular-nums">{montoParaMostrar(resumen.total)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Anticipos</dt>
          <dd className="tabular-nums">{montoParaMostrar(resumen.descontado)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">A pagar</dt>
          <dd className="font-medium tabular-nums" aria-live="polite">
            {montoParaMostrar(resumen.monto)}
          </dd>
        </div>
      </dl>

      <div className="grid gap-4 sm:grid-cols-2">
        <Selector
          etiqueta="Medio"
          value={medio}
          onChange={(e) => setMedio(e.target.value as MedioPagoContratista)}
          opciones={(Object.keys(NOMBRE_MEDIO) as MedioPagoContratista[]).map((m) => ({ valor: m, texto: NOMBRE_MEDIO[m] }))}
        />
        <Campo etiqueta="Fecha del pago" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Comprobante (transferencia o recibo firmado)</p>
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        <SubirArchivo
          etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante"}
          destino={{ entidad: "pago-contratista-comprobante", entidadId: g.contratista.id }}
          alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
        />
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <Boton className="self-start" cargando={enviando} disabled={!elegidas.length} onClick={() => void registrar()}>
        Registrar pago
      </Boton>
    </section>
  );
}
