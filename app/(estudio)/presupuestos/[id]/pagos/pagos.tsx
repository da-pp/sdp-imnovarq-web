"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { EditorCuotas } from "@/components/presupuestos/editor-cuotas";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { EjecutadoVsPagado, HistorialPlan, PlanEnCurso } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_CUOTA, planConFijas, sumaDeMontos } from "@/lib/cobros";
import { cuotasDeFilas, type FilaCuota, filaDeCuota } from "@/lib/cuotas";
import { disparadorEnTexto, montoParaMostrar, porcentajeParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Datos = { plan: PlanEnCurso; historial: HistorialPlan; avance: EjecutadoVsPagado };

/** RF-7 y RF-9: el plan en curso, su historial y el ejecutado contra lo pagado. */
export function PagosDelPresupuesto() {
  const { api } = useSesion();
  const { id } = useParams<{ id: string }>();
  const cargar = useCallback(async (): Promise<Datos> => {
    const path = { params: { path: { id } } };
    const [plan, historial, avance] = await Promise.all([
      pedir<PlanEnCurso>(api.GET("/presupuestos/{id}/plan-en-curso", path)),
      pedir<HistorialPlan>(api.GET("/presupuestos/{id}/plan-en-curso/historial", path)),
      pedir<EjecutadoVsPagado>(api.GET("/presupuestos/{id}/ejecutado-vs-pagado", path)),
    ]);
    return { plan, historial, avance };
  }, [api, id]);
  const { datos, error, cargando, recargar } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="flex flex-col">
      <header className="pb-6">
        <Link href={`/presupuestos/${id}`} className="etiqueta text-tinta/60 hover:text-salvia">
          ← Presupuesto
        </Link>
        <h1 className="mt-2 font-serif text-4xl">Pagos</h1>
      </header>
      <Avance a={datos.avance} />
      {/* key: tras guardar, el editor arranca de nuevo desde el plan vigente. */}
      <EditarPlan key={datos.plan.version} plan={datos.plan} moneda={datos.avance.moneda} alGuardar={recargar} />
      <Historial h={datos.historial} moneda={datos.avance.moneda} />
    </div>
  );
}

function Avance({ a }: { a: EjecutadoVsPagado }) {
  return (
    <Seccion titulo="Ejecutado contra pagado" descripcion={`Se avisa cuando lo pagado supera a lo ejecutado en más de ${a.umbralPct} puntos.`}>
      <dl className="grid gap-4 sm:grid-cols-3">
        <div>
          <dt className="etiqueta text-tinta/60">Ejecutado</dt>
          <dd className="font-serif text-3xl tabular-nums">{porcentajeParaMostrar(a.ejecutadoPct)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Pagado</dt>
          <dd className="font-serif text-3xl tabular-nums">{porcentajeParaMostrar(a.pagadoPct)}</dd>
          <dd className="text-sm text-tinta/55">
            {montoParaMostrar(a.pagado, a.moneda)} de {montoParaMostrar(a.total, a.moneda)}
          </dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Diferencia</dt>
          <dd className="font-serif text-3xl tabular-nums">{porcentajeParaMostrar(a.diferenciaPct)}</dd>
        </div>
      </dl>
      {a.alerta ? <Aviso>Lo pagado va {porcentajeParaMostrar(a.diferenciaPct)} por delante de lo ejecutado.</Aviso> : null}
    </Seccion>
  );
}

function EditarPlan({ plan, moneda, alGuardar }: { plan: PlanEnCurso; moneda: EjecutadoVsPagado["moneda"]; alGuardar: () => Promise<void> }) {
  const { api } = useSesion();
  const fijas = plan.cuotas.filter((c) => !c.editable);
  const [filas, setFilas] = useState<FilaCuota[]>(() => plan.cuotas.filter((c) => c.editable).map((c) => filaDeCuota({ ...c, porcentaje: null })));
  const [errores, setErrores] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const total = sumaDeMontos(plan.cuotas.map((c) => c.monto));

  async function guardar() {
    // El plan en curso se edita en montos: el total queda fijo (CA-7.1).
    const r = cuotasDeFilas(filas.map((f) => ({ ...f, modo: "monto" })));
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    const cuotas = planConFijas(
      fijas.map((c) => ({ ...c, disparadorValor: c.disparadorValor ?? undefined })),
      r.cuotas.map((c) => ({ ...c, monto: c.monto ?? "" })),
    );
    if (sumaDeMontos(cuotas.map((c) => c.monto)) !== total) {
      return setError(`Las cuotas tienen que sumar ${montoParaMostrar(total, moneda)}, como el plan actual.`);
    }
    setGuardando(true);
    setError(null);
    setOk(false);
    try {
      await pedir(api.PUT("/presupuestos/{id}/plan-en-curso", { params: { path: { id: plan.presupuestoId } }, body: { version: plan.version, cuotas } }));
      setOk(true);
      await alGuardar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Seccion titulo="Plan en curso" descripcion={`Total ${montoParaMostrar(total, moneda)}. Las cuotas pagadas o en validación no se cambian.`}>
      {fijas.length ? (
        <ol aria-label="Cuotas que no se cambian" className="divide-y border-y text-sm">
          {fijas.map((c) => (
            <li key={c.id} className="grid grid-cols-[6rem_1fr_auto_8rem] gap-3 py-2">
              <span className="text-tinta/60">{c.numero === 1 ? "Seña" : `Cuota ${c.numero}`}</span>
              <span>{disparadorEnTexto(c)}</span>
              <span className="text-right tabular-nums">{montoParaMostrar(c.monto, moneda)}</span>
              <span className="etiqueta text-right">{NOMBRE_ESTADO_CUOTA[c.estado]}</span>
            </li>
          ))}
        </ol>
      ) : null}
      {filas.length || fijas.length ? (
        <EditorCuotas filas={filas} errores={errores} alCambiar={setFilas} />
      ) : (
        <p className="text-sm text-tinta/55">El presupuesto no tiene cuotas.</p>
      )}
      <Aviso>{error}</Aviso>
      {ok ? <Aviso tipo="exito">Plan actualizado. Le avisamos al cliente y a Administración.</Aviso> : null}
      <Boton variante="secundario" className="self-start" cargando={guardando} onClick={() => void guardar()}>
        Guardar cambios
      </Boton>
    </Seccion>
  );
}

function Historial({ h, moneda }: { h: HistorialPlan; moneda: EjecutadoVsPagado["moneda"] }) {
  if (!h.length) return null;
  const texto = (c: HistorialPlan[number]["cambios"][number]["antes"]) =>
    c ? `${montoParaMostrar(c.monto, moneda)}, ${disparadorEnTexto(c)}` : null;
  return (
    <Seccion titulo="Cambios del plan">
      <ol aria-label="Historial del plan" className="flex flex-col gap-4 text-sm">
        {h.map((v) => (
          <li key={v.version}>
            <p className="text-tinta/60">{fechaHora(v.fecha)}</p>
            <ul className="mt-1">
              {v.cambios.map((c) => (
                <li key={c.numero}>
                  Cuota {c.numero}: {texto(c.antes) ?? "nueva"} → {texto(c.despues) ?? "se quita"}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </Seccion>
  );
}
