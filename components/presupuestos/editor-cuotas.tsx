"use client";

import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import type { DisparadorTipo } from "@/lib/api/tipos";
import { type FilaCuota, filaNueva } from "@/lib/cuotas";
import { NOMBRE_DISPARADOR } from "@/lib/presupuestos";

const DISPARADORES = (Object.keys(NOMBRE_DISPARADOR) as DisparadorTipo[]).map((valor) => ({ valor, texto: NOMBRE_DISPARADOR[valor] }));

/**
 * CA-10.1, CA-10.2: cuotas con monto o porcentaje y su disparador. La
 * primera es siempre la seña, al aceptar. Controlado: el padre guarda.
 */
export function EditorCuotas({
  filas,
  errores = {},
  alCambiar,
  deshabilitado,
}: {
  filas: FilaCuota[];
  errores?: Record<number, string>;
  alCambiar: (filas: FilaCuota[]) => void;
  deshabilitado?: boolean;
}) {
  const cambiar = (i: number, c: Partial<FilaCuota>) => alCambiar(filas.map((f, j) => (j === i ? { ...f, ...c } : f)));
  return (
    <div className="flex flex-col gap-4">
      <ol aria-label="Cuotas" className="flex flex-col gap-4">
        {filas.map((f, i) => (
          <li key={i} className="flex flex-col gap-3 border-l-2 border-tinta/15 pl-4">
            <div className="flex flex-wrap items-end gap-4">
              <span className="etiqueta min-h-11 content-center text-tinta/60">{i === 0 ? "Cuota 1 · seña" : `Cuota ${i + 1}`}</span>
              <Selector
                etiqueta="Tipo"
                value={f.modo}
                disabled={deshabilitado}
                onChange={(e) => cambiar(i, { modo: e.target.value as FilaCuota["modo"] })}
                opciones={[
                  { valor: "porcentaje", texto: "% del total" },
                  { valor: "monto", texto: "Monto fijo" },
                ]}
              />
              <Campo
                etiqueta={f.modo === "monto" ? "Monto" : "Porcentaje"}
                inputMode="decimal"
                className="w-32"
                value={f.valor}
                disabled={deshabilitado}
                onChange={(e) => cambiar(i, { valor: e.target.value })}
              />
              {i === 0 ? (
                <span className="min-h-11 content-center text-sm text-tinta/60">Al aceptar</span>
              ) : (
                <Selector
                  etiqueta="Cuándo"
                  value={f.disparadorTipo}
                  disabled={deshabilitado}
                  onChange={(e) => cambiar(i, { disparadorTipo: e.target.value as DisparadorTipo })}
                  opciones={DISPARADORES.filter((d) => d.valor !== "AL_ACEPTAR")}
                />
              )}
              {f.disparadorTipo === "FECHA" ? (
                <Campo etiqueta="Fecha" type="date" value={f.fecha} disabled={deshabilitado} onChange={(e) => cambiar(i, { fecha: e.target.value })} />
              ) : null}
              {f.disparadorTipo === "HITO_CRONOGRAMA" || f.disparadorTipo === "HITO_EVENTO" ? (
                <Campo
                  etiqueta="Hito"
                  placeholder={f.disparadorTipo === "HITO_EVENTO" ? "Contra entrega" : "Fin de demolición"}
                  value={f.hito}
                  maxLength={200}
                  disabled={deshabilitado}
                  onChange={(e) => cambiar(i, { hito: e.target.value })}
                />
              ) : null}
              {f.disparadorTipo === "RELATIVO" ? (
                <>
                  <Campo
                    etiqueta="Días"
                    inputMode="numeric"
                    className="w-20"
                    value={f.dias}
                    disabled={deshabilitado}
                    onChange={(e) => cambiar(i, { dias: e.target.value })}
                  />
                  <Campo
                    etiqueta="Desde"
                    placeholder="El anticipo"
                    value={f.desde}
                    maxLength={200}
                    disabled={deshabilitado}
                    onChange={(e) => cambiar(i, { desde: e.target.value })}
                  />
                </>
              ) : null}
              {i > 0 && !deshabilitado ? (
                <Boton variante="texto" type="button" onClick={() => alCambiar(filas.filter((_, j) => j !== i))} aria-label={`Quitar la cuota ${i + 1}`}>
                  Quitar
                </Boton>
              ) : null}
            </div>
            {errores[i] ? (
              <p role="alert" className="text-xs text-tinta">
                {errores[i]}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      {!deshabilitado && filas.length < 60 ? (
        <Boton type="button" variante="secundario" className="self-start" onClick={() => alCambiar([...filas, filaNueva(filas.length)])}>
          Agregar cuota
        </Boton>
      ) : null}
    </div>
  );
}
