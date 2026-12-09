"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ComparacionVersiones, ResumenPresupuesto } from "@/lib/api/tipos";
import { montoParaMostrar, NOMBRE_ESTADO_PRESUPUESTO } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { useEditor } from "./contexto";

type Cambio = { ambiente: string | null; descripcion: string; cambios?: unknown };

/** CA-16.4 y CA-11.2: el historial de versiones y la comparación entre dos. */
export function Versiones() {
  const { api } = useSesion();
  const { p } = useEditor();
  const cargar = useCallback(() => pedir<ResumenPresupuesto[]>(api.GET("/presupuestos/{id}/versiones", { params: { path: { id: p.id } } })), [api, p.id]);
  const { datos, error } = useCarga(cargar);
  const [otra, setOtra] = useState<string | null>(null);
  const [comparacion, setComparacion] = useState<ComparacionVersiones | null>(null);
  const [errorComparar, setErrorComparar] = useState<string | null>(null);

  async function comparar(otroId: string) {
    setOtra(otroId);
    setErrorComparar(null);
    try {
      // Siempre de la más vieja a la más nueva.
      const otraVersion = datos?.find((v) => v.id === otroId);
      const [a, b] = otraVersion && otraVersion.version < p.version ? [otroId, p.id] : [p.id, otroId];
      setComparacion(
        await pedir<ComparacionVersiones>(api.GET("/presupuestos/{id}/comparar/{otroId}", { params: { path: { id: a, otroId: b } } })),
      );
    } catch (e) {
      setErrorComparar(mensajeDeError(e));
    }
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p className="text-sm text-tinta/50">Cargando…</p>;

  return (
    <div className="flex flex-col gap-4">
      <ol aria-label="Versiones" className="divide-y border-y text-sm">
        {datos.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span>
              {v.id === p.id ? <strong className="font-normal">{v.codigo} (esta)</strong> : <Link href={`/presupuestos/${v.id}`} className="underline underline-offset-4">{v.codigo}</Link>}
              <span className="text-tinta/55"> · {NOMBRE_ESTADO_PRESUPUESTO[v.estado]} · {montoParaMostrar(v.total, v.moneda)}</span>
            </span>
            {v.id !== p.id ? (
              <Boton variante="texto" onClick={() => void comparar(v.id)} aria-pressed={otra === v.id}>
                Comparar con esta
              </Boton>
            ) : null}
          </li>
        ))}
      </ol>
      <Aviso>{errorComparar}</Aviso>
      {comparacion ? <Comparacion c={comparacion} moneda={p.moneda} /> : null}
    </div>
  );
}

function Comparacion({ c, moneda }: { c: ComparacionVersiones; moneda: "ARS" | "USD" }) {
  const grupos: [string, Cambio[]][] = [
    ["Agregados", [...c.items.agregados, ...c.partidas.agregadas]],
    ["Quitados", [...c.items.quitados, ...c.partidas.quitadas]],
    ["Modificados", [...c.items.modificados, ...c.partidas.modificadas]],
  ];
  return (
    <section aria-label="Comparación de versiones" className="flex flex-col gap-3 text-sm">
      <h3 className="text-lg">
        {c.antes.codigo} → {c.despues.codigo}
      </h3>
      {grupos.map(([titulo, lista]) =>
        lista.length ? (
          <div key={titulo}>
            <p className="etiqueta text-tinta/55">{titulo}</p>
            <ul className="list-disc pl-5">
              {lista.map((x, n) => (
                <li key={n}>
                  {x.ambiente ? `${x.ambiente}: ` : ""}
                  {x.descripcion}
                  {x.cambios && typeof x.cambios === "object" ? <span className="text-tinta/55"> ({Object.keys(x.cambios).join(", ")})</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
      {grupos.every(([, l]) => !l.length) ? <p className="text-tinta/60">El contenido es el mismo.</p> : null}
      <p>
        Total: {montoParaMostrar(c.total.antes, moneda)} → {montoParaMostrar(c.total.despues, moneda)}{" "}
        <span className="text-tinta/60">(diferencia {montoParaMostrar(c.total.diferencia, moneda)})</span>
      </p>
    </section>
  );
}
