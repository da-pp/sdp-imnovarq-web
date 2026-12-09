"use client";

import { useState } from "react";
import { EditorCuotas } from "@/components/presupuestos/editor-cuotas";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Seccion } from "@/components/ui/seccion";
import { pedir } from "@/lib/api/errores";
import type { CuotaPlan, Presupuesto } from "@/lib/api/tipos";
import { cuotasDeFilas, type FilaCuota, filaDeCuota, filaNueva } from "@/lib/cuotas";
import { disparadorEnTexto, montoParaMostrar, porcentajeParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useEditor } from "./contexto";

/** Lo que la API dice que le falta al plan para poder enviarse (CA-10.2, CA-10.3). */
function problemaDelPlan(e: Presupuesto["erroresPlan"][number], moneda: Presupuesto["moneda"]): string {
  switch (e.codigo) {
    case "SENA_REQUERIDA":
      return "La cuota 1 tiene que ser la seña, al aceptar.";
    case "CUOTAS_NO_CORRELATIVAS":
      return "Las cuotas tienen que ir numeradas desde 1, sin saltos.";
    case "PLAN_NO_SUMA_TOTAL":
      return `Las cuotas suman ${montoParaMostrar(e.suma, moneda)} y el total es ${montoParaMostrar(e.total, moneda)}.`;
  }
}

function ListaCuotas({ cuotas, moneda, etiqueta }: { cuotas: CuotaPlan[]; moneda: Presupuesto["moneda"]; etiqueta: string }) {
  return (
    <ol aria-label={etiqueta} className="divide-y border-y text-sm">
      {cuotas.map((c) => (
        <li key={c.numero} className="grid grid-cols-[6rem_1fr_auto] gap-3 py-2">
          <span className="text-tinta/60">{c.numero === 1 ? "Seña" : `Cuota ${c.numero}`}</span>
          <span>
            {disparadorEnTexto(c)}
            {c.porcentaje ? <span className="text-tinta/50"> · {porcentajeParaMostrar(c.porcentaje)}</span> : null}
          </span>
          <span className="text-right tabular-nums">{montoParaMostrar(c.monto, moneda)}</span>
        </li>
      ))}
    </ol>
  );
}

/** RF-10: plan de cuotas; tras una aceptación parcial, el plan propuesto a confirmar. */
export function Plan() {
  const { api } = useSesion();
  const { p, editable, ejecutar } = useEditor();
  const [filas, setFilas] = useState<FilaCuota[]>(() => (p.cuotas.length ? p.cuotas.map(filaDeCuota) : [filaNueva(0)]));
  const [errores, setErrores] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    const r = cuotasDeFilas(filas);
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setGuardando(true);
    setOk(false);
    const e = await ejecutar(() => pedir(api.PUT("/presupuestos/{id}/cuotas", { params: { path: { id: p.id } }, body: { cuotas: r.cuotas } })));
    setGuardando(false);
    setError(e);
    setOk(!e);
  }

  if (p.planPendienteDeConfirmar) return <ConfirmarPlan />;

  return (
    <Seccion titulo="Plan de cuotas" descripcion={editable ? "La suma de las cuotas tiene que dar el total para poder enviarlo." : undefined}>
      {editable ? (
        <>
          <EditorCuotas filas={filas} errores={errores} alCambiar={setFilas} />
          {p.cuotas.length ? <ListaCuotas cuotas={p.cuotas} moneda={p.moneda} etiqueta="Plan guardado" /> : null}
          {!p.planValido && p.cuotas.length ? (
            <Aviso>
              {p.erroresPlan.map((e) => (
                <span key={e.codigo} className="block">
                  {problemaDelPlan(e, p.moneda)}
                </span>
              ))}
            </Aviso>
          ) : null}
          <Aviso>{error}</Aviso>
          {ok && p.planValido ? <Aviso tipo="exito">Plan guardado.</Aviso> : null}
          <Boton variante="secundario" className="self-start" cargando={guardando} onClick={() => void guardar()}>
            Guardar plan
          </Boton>
        </>
      ) : (
        <ListaCuotas cuotas={p.cuotas} moneda={p.moneda} etiqueta="Cuotas" />
      )}
    </Seccion>
  );
}

/** CA-10.4: el plan recalculado en proporción a lo aceptado; se confirma tal cual o ajustado. */
function ConfirmarPlan() {
  const { api } = useSesion();
  const { p, ejecutar } = useEditor();
  const [ajustar, setAjustar] = useState(false);
  const [filas, setFilas] = useState<FilaCuota[]>(() =>
    (p.planPropuesto ?? []).map((c) => filaDeCuota({ ...c, monto: c.monto, porcentaje: null })),
  );
  const [errores, setErrores] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function confirmar() {
    let body = {};
    if (ajustar) {
      const r = cuotasDeFilas(filas);
      if ("errores" in r) return setErrores(r.errores);
      setErrores({});
      body = { cuotas: r.cuotas };
    }
    setOcupado(true);
    setError(await ejecutar(() => pedir(api.POST("/presupuestos/{id}/confirmar-plan", { params: { path: { id: p.id } }, body }))));
    setOcupado(false);
  }

  return (
    <Seccion
      titulo="Plan de cuotas a confirmar"
      descripcion={`El cliente aceptó ${montoParaMostrar(p.totales.totalAceptado, p.moneda)}. El plan se recalculó en proporción; la seña se habilita cuando lo confirmás.`}
    >
      {ajustar ? (
        <EditorCuotas filas={filas} errores={errores} alCambiar={setFilas} />
      ) : (
        <ListaCuotas cuotas={p.planPropuesto ?? []} moneda={p.moneda} etiqueta="Plan propuesto" />
      )}
      <Aviso>{error}</Aviso>
      <div className="flex flex-wrap gap-3">
        <Boton cargando={ocupado} onClick={() => void confirmar()}>
          {ajustar ? "Confirmar el plan ajustado" : "Confirmar plan"}
        </Boton>
        <Boton variante="secundario" onClick={() => setAjustar(!ajustar)}>
          {ajustar ? "Usar el propuesto" : "Ajustar"}
        </Boton>
      </div>
    </Seccion>
  );
}
