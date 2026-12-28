"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import {
  claveDia,
  deClaveDia,
  deDia,
  diasDe,
  hora,
  moverFecha,
  NOMBRE_MOTIVO,
  rangoDeVista,
  type Vista,
} from "@/lib/agenda";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Agenda, Bloque, Cita, ConexionGoogleCalendar, FichaCliente, VisitaComprasAgenda } from "@/lib/api/tipos";
import { nombreCliente } from "@/lib/clientes";
import { useSesion } from "@/lib/sesion/sesion";
import { vacioAgenda } from "@/lib/vacios";
import { DetalleCita, FormularioCita, NOMBRE_ESTADO_CITA } from "./cita";

const VISTAS: { vista: Vista; texto: string }[] = [
  { vista: "dia", texto: "Día" },
  { vista: "semana", texto: "Semana" },
  { vista: "mes", texto: "Mes" },
];

const titulo = (vista: Vista, fecha: Date, desde: Date, hasta: Date) => {
  const f = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-AR", o).format(d);
  if (vista === "dia") return f(fecha, { weekday: "long", day: "numeric", month: "long" });
  if (vista === "mes") return f(fecha, { month: "long", year: "numeric" });
  const fin = new Date(hasta.getTime() - 1);
  return `${f(desde, { day: "numeric", month: "short" })} – ${f(fin, { day: "numeric", month: "short", year: "numeric" })}`;
};

/** Nombres de los clientes de las citas visibles; se piden una sola vez. */
function useNombres(ids: string[]) {
  const { api } = useSesion();
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const faltan = useMemo(() => [...new Set(ids)].filter((id) => !(id in nombres)), [ids, nombres]);
  useEffect(() => {
    if (faltan.length === 0) return;
    let vigente = true;
    void Promise.all(
      faltan.map(async (id) => {
        try {
          const c = await pedir<FichaCliente>(api.GET("/clientes/{id}", { params: { path: { id } } }));
          return [id, nombreCliente(c)] as const;
        } catch {
          return [id, "Cliente"] as const;
        }
      }),
    ).then((pares) => {
      if (vigente) setNombres((n) => ({ ...n, ...Object.fromEntries(pares) }));
    });
    return () => {
      vigente = false;
    };
  }, [api, faltan]);
  return nombres;
}

