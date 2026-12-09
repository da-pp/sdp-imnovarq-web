"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { AgendaContratista } from "@/lib/api/tipos";
import { hoyIso } from "@/lib/cobros";
import { diaCorto, lunesDe, NOMBRE_TURNO, sumarDias } from "@/lib/cronograma";
import { DIAS, NOMBRE_DIA } from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Franja = { dias: (typeof DIAS)[number][]; desde: string; hasta: string };

const franjaTexto = (f: Franja) => `${f.dias.map((d) => NOMBRE_DIA[d]).join(", ")} de ${f.desde} a ${f.hasta}`;

/**
 * RF-10 (CA-10.1): las tareas del contratista por día, pensada para el
 * celular. Las previstas muestran solo la obra (plan S3); las aceptadas,
 * turno, dirección y horarios.
 */
export function MiAgenda() {
  const { api } = useSesion();
  const [desde, setDesde] = useState(() => lunesDe(hoyIso()));
  const hasta = sumarDias(desde, 13);
  const cargar = useCallback(
    () => pedir<AgendaContratista>(api.GET("/mi-agenda", { params: { query: { desde, hasta } } })),
    [api, desde, hasta],
  );
  const { datos, error, cargando } = useCarga(cargar);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">Contratista</p>
        <h1 className="font-serif text-4xl">Mi agenda</h1>
      </header>
      <nav aria-label="Semanas" className="flex items-center justify-between gap-2">
        <Boton variante="secundario" onClick={() => setDesde(sumarDias(desde, -14))} aria-label="Dos semanas antes">
          ←
        </Boton>
        <p className="text-center text-sm">
          {diaCorto(desde)} al {diaCorto(hasta)}
        </p>
        <Boton variante="secundario" onClick={() => setDesde(sumarDias(desde, 14))} aria-label="Dos semanas después">
          →
        </Boton>
      </nav>
      {error ? <Aviso>{error}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos && !datos.dias.length ? (
        <EstadoVacio titulo="Sin trabajo agendado" pista="Cuando te asignen tareas en estas fechas, aparecen acá." />
      ) : null}
      {datos?.dias.length ? (
        <ol className="flex flex-col gap-4">
          {datos.dias.map((d) => (
            <li key={d.fecha} className="flex flex-col gap-2">
              <h2 className="etiqueta text-tinta/60">{diaCorto(d.fecha)}</h2>
              <ul className="flex flex-col gap-2">
                {d.items.map((i, n) =>
                  i.confirmada ? (
                    <li key={n} className="border p-4">
                      <p className="font-medium">{i.tarea}</p>
                      <p className="text-sm">
                        {i.obra} · {NOMBRE_TURNO[i.turno]}
                      </p>
                      {i.direccion ? <p className="text-sm text-tinta/70">{i.direccion}</p> : null}
                      {(i.horariosPermitidos as Franja[]).length ? (
                        <p className="text-xs text-tinta/60">
                          Horarios permitidos: {(i.horariosPermitidos as Franja[]).map(franjaTexto).join("; ")}
                        </p>
                      ) : null}
                    </li>
                  ) : (
                    <li key={n} className="border border-dashed p-4">
                      <p className="font-medium">{i.obra}</p>
                      <p className="text-sm text-tinta/60">Previsto. Vas a ver el detalle cuando aceptes la tarea.</p>
                    </li>
                  ),
                )}
              </ul>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
