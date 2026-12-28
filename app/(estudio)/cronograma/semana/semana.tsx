"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { pedir } from "@/lib/api/errores";
import type { Agenda, SemanaObras } from "@/lib/api/tipos";
import { hoyIso } from "@/lib/cobros";
import { diaCorto, diasDelRango, lunesDe, NOMBRE_TURNO, sumarDias } from "@/lib/cronograma";
import { NOMBRE_ESTADO_ENTREGA, NOMBRE_RECEPTOR, textoFranja } from "@/lib/materiales";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** Hora local "HH:MM" de un instante. */
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
/** Día local "AAAA-MM-DD" de un instante. */
const diaLocal = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

type Datos = { semana: SemanaObras; agenda: Agenda };

/** CA-6.5: la semana con todas las obras, las citas y las entregas. */
export function Semana() {
  const { api } = useSesion();
  const [desde, setDesde] = useState(() => lunesDe(hoyIso()));
  const hasta = sumarDias(desde, 6);
  const cargar = useCallback(async (): Promise<Datos> => {
    const semana = await pedir<SemanaObras>(api.GET("/cronograma/semana", { params: { query: { desde } } }));
    const agenda = await pedir<Agenda>(
      api.GET("/agenda", {
        params: {
          query: {
            desde: new Date(`${desde}T00:00:00`).toISOString(),
            hasta: new Date(`${sumarDias(hasta, 1)}T00:00:00`).toISOString(),
          },
        },
      }),
    );
    return { semana, agenda };
  }, [api, desde, hasta]);
  const { datos, error, cargando } = useCarga(cargar);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etiqueta text-salvia">Cronograma</p>
          <h1 className="font-serif text-4xl">Semana de obras</h1>
        </div>
        <nav aria-label="Semanas" className="flex items-center gap-2">
          <Boton variante="secundario" onClick={() => setDesde(sumarDias(desde, -7))} aria-label="Semana anterior">
            ←
          </Boton>
          <p className="min-w-40 text-center text-sm">
            {diaCorto(desde)} al {diaCorto(hasta)}
          </p>
          <Boton variante="secundario" onClick={() => setDesde(sumarDias(desde, 7))} aria-label="Semana siguiente">
            →
          </Boton>
        </nav>
      </header>
      {error ? <Aviso>{error}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos ? (
        <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {diasDelRango(desde, hasta).map((d) => {
            const turnos = datos.semana.turnos.filter((t) => t.fecha === d);
            const citas = datos.agenda.citas.filter((c) => diaLocal(c.inicio) === d);
            const entregas = datos.semana.entregas.filter((e) => e.fecha === d);
            // 014 CA-3.2: entregas de encargos a terceros.
            const encargos = (datos.semana.entregasEncargo ?? []).filter((e) => e.fecha === d);
            return (
              <li key={d} className="flex flex-col gap-2 border p-3">
                <h2 className="etiqueta text-tinta/60">{diaCorto(d)}</h2>
                {!turnos.length && !citas.length && !entregas.length && !encargos.length ? (
                  <p className="text-sm text-tinta/40">Libre</p>
                ) : null}
                {citas.map((c) => (
                  <p key={c.id} className="border-l-2 border-tinta pl-2 text-sm">
                    {hora(c.inicio)} · Cita{c.lugar ? ` en ${c.lugar}` : ""}
                  </p>
                ))}
                {turnos.map((t) => (
                  <p key={`${t.tareaId}-${t.turno}`} className="border-l-2 border-salvia pl-2 text-sm">
                    <Link href={`/obras/${t.obraId}/cronograma`} className="hover:underline">
                      {t.obra}
                    </Link>
                    <span className="block text-xs text-tinta/60">
                      {NOMBRE_TURNO[t.turno]} · {t.tarea}
                      {t.contratista ? ` · ${t.contratista.nombre}` : ""}
                    </span>
                  </p>
                ))}
                {entregas.map((e) => (
                  <p key={e.entregaId} className="border-l-2 border-dashed border-tinta pl-2 text-sm">
                    {textoFranja(e.desde, e.hasta) || "Entrega"} ·{" "}
                    <Link href={`/obras/${e.obraId}?pestana=MATERIALES`} className="hover:underline">
                      {e.obra ?? "Obra"}
                    </Link>
                    : {e.descripcion}
                    <span className="block text-xs text-tinta/60">
                      {NOMBRE_ESTADO_ENTREGA[e.estado]} · recibe {NOMBRE_RECEPTOR[e.recibe].toLowerCase()}
                    </span>
                  </p>
                ))}
                {encargos.map((e) => (
                  <p key={e.encargoId} data-testid="entrega-encargo-semana" className="border-l-2 border-dashed border-salvia pl-2 text-sm">
                    {textoFranja(e.desde, e.hasta) || "Entrega de encargo"} ·{" "}
                    <Link href={`/obras/${e.obraId}/encargos?encargo=${e.encargoId}`} className="hover:underline">
                      {e.obra}
                    </Link>
                    : {e.titulo}
                    <span className="block text-xs text-tinta/60">Entrega de encargo{e.entregado ? " · entregado" : ""}</span>
                  </p>
                ))}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
