"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EstadoObra, ObraDeLista } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const ESTADOS = Object.keys(NOMBRE_ESTADO_OBRA) as EstadoObra[];

/** CA-8.3: las obras como carpetas en un estante, por estado y fin estimado. */
export function Estante() {
  const { api } = useSesion();
  const router = useRouter();
  const filtro = useSearchParams().get("estado") as EstadoObra | null;
  const estado = filtro && ESTADOS.includes(filtro) ? filtro : undefined;
  const cargar = useCallback(
    () => pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: { estado } } })),
    [api, estado],
  );
  const { datos, error, cargando } = useCarga(cargar);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etiqueta text-salvia">Estudio</p>
          <h1 className="font-serif text-4xl">Obras</h1>
        </div>
        <Selector
          etiqueta="Estado"
          value={estado ?? ""}
          onChange={(e) => router.replace(e.target.value ? `/obras?estado=${e.target.value}` : "/obras")}
          opciones={[{ valor: "", texto: "Todas" }, ...ESTADOS.map((e) => ({ valor: e, texto: NOMBRE_ESTADO_OBRA[e] }))]}
        />
      </header>

      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {error ? <Aviso>{error}</Aviso> : null}
      {datos && !datos.length ? (
        <EstadoVacio
          titulo={estado ? "No hay obras en ese estado" : "Todavía no hay obras"}
          pista="Cada obra se abre sola cuando se valida la seña de un presupuesto aceptado."
        />
      ) : null}

      {datos?.length ? (
        <ul aria-label="Obras" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {datos.map((o) => (
            <li key={o.id}>
              <Link
                href={`/obras/${o.id}`}
                className="group relative flex h-full flex-col gap-2 border border-tinta/15 bg-marfil p-5 pt-7 shadow-sm transition hover:-translate-y-0.5 hover:shadow"
              >
                {/* La pestaña de la carpeta. */}
                <span aria-hidden className="absolute -top-3 left-4 h-3 w-20 border border-b-0 border-tinta/15 bg-marfil" />
                <span className="etiqueta text-tinta/55">{NOMBRE_ESTADO_OBRA[o.estado]}</span>
                <span className="font-serif text-2xl group-hover:underline">{o.nombre}</span>
                {o.cliente ? <span className="text-sm text-tinta/70">{o.cliente}</span> : null}
                <span className="mt-auto text-sm text-tinta/55">
                  {o.fechaFinEstimada ? `Fin estimado: ${diaParaMostrar(o.fechaFinEstimada)}` : "Sin fecha de fin todavía"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
