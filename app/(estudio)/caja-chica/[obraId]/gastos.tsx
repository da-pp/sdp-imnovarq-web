"use client";

// Spec 011 RF-3 (CA-3.1 a CA-3.3, CA-2.3): gastos con su estado y motivo. La
// Arquitecta aprueba deslizando o rechaza con motivo; junto al gasto ve si al
// cargarlo superó el saldo. Rechazado y Reintegrado son finales.
import { useState } from "react";
import { VerArchivo } from "@/components/caja-chica/ver-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { GastoCajaChica } from "@/lib/api/tipos";
import { armarRevision, NOMBRE_ESTADO_GASTO, nombrePersona } from "@/lib/caja-chica";
import { diaParaMostrar } from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

export function ListaGastos({
  gastos,
  puedeAprobar,
  alRevisar,
}: {
  gastos: readonly GastoCajaChica[];
  puedeAprobar: boolean;
  alRevisar: (texto: string) => Promise<void>;
}) {
  return (
    <section aria-label="Gastos" className="flex flex-col gap-3">
      <h2 className="text-2xl">Gastos</h2>
      {gastos.length ? (
        <ul className="flex flex-col gap-3">
          {gastos.map((g) => (
            <Gasto key={g.id} gasto={g} puedeAprobar={puedeAprobar && g.estado === "CARGADO"} alRevisar={alRevisar} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">Todavía no se cargaron gastos.</p>
      )}
    </section>
  );
}

function Gasto({ gasto: g, puedeAprobar, alRevisar }: { gasto: GastoCajaChica; puedeAprobar: boolean; alRevisar: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [errorMotivo, setErrorMotivo] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function revisar(accion: "aprobar" | "rechazar") {
    setError(null);
    const r = armarRevision(accion, g.version, accion === "rechazar" ? motivo : "");
    if ("error" in r) {
      setErrorMotivo(r.error);
      return;
    }
    setErrorMotivo(undefined);
    setEnviando(true);
    try {
      const params = { path: { id: g.id } };
      if (accion === "aprobar") await pedir(api.POST("/caja-chica/gastos/{id}/aprobar", { params, body: r.cuerpo }));
      else await pedir(api.POST("/caja-chica/gastos/{id}/rechazar", { params, body: { version: r.cuerpo.version, motivo: r.cuerpo.motivo! } }));
      await alRevisar(accion === "aprobar" ? `Gasto "${g.concepto}" aprobado.` : `Gasto "${g.concepto}" rechazado.`);
    } catch (e) {
      setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  return (
    <li aria-label={g.concepto} className="flex flex-col gap-2 border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-lg">{g.concepto}</span>
        <span className="font-medium tabular-nums">{montoParaMostrar(g.monto)}</span>
      </div>
      <p className="text-sm text-tinta/70">
        {g.proveedor} · {diaParaMostrar(g.fecha)} · Cargó {nombrePersona(g.cargadoPor)}
      </p>
      <p className="text-sm">
        <span className="etiqueta" data-estado={g.estado}>
          {NOMBRE_ESTADO_GASTO[g.estado]}
        </span>
        {g.revisadoPor ? <span className="text-tinta/60"> · {nombrePersona(g.revisadoPor)}</span> : null}
      </p>
      {g.motivo ? <p className="text-sm">Motivo: {g.motivo}</p> : null}
      {g.superaSaldo ? <Aviso>Al cargarlo superó el saldo (quedó en {montoParaMostrar(g.saldoTrasCarga)}).</Aviso> : null}
      {g.tieneRecibo ? (
        <VerArchivo texto="Ver recibo" pedido={() => api.GET("/caja-chica/gastos/{id}/recibo", { params: { path: { id: g.id }, query: {} }, parseAs: "blob" })} />
      ) : null}
      {puedeAprobar ? (
        <div className="flex flex-col gap-3 border-t pt-3">
          {rechazando ? (
            <>
              <AreaTexto etiqueta="Motivo del rechazo" value={motivo} maxLength={2000} onChange={(e) => setMotivo(e.target.value)} error={errorMotivo} />
              <div className="flex flex-wrap gap-4">
                <Boton cargando={enviando} onClick={() => void revisar("rechazar")}>
                  Confirmar rechazo
                </Boton>
                <Boton variante="texto" type="button" onClick={() => setRechazando(false)}>
                  Cancelar
                </Boton>
              </div>
            </>
          ) : (
            <>
              <Deslizar etiqueta="Deslizá para aprobar" cargando={enviando} alConfirmar={() => void revisar("aprobar")} />
              <Boton variante="secundario" className="self-start" onClick={() => setRechazando(true)}>
                Rechazar
              </Boton>
            </>
          )}
        </div>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
    </li>
  );
}