/** RF-4: agenda de la Arquitecta en día, semana y mes (CA-4.5), con ocupados de Google (CA-4.7). */
export function VistaAgenda() {
  const { api } = useSesion();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const vista = (["dia", "semana", "mes"].includes(params.get("vista") ?? "") ? params.get("vista") : "semana") as Vista;
  const fecha = useMemo(() => deClaveDia(params.get("fecha")) ?? new Date(), [params]);
  const clienteParaCita = params.get("cliente");
  const { desde, hasta } = useMemo(() => rangoDeVista(vista, fecha), [vista, fecha]);

  const [agenda, setAgenda] = useState<Agenda | null>(null);
  // Spec 013 (N-062): las visitas de compras se piden aparte con el mismo rango.
  const [visitas, setVisitas] = useState<VisitaComprasAgenda[]>([]);
  const [sinVisitas, setSinVisitas] = useState(false);
  const [google, setGoogle] = useState<ConexionGoogleCalendar | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [desactualizada, setDesactualizada] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<Cita | null>(null);
  const [nueva, setNueva] = useState<{ id: string; nombre: string } | null | undefined>(undefined);

  const ir = useCallback(
    (cambios: Record<string, string | null>) => {
      const p = new URLSearchParams(params);
      for (const [k, v] of Object.entries(cambios)) {
        if (v === null) p.delete(k);
        else p.set(k, v);
      }
      router.replace(`${ruta}?${p}`);
    },
    [params, router, ruta],
  );

  const cargar = useCallback(async () => {
    setError(null);
    const query = { desde: desde.toISOString(), hasta: hasta.toISOString() };
    try {
      const [a, vs] = await Promise.all([
        pedir<Agenda>(api.GET("/agenda", { params: { query } })),
        // Si las visitas no llegan, la agenda sigue funcionando (con un aviso discreto).
        pedir<VisitaComprasAgenda[]>(api.GET("/visitas-compras", { params: { query } })).catch(() => null),
      ]);
      setAgenda(a);
      setVisitas(vs ?? []);
      setSinVisitas(vs === null);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [api, desde, hasta]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void cargar();
  }, [cargar]);

  useEffect(() => {
    void pedir<ConexionGoogleCalendar>(api.GET("/integraciones/google-calendar"))
      .then(setGoogle)
      .catch(() => undefined);
  }, [api]);

  // "Agendar cita" desde la ficha: abre el formulario con el cliente elegido.
  useEffect(() => {
    if (!clienteParaCita) return;
    let vigente = true;
    void pedir<FichaCliente>(api.GET("/clientes/{id}", { params: { path: { id: clienteParaCita } } }))
      .then((c) => vigente && setNueva({ id: c.id, nombre: nombreCliente(c) }))
      .catch(() => vigente && setNueva(null));
    return () => {
      vigente = false;
    };
  }, [api, clienteParaCita]);

  const citas = useMemo(() => agenda?.citas ?? [], [agenda]);
  const nombres = useNombres(citas.map((c) => c.clienteId));
  const dias = diasDe({ desde, hasta });
  const vacioVista = vacioAgenda({ vista, googleConectada: google?.conectada ?? true });

  const evento = (c: Cita) => (
    <button
      key={c.id}
      type="button"
      onClick={() => setSeleccion(c)}
      className={`w-full border-l-2 px-2 py-1.5 text-left text-sm hover:bg-tinta/5 ${
        c.estado === "AGENDADA" ? "border-tinta bg-tinta/[0.04]" : "border-tinta/25 text-tinta/55"
      }`}
    >
      <span className="block text-xs">
        {hora(c.inicio)} · {NOMBRE_MOTIVO[c.motivo]}
        {c.estado !== "AGENDADA" ? ` · ${NOMBRE_ESTADO_CITA[c.estado]}` : ""}
      </span>
      <span className="block truncate">{nombres[c.clienteId] ?? "…"}</span>
    </button>
  );
  const visita = (v: VisitaComprasAgenda) => (
    <Link
      key={`v${v.id}`}
      href={`/obras/${v.obra.id}/terminaciones`}
      className="block w-full border-l-2 border-salvia px-2 py-1.5 text-left text-sm hover:bg-tinta/5"
    >
      <span className="block text-xs">
        {hora(v.inicio)} · Visita de compras
      </span>
      <span className="block truncate">
        {v.obra.nombre} · {v.lugar}
      </span>
    </Link>
  );
  const ocupado = (b: Bloque, i: number) => (
    <div key={`o${i}`} className="border-l-2 border-salvia bg-salvia/10 px-2 py-1.5 text-xs text-tinta/70">
      {hora(b.inicio)}–{hora(b.fin)} · Ocupado (Google)
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl">Agenda</h1>
          <p className="mt-1 text-sm capitalize text-tinta/60">{titulo(vista, fecha, desde, hasta)}</p>
        </div>
        {nueva === undefined ? <Boton onClick={() => setNueva(null)}>Nueva cita</Boton> : null}
      </header>

      {nueva !== undefined ? (
        <FormularioCita
          key={nueva?.id ?? "sin-cliente"}
          cliente={nueva}
          fecha={fecha}
          alGuardar={(c, texto) => {
            setNueva(undefined);
            setDesactualizada(null);
            setAviso(texto);
            ir({ cliente: null, fecha: claveDia(new Date(c.inicio)) });
            void cargar();
          }}
          alCancelar={() => {
            setNueva(undefined);
            if (clienteParaCita) ir({ cliente: null });
          }}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Boton variante="secundario" aria-label="Anterior" className="!px-4" onClick={() => ir({ fecha: claveDia(moverFecha(vista, fecha, -1)) })}>
            ←
          </Boton>
          <Boton variante="secundario" onClick={() => ir({ fecha: null })}>
            Hoy
          </Boton>
          <Boton variante="secundario" aria-label="Siguiente" className="!px-4" onClick={() => ir({ fecha: claveDia(moverFecha(vista, fecha, 1)) })}>
            →
          </Boton>
        </div>
        <nav aria-label="Vista" className="flex gap-1">
          {VISTAS.map((v) => (
            <button
              key={v.vista}
              type="button"
              aria-pressed={vista === v.vista}
              onClick={() => ir({ vista: v.vista })}
              className="etiqueta px-3 py-2 text-tinta/55 aria-pressed:bg-tinta aria-pressed:text-marfil"
            >
              {v.texto}
            </button>
          ))}
        </nav>
      </div>

      {google && !google.conectada ? (
        <p className="text-xs text-tinta/55">
          Para ver tus horarios ocupados y publicar las citas,{" "}
          <Link href="/perfil" className="underline underline-offset-4">
            conectá Google Calendar en Mi perfil
          </Link>
          .
        </p>
      ) : null}
      {google?.estado === "CON_ERROR" ? (
        <Aviso>
          Google Calendar no responde: la agenda sigue funcionando.{" "}
          <Link href="/perfil" className="underline">
            Reconectar
          </Link>
        </Aviso>
      ) : null}
      <Aviso tipo="exito">{aviso}</Aviso>
      <Aviso>{desactualizada}</Aviso>
      <Aviso>{error}</Aviso>
      {sinVisitas ? <p className="text-xs text-tinta/55">No pudimos cargar las visitas de compras.</p> : null}

      {seleccion ? (
        <DetalleCita
          key={seleccion.id}
          cita={seleccion}
          cliente={nombres[seleccion.clienteId] ?? "Cliente"}
          alCambiar={(texto) => {
            setSeleccion(null);
            setDesactualizada(null);
            setAviso(texto);
            void cargar();
          }}
          alQuedarDesactualizada={(texto) => {
            setSeleccion(null);
            setAviso(null);
            setDesactualizada(texto);
            void cargar();
          }}
          alCerrar={() => setSeleccion(null)}
        />
      ) : null}

      {agenda && citas.length === 0 && agenda.ocupados.length === 0 && visitas.length === 0 && nueva === undefined ? (
        <EstadoVacio compacto titulo={vacioVista.titulo} pista={vacioVista.pista}>
          <Boton variante="secundario" onClick={() => setNueva(null)}>
            Nueva cita
          </Boton>
        </EstadoVacio>
      ) : null}

      {!agenda ? (
        <p role="status" className="text-sm text-tinta/50">
          Cargando…
        </p>
      ) : vista === "mes" ? (
        <div role="grid" aria-label="Mes" className="grid grid-cols-7 border-l border-t text-xs">
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
            <div key={d} role="columnheader" className="etiqueta border-b border-r p-2 text-tinta/55">
              {d}
            </div>
          ))}
          {dias.map((d) => {
            const delDia = deDia(citas, d).filter((c) => c.estado === "AGENDADA" || c.estado === "REALIZADA");
            const visitasDelDia = deDia(visitas, d);
            const otroMes = d.getMonth() !== fecha.getMonth();
            return (
              <button
                key={claveDia(d)}
                type="button"
                role="gridcell"
                aria-label={`${d.getDate()}: ${delDia.length} citas${visitasDelDia.length ? `, ${visitasDelDia.length} visitas de compras` : ""}`}
                onClick={() => ir({ vista: "dia", fecha: claveDia(d) })}
                className={`flex min-h-20 flex-col items-start gap-1 border-b border-r p-1.5 text-left hover:bg-tinta/5 ${otroMes ? "text-tinta/30" : ""}`}
              >
                <span className={claveDia(d) === claveDia(new Date()) ? "bg-tinta px-1 text-marfil" : ""}>{d.getDate()}</span>
                {delDia.slice(0, 3).map((c) => (
                  <span key={c.id} className="w-full truncate">
                    {hora(c.inicio)} {nombres[c.clienteId] ?? ""}
                  </span>
                ))}
                {delDia.length > 3 ? <span className="text-tinta/55">+{delDia.length - 3}</span> : null}
                {visitasDelDia.map((v) => (
                  <span key={v.id} className="w-full truncate text-tinta/70">
                    {hora(v.inicio)} Visita de compras
                  </span>
                ))}
              </button>
            );
          })}
        </div>
      ) : (
        <div className={vista === "semana" ? "grid grid-cols-1 gap-4 md:grid-cols-7 md:gap-2" : "flex flex-col"}>
          {dias.map((d) => {
            const delDia = deDia(citas, d);
            const ocupados = deDia(agenda.ocupados, d);
            const items = [
              ...delDia.map((c) => ({ inicio: c.inicio, nodo: evento(c) })),
              ...ocupados.map((b, i) => ({ inicio: b.inicio, nodo: ocupado(b, i) })),
              ...deDia(visitas, d).map((v) => ({ inicio: v.inicio, nodo: visita(v) })),
            ].sort((a, b) => a.inicio.localeCompare(b.inicio));
            return (
              <section key={claveDia(d)} aria-label={new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric" }).format(d)} className="flex flex-col gap-1.5">
                {vista === "semana" ? (
                  <h2 className={`etiqueta border-b pb-1 font-sans text-xs ${claveDia(d) === claveDia(new Date()) ? "text-tinta" : "text-tinta/55"}`}>
                    {new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric" }).format(d)}
                  </h2>
                ) : null}
                {items.map((x) => x.nodo)}
                {items.length === 0 && vista === "semana" ? <p className="text-xs text-tinta/35">—</p> : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
