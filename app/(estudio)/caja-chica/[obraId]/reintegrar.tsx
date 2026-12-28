"use client";

// Spec 011 RF-4 (CA-4.1, H6): Administración reintegra uno o varios gastos
// aprobados (tienen recibo por construcción). El total es la suma exacta de
// los elegidos, de solo lectura; la API lo vuelve a calcular.
import { useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { GastoCajaChica, MedioReintegroCajaChica, ReintegroCajaChicaRegistrado } from "@/lib/api/tipos";
import { armarReintegro, type ErroresReintegro, NOMBRE_MEDIO_REINTEGRO, totalReintegro } from "@/lib/caja-chica";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

export function Reintegrar({
  fondoId,
  obraId,
  gastos,
  alCancelar,
  alRegistrar,
}: {
  fondoId: string;
  obraId: string;
  gastos: readonly GastoCajaChica[];
  alCancelar: () => void;
  alRegistrar: (monto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [elegidos, setElegidos] = useState<string[]>(() => gastos.map((g) => g.id));
  const [medio, setMedio] = useState<MedioReintegroCajaChica>("TRANSFERENCIA");
  const [fecha, setFecha] = useState(hoyIso);
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [errores, setErrores] = useState<ErroresReintegro>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function registrar() {
    setError(null);
    const r = armarReintegro({ id, gastoIds: elegidos, medio, fecha, comprobanteId: comprobante?.id ?? null, hoy: hoyIso() });
    if ("errores" in r) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const res = await pedir<ReintegroCajaChicaRegistrado>(
        api.POST("/caja-chica/fondos/{id}/reintegros", { params: { path: { id: fondoId } }, body: r.cuerpo }),
      );
      await alRegistrar(res.reintegro.monto);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Reintegrar" className="flex flex-col gap-4 border p-4">
      <h2 className="text-2xl">Reintegrar</h2>
      {gastos.length ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="etiqueta text-tinta/60">Gastos aprobados</legend>
          {gastos.map((g) => (
            <label key={g.id} className="flex min-h-11 items-center gap-3 border-t text-sm">
              <input
                type="checkbox"
                checked={elegidos.includes(g.id)}
                onChange={(e) => setElegidos((xs) => (e.target.checked ? [...xs, g.id] : xs.filter((x) => x !== g.id)))}
              />
              <span className="flex-1">
                {g.concepto}
                <span className="block text-xs text-tinta/60">
                  {g.proveedor} · {diaParaMostrar(g.fecha)}
                </span>
              </span>
              <span className="tabular-nums">{montoParaMostrar(g.monto)}</span>
            </label>
          ))}
          {errores.gastos ? <p className="text-xs">{errores.gastos}</p> : null}
        </fieldset>
      ) : (
        <p className="text-sm text-tinta/70">No hay gastos aprobados para reintegrar.</p>
      )}
      <p className="flex justify-between border-t pt-2">
        <span className="etiqueta text-tinta/60">Total a reintegrar</span>
        <output aria-live="polite" className="font-medium tabular-nums">
          {montoParaMostrar(totalReintegro(gastos, elegidos))}
        </output>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Selector
          etiqueta="Medio"
          value={medio}
          onChange={(e) => setMedio(e.target.value as MedioReintegroCajaChica)}
          opciones={(Object.keys(NOMBRE_MEDIO_REINTEGRO) as MedioReintegroCajaChica[]).map((m) => ({ valor: m, texto: NOMBRE_MEDIO_REINTEGRO[m] }))}
        />
        <Campo etiqueta="Fecha del reintegro" type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value)} error={errores.fecha} />
      </div>
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Comprobante (transferencia o recibo firmado)</p>
        {comprobante ? <p className="text-sm">Subido: {comprobante.nombre}</p> : null}
        <SubirArchivo
          etiqueta={comprobante ? "Cambiar comprobante" : "Subir comprobante"}
          destino={{ entidad: "caja-chica-comprobante", entidadId: obraId }}
          alSubir={(archivoId, nombre) => setComprobante({ id: archivoId, nombre })}
        />
        {errores.comprobante ? <p className="text-xs">{errores.comprobante}</p> : null}
      </div>
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={enviando} disabled={!gastos.length} onClick={() => void registrar()}>
          Registrar reintegro
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
