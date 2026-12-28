"use client";

// Spec 012 (CA-2.3, CA-2.5, CA-3.1, CA-3.2, CA-4.1, CA-4.2): solicitudes,
// gastos y movimientos de la cuenta del cliente, con estado, motivo, ticket,
// comprobante y recibo. El estudio y el portal usan las mismas listas; aceptar,
// aprobar y rechazar aparecen solo si `puedo.decidir` (titular o contacto
// Completo) y el estado lo admite.
import { useState } from "react";
import { VerArchivo } from "@/components/caja-chica/ver-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { GastoCliente, Moneda, MovimientoCuentaCliente, SolicitudGastoCliente } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import {
  accionesGasto,
  accionesSolicitud,
  armarRechazo,
  NOMBRE_A_NOMBRE_DE,
  NOMBRE_ESTADO_GASTO_CLIENTE,
  NOMBRE_ESTADO_MOVIMIENTO,
  NOMBRE_ESTADO_SOLICITUD_GASTO,
  NOMBRE_MEDIO_CUENTA,
  NOMBRE_TIPO_MOVIMIENTO,
} from "@/lib/gastos-cliente";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

type MonedaDe = (cuentaId: string) => Moneda;
type AlHacer = (texto: string) => Promise<void>;

/** Aceptar o aprobar deslizando; rechazar con motivo (H3, CA-2.5). */
function Decidir({
  textoSi,
  alSi,
  alNo,
}: {
  textoSi: string;
  alSi: () => Promise<void>;
  alNo: (motivo: string) => Promise<void>;
}) {
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [errorMotivo, setErrorMotivo] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function hacer(f: () => Promise<void>) {
    setError(null);
    setEnviando(true);
    try {
      await f();
    } catch (e) {
      setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-3">
      {rechazando ? (
        <>
          <AreaTexto etiqueta="Motivo del rechazo" value={motivo} maxLength={2000} onChange={(e) => setMotivo(e.target.value)} error={errorMotivo} />
          <div className="flex flex-wrap gap-4">
            <Boton
              cargando={enviando}
              onClick={() => {
                const r = armarRechazo(0, motivo);
                if ("error" in r) return setErrorMotivo(r.error);
                setErrorMotivo(undefined);
                void hacer(() => alNo(r.cuerpo.motivo));
              }}
            >
              Confirmar rechazo
            </Boton>
            <Boton variante="texto" type="button" onClick={() => setRechazando(false)}>
              Cancelar
            </Boton>
          </div>
        </>
      ) : (
        <>
          <Deslizar etiqueta={textoSi} cargando={enviando} alConfirmar={() => void hacer(alSi)} />
          <Boton variante="secundario" className="self-start" onClick={() => setRechazando(true)}>
            Rechazar
          </Boton>
        </>
      )}
      {error ? <Aviso>{error}</Aviso> : null}
    </div>
  );
}

function Estado({ estado, texto }: { estado: string; texto: string }) {
  return (
    <span className="etiqueta" data-estado={estado}>
      {texto}
    </span>
  );
}

export function ListaSolicitudes({
  solicitudes,
  monedaDe,
  decidir,
  alHacer,
  vacio = "Todavía no se pidieron aprobaciones.",
}: {
  solicitudes: readonly SolicitudGastoCliente[];
  monedaDe: MonedaDe;
  decidir: boolean;
  alHacer: AlHacer;
  vacio?: string;
}) {
  const { api } = useSesion();
  if (!solicitudes.length) return <p className="text-sm text-tinta/60">{vacio}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {solicitudes.map((s) => {
        const moneda = monedaDe(s.cuentaId);
        const params = { path: { id: s.id } };
        return (
          <li key={s.id} aria-label={`Solicitud: ${s.concepto}`} className="flex flex-col gap-2 border p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-lg">{s.concepto}</span>
              <span className="font-medium tabular-nums">{montoParaMostrar(s.montoEstimado, moneda)}</span>
            </div>
            <p className="text-sm text-tinta/70">
              Monto estimado{s.proveedor ? ` · ${s.proveedor}` : ""}
              {s.respondidaEn ? ` · Respondida el ${diaParaMostrar(s.respondidaEn)}` : ""}
            </p>
            {s.nota ? <p className="text-sm">{s.nota}</p> : null}
            <p className="text-sm">
              <Estado estado={s.estado} texto={NOMBRE_ESTADO_SOLICITUD_GASTO[s.estado]} />
              {s.estado === "APROBADA" ? <span className="text-tinta/60">{s.gastoId ? " · Ya se compró" : " · Lista para comprar"}</span> : null}
            </p>
            {s.motivo ? <p className="text-sm">Motivo: {s.motivo}</p> : null}
            {accionesSolicitud(s, { decidir }).decidir ? (
              <Decidir
                textoSi="Deslizá para aprobar"
                alSi={async () => {
                  await pedir(api.POST("/solicitudes-gasto/{id}/aprobar", { params, body: { version: s.version } }));
                  await alHacer(`Aprobaste "${s.concepto}".`);
                }}
                alNo={async (motivo) => {
                  await pedir(api.POST("/solicitudes-gasto/{id}/rechazar", { params, body: { version: s.version, motivo } }));
                  await alHacer(`Rechazaste "${s.concepto}".`);
                }}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function ListaGastos({
  gastos,
  monedaDe,
  decidir,
  alHacer,
  vacio = "Todavía no se cargaron gastos.",
}: {
  gastos: readonly GastoCliente[];
  monedaDe: MonedaDe;
  decidir: boolean;
  alHacer: AlHacer;
  vacio?: string;
}) {
  const { api } = useSesion();
  if (!gastos.length) return <p className="text-sm text-tinta/60">{vacio}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {gastos.map((g) => {
        const moneda = monedaDe(g.cuentaId);
        const params = { path: { id: g.id } };
        return (
          <li key={g.id} aria-label={`Gasto: ${g.concepto}`} className="flex flex-col gap-2 border p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-lg">{g.concepto}</span>
              <span className="font-medium tabular-nums">{montoParaMostrar(g.monto, moneda)}</span>
            </div>
            {g.montoEstimado ? (
              <p className="text-sm text-tinta/70">
                Aprobado por {montoParaMostrar(g.montoEstimado, moneda)} · Costó {montoParaMostrar(g.monto, moneda)}
              </p>
            ) : null}
            <p className="text-sm text-tinta/70">
              {g.proveedor} · {diaParaMostrar(g.fecha)}
              {g.aNombreDe ? ` · ${NOMBRE_A_NOMBRE_DE[g.aNombreDe]}` : ""}
              {g.origen === "COMPRA_MATERIAL" ? " · Compra de materiales" : ""}
            </p>
            <p className="text-sm">
              <Estado estado={g.estado} texto={NOMBRE_ESTADO_GASTO_CLIENTE[g.estado]} />
              {g.estado === "PENDIENTE_ACEPTACION" ? <span className="text-tinta/60"> · Sin ticket: no suma hasta que se acepte</span> : null}
            </p>
            {g.motivo ? <p className="text-sm">Motivo: {g.motivo}</p> : null}
            {g.tieneTicket ? (
              <VerArchivo
                texto="Ver ticket"
                pedido={() => api.GET("/gastos-cliente/{id}/ticket", { params: { path: { id: g.id }, query: {} }, parseAs: "blob" })}
              />
            ) : null}
            {accionesGasto(g, { decidir }).decidir ? (
              <Decidir
                textoSi="Deslizá para aceptar"
                alSi={async () => {
                  await pedir(api.POST("/gastos-cliente/{id}/aceptar", { params, body: { version: g.version } }));
                  await alHacer(`Aceptaste "${g.concepto}".`);
                }}
                alNo={async (motivo) => {
                  await pedir(api.POST("/gastos-cliente/{id}/rechazar", { params, body: { version: g.version, motivo } }));
                  await alHacer(`Rechazaste "${g.concepto}".`);
                }}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function ListaMovimientos({
  movimientos,
  monedaDe,
  vacio = "Todavía no hubo pagos ni depósitos.",
}: {
  movimientos: readonly MovimientoCuentaCliente[];
  monedaDe: MonedaDe;
  vacio?: string;
}) {
  const { api } = useSesion();
  if (!movimientos.length) return <p className="text-sm text-tinta/60">{vacio}</p>;
  return (
    <ul className="divide-y border-y text-sm">
      {movimientos.map((m) => {
        const moneda = monedaDe(m.cuentaId);
        const params = { path: { id: m.id } };
        return (
          <li key={m.id} aria-label={`${NOMBRE_TIPO_MOVIMIENTO[m.tipo]} del ${diaParaMostrar(m.fecha)}`} className="flex flex-col gap-1 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                {NOMBRE_TIPO_MOVIMIENTO[m.tipo]} · {diaParaMostrar(m.fecha)} · {NOMBRE_MEDIO_CUENTA[m.medio]}
              </span>
              <span className="tabular-nums">{montoParaMostrar(m.monto ?? m.montoDeclarado, moneda)}</span>
            </div>
            <p>
              <Estado estado={m.estado} texto={NOMBRE_ESTADO_MOVIMIENTO[m.estado]} />
              {m.monto && m.monto !== m.montoDeclarado ? (
                <span className="text-tinta/60"> · Declarado {montoParaMostrar(m.montoDeclarado, moneda)}</span>
              ) : null}
              {m.fechaAcreditacion ? <span className="text-tinta/60"> · Acreditado el {diaParaMostrar(m.fechaAcreditacion)}</span> : null}
            </p>
            {m.motivo ? <p>Motivo: {m.motivo}</p> : null}
            <span className="flex flex-wrap gap-4">
              {m.tieneComprobante ? (
                <VerArchivo pedido={() => api.GET("/movimientos-cuenta/{id}/comprobante", { params, parseAs: "blob" })} />
              ) : null}
              {m.recibo ? (
                <VerArchivo
                  texto={`Ver recibo ${m.recibo.numero}`}
                  pedido={() => api.GET("/movimientos-cuenta/{id}/recibo", { params, parseAs: "blob" })}
                />
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
