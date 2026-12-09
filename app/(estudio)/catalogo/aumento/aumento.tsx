"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { AumentoMasivo, CampoAumento, Rubro, VistaPreviaAumento } from "@/lib/api/tipos";
import { montoParaMostrar, NOMBRE_CAMPO_AUMENTO } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const CAMPOS = Object.keys(NOMBRE_CAMPO_AUMENTO) as CampoAumento[];

/**
 * RF-2: aumento porcentual por rubro. Primero la vista previa (CA-2.2); al
 * aplicarlo, los borradores afectados para elegir cuáles actualizar (CA-2.4).
 */
export function Aumento() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<Rubro[]>(api.GET("/rubros")), [api]);
  const { datos: rubros, error: errorCarga } = useCarga(cargar);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [campos, setCampos] = useState<Set<CampoAumento>>(new Set(["precioMo", "precioMat"]));
  const [porcentaje, setPorcentaje] = useState("");
  const [vista, setVista] = useState<VistaPreviaAumento | null>(null);
  const [aplicado, setAplicado] = useState<AumentoMasivo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const pct = porcentaje.trim().replace(",", ".");
  const pctValido = /^\d{1,4}(\.\d{1,3})?$/.test(pct) && Number(pct) > 0;
  const cuerpo = { rubroIds: [...elegidos], porcentaje: pct, campos: [...campos] };
  const listo = pctValido && elegidos.size > 0 && campos.size > 0;

  const alternar = <T,>(set: Set<T>, v: T) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    setVista(null);
    return n;
  };

  async function previsualizar() {
    setOcupado(true);
    setError(null);
    try {
      setVista(await pedir<VistaPreviaAumento>(api.POST("/aumentos-masivos/vista-previa", { body: cuerpo })));
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  async function aplicar() {
    setOcupado(true);
    setError(null);
    try {
      setAplicado(await pedir<AumentoMasivo>(api.POST("/aumentos-masivos", { body: cuerpo })));
      setVista(null);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  if (errorCarga) return <Aviso>{errorCarga}</Aviso>;
  if (aplicado) return <Borradores aumento={aplicado} alTerminar={() => setAplicado(null)} />;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <p className="text-sm text-tinta/60">
        El aumento cambia el catálogo. Los presupuestos enviados o aceptados no cambian; después elegís qué borradores actualizar.
      </p>
      <fieldset className="flex flex-col gap-2">
        <legend className="etiqueta mb-2 text-tinta/60">Rubros</legend>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
          {(rubros ?? []).map((r) => (
            <label key={r.id} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-5"
                checked={elegidos.has(r.id)}
                onChange={() => setElegidos(alternar(elegidos, r.id))}
              />
              {r.nombre}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="etiqueta mb-2 text-tinta/60">Aplicar a</legend>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {CAMPOS.map((c) => (
            <label key={c} className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-5" checked={campos.has(c)} onChange={() => setCampos(alternar(campos, c))} />
              {NOMBRE_CAMPO_AUMENTO[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <Campo
        etiqueta="Porcentaje de aumento"
        inputMode="decimal"
        value={porcentaje}
        className="max-w-48"
        error={porcentaje && !pctValido ? "Un porcentaje mayor que cero, por ejemplo 8,5" : undefined}
        onChange={(e) => {
          setPorcentaje(e.target.value);
          setVista(null);
        }}
      />
      <Aviso>{error}</Aviso>
      <div>
        <Boton variante="secundario" disabled={!listo} cargando={ocupado && !vista} onClick={() => void previsualizar()}>
          Ver vista previa
        </Boton>
      </div>

      {vista ? (
        <Seccion titulo="Vista previa" descripcion={`${vista.itemsAfectados} ítems cambian. Algunos ejemplos:`}>
          {vista.ejemplos.length ? (
            <ul aria-label="Ejemplos del aumento" className="divide-y border-y text-sm">
              {vista.ejemplos.map((x) => (
                <li key={`${x.itemId}-${x.campo}`} className="grid grid-cols-1 gap-1 py-2 sm:grid-cols-[1fr_12rem_14rem]">
                  <span>{x.descripcion}</span>
                  <span className="text-tinta/60">{NOMBRE_CAMPO_AUMENTO[x.campo]}</span>
                  <span className="tabular-nums">
                    {montoParaMostrar(x.antes)} → {montoParaMostrar(x.despues)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <div>
            <Boton disabled={!vista.itemsAfectados} cargando={ocupado} onClick={() => void aplicar()}>
              Aplicar aumento
            </Boton>
          </div>
        </Seccion>
      ) : null}
    </div>
  );
}

/** CA-2.4: los borradores afectados; se actualizan solo los elegidos. */
function Borradores({ aumento, alTerminar }: { aumento: AumentoMasivo; alTerminar: () => void }) {
  const { api } = useSesion();
  const [elegidos, setElegidos] = useState<Set<string>>(new Set(aumento.borradoresAfectados.map((b) => b.id)));
  const [hecho, setHecho] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function actualizar() {
    setOcupado(true);
    setError(null);
    try {
      const r = await pedir<{ actualizados: string[] }>(api.POST("/presupuestos/actualizar-precios", { body: { ids: [...elegidos] } }));
      setHecho(r.actualizados.length);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Aviso tipo="exito">Aumento aplicado a {aumento.itemsAfectados} ítems del catálogo.</Aviso>
      {aumento.borradoresAfectados.length === 0 ? (
        <p className="text-sm text-tinta/60">Ningún borrador usa esos ítems.</p>
      ) : hecho != null ? (
        <Aviso tipo="exito">{hecho === 1 ? "Se actualizó 1 borrador." : `Se actualizaron ${hecho} borradores.`}</Aviso>
      ) : (
        <>
          <p>Estos borradores usan ítems que cambiaron. Elegí cuáles pasar a los precios nuevos:</p>
          <ul aria-label="Borradores afectados" className="divide-y border-y">
            {aumento.borradoresAfectados.map((b) => (
              <li key={b.id}>
                <label className="flex min-h-11 items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={elegidos.has(b.id)}
                    onChange={() => {
                      const n = new Set(elegidos);
                      if (n.has(b.id)) n.delete(b.id);
                      else n.add(b.id);
                      setElegidos(n);
                    }}
                  />
                  <span>
                    {b.codigo} · {b.objeto}
                  </span>
                  <Link href={`/presupuestos/${b.id}`} className="etiqueta ml-auto text-tinta/55 hover:text-tinta">
                    Abrir
                  </Link>
                </label>
              </li>
            ))}
          </ul>
          <Aviso>{error}</Aviso>
          <div>
            <Boton disabled={elegidos.size === 0} cargando={ocupado} onClick={() => void actualizar()}>
              Actualizar los elegidos
            </Boton>
          </div>
        </>
      )}
      <Boton variante="texto" className="self-start" onClick={alTerminar}>
        Hacer otro aumento
      </Boton>
    </div>
  );
}
