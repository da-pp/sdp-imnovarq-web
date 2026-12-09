"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { nuevoId } from "@/lib/ids";
import { aIso, AVISO_CITA_YA_CAMBIO, citaYaCambio, claveDia, horaLocal, NOMBRE_MOTIVO, textoConfirmacion, textoSuperposiciones } from "@/lib/agenda";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { Cita, CitaAgendada, MotivoCita } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { SelectorCliente } from "./selector-cliente";

const textoDuracion = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);
const duraciones = (actual?: number) =>
  [...new Set([30, 45, 60, 90, 120, 180, ...(actual ? [actual] : [])])]
    .sort((x, y) => x - y)
    .map((m) => ({ valor: String(m), texto: textoDuracion(m) }));
const MOTIVOS = (Object.keys(NOMBRE_MOTIVO) as MotivoCita[]).map((m) => ({ valor: m, texto: NOMBRE_MOTIVO[m] }));

export const NOMBRE_ESTADO_CITA: Record<Cita["estado"], string> = {
  AGENDADA: "Agendada",
  REALIZADA: "Realizada",
  CANCELADA: "Cancelada",
  REPROGRAMADA: "Reprogramada",
};

/** Texto del resultado de agendar o reprogramar: confirmación y superposiciones (CA-4.2, CA-4.3). */
function avisoCita(inicio: string, c: CitaAgendada, pidioConfirmacion: boolean): string {
  return [
    inicio,
    textoConfirmacion(c.confirmacionEnviada, pidioConfirmacion),
    textoSuperposiciones(c.superposiciones),
  ]
    .filter(Boolean)
    .join(" ");
}

/** CA-4.1 a CA-4.3: alta con aviso de superposición sin bloqueo y confirmación opcional. */
export function FormularioCita({
  cliente: clienteInicial,
  fecha,
  alGuardar,
  alCancelar,
}: {
  cliente: { id: string; nombre: string } | null;
  fecha: Date;
  alGuardar: (c: CitaAgendada, aviso: string) => void;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [cliente, setCliente] = useState(clienteInicial);
  const [datos, setDatos] = useState({
    fecha: claveDia(fecha),
    hora: "10:00",
    duracion: "60",
    modalidad: "presencial" as "presencial" | "virtual",
    lugar: "",
    link: "",
    motivo: "PRIMERA_REUNION" as MotivoCita,
    enviarConfirmacion: true,
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  // Constitución VI: el id lo genera el cliente, una vez por formulario; los
  // reintentos lo repiten y el backend devuelve la cita ya creada (T033).
  const [id] = useState(nuevoId);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrores({});
    if (!cliente) return setErrores({ clienteId: "Elegí el cliente." });
    setCargando(true);
    try {
      const c = await pedir<CitaAgendada>(
        api.POST("/citas", {
          body: {
            id,
            clienteId: cliente.id,
            inicio: aIso(datos.fecha, datos.hora),
            duracionMin: Number(datos.duracion),
            motivo: datos.motivo,
            enviarConfirmacion: datos.enviarConfirmacion,
            ...(datos.modalidad === "presencial" ? { lugar: datos.lugar.trim() || undefined } : { link: datos.link.trim() || undefined }),
          },
        }),
      );
      alGuardar(c, avisoCita(`Agendamos la cita con ${cliente.nombre} el ${fechaHora(c.inicio)}.`, c, datos.enviarConfirmacion));
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <form aria-label="Nueva cita" onSubmit={enviar} noValidate className="flex flex-col gap-5 border border-tinta/10 p-4 sm:p-6">
      <h2 className="text-2xl">Nueva cita</h2>
      <SelectorCliente valor={cliente} alElegir={setCliente} error={errores.clienteId} />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Campo etiqueta="Fecha" type="date" value={datos.fecha} onChange={(e) => setDatos({ ...datos, fecha: e.target.value })} error={errores.inicio} />
        <Campo etiqueta="Hora" type="time" step={900} value={datos.hora} onChange={(e) => setDatos({ ...datos, hora: e.target.value })} />
        <Selector etiqueta="Duración" opciones={duraciones()} value={datos.duracion} onChange={(e) => setDatos({ ...datos, duracion: e.target.value })} />
      </div>
      <Selector etiqueta="Motivo" opciones={MOTIVOS} value={datos.motivo} onChange={(e) => setDatos({ ...datos, motivo: e.target.value as MotivoCita })} />
      <fieldset className="flex flex-col gap-3">
        <legend className="etiqueta mb-2 text-tinta/60">Modalidad</legend>
        <div className="flex gap-6 text-sm">
          {(["presencial", "virtual"] as const).map((m) => (
            <label key={m} className="flex items-center gap-2">
              <input type="radio" name="modalidad" checked={datos.modalidad === m} onChange={() => setDatos({ ...datos, modalidad: m })} className="accent-tinta" />
              {m === "presencial" ? "Presencial" : "Virtual"}
            </label>
          ))}
        </div>
        {datos.modalidad === "presencial" ? (
          <Campo etiqueta="Lugar" value={datos.lugar} onChange={(e) => setDatos({ ...datos, lugar: e.target.value })} error={errores.lugar} />
        ) : (
          <Campo
            etiqueta="Link de la reunión"
            type="url"
            placeholder="https://"
            value={datos.link}
            onChange={(e) => setDatos({ ...datos, link: e.target.value })}
            error={errores.link ?? errores.lugar}
          />
        )}
      </fieldset>
      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={datos.enviarConfirmacion}
          onChange={(e) => setDatos({ ...datos, enviarConfirmacion: e.target.checked })}
          className="size-4 accent-tinta"
        />
        Enviar confirmación por email al cliente
      </label>
      <Aviso>{error}</Aviso>
      <div className="flex flex-wrap gap-4">
        <Boton type="submit" cargando={cargando}>
          Agendar
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

/**
 * CA-4.4: realizar, cancelar con motivo o reprogramar una cita agendada. La
 * reprogramación avisa superposiciones y puede enviar la confirmación (CA-4.2, CA-4.3).
 */
export function DetalleCita({
  cita,
  cliente,
  alCambiar,
  alQuedarDesactualizada,
  alCerrar,
}: {
  cita: Cita;
  cliente: string;
  alCambiar: (aviso: string, nueva?: Cita) => void;
  /** H20: la cita ya había cambiado (por ejemplo, un reintento de reprogramar): recargar y avisar. */
  alQuedarDesactualizada: (aviso: string) => void;
  alCerrar: () => void;
}) {
  const { api } = useSesion();
  const [modo, setModo] = useState<"ver" | "cancelar" | "reprogramar">("ver");
  const [motivo, setMotivo] = useState("");
  const [nueva, setNueva] = useState({
    fecha: claveDia(new Date(cita.inicio)),
    hora: horaLocal(cita.inicio),
    duracion: String(cita.duracionMin),
    enviarConfirmacion: true,
  });
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const params = { path: { id: cita.id } };

  async function hacer<T extends Cita>(llamada: () => Promise<{ response: Response }>, aviso: (c: T) => string) {
    setError(null);
    setCargando(true);
    try {
      const c = await pedir<T>(llamada() as never);
      alCambiar(aviso(c), c);
    } catch (e) {
      if (citaYaCambio(e)) alQuedarDesactualizada(AVISO_CITA_YA_CAMBIO);
      else setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  const agendada = cita.estado === "AGENDADA";
  return (
    <section aria-label="Detalle de la cita" className="flex flex-col gap-4 border border-tinta/10 p-4 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="etiqueta text-tinta/55">
            {NOMBRE_MOTIVO[cita.motivo]} · {NOMBRE_ESTADO_CITA[cita.estado]}
          </p>
          <h2 className="mt-1 text-2xl">
            <Link href={`/clientes/${cita.clienteId}`} className="hover:text-salvia">
              {cliente}
            </Link>
          </h2>
          <p className="mt-1 text-sm">
            {fechaHora(cita.inicio)} · {cita.duracionMin} min
          </p>
          <p className="text-sm text-tinta/70">
            {cita.lugar ?? (cita.link ? (
              <a href={cita.link} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                Reunión virtual
              </a>
            ) : null)}
          </p>
          {cita.motivoCancelacion ? <p className="text-sm text-tinta/70">Motivo: {cita.motivoCancelacion}</p> : null}
        </div>
        <Boton variante="texto" onClick={alCerrar}>
          Cerrar
        </Boton>
      </div>
      <Aviso>{error}</Aviso>
      {agendada && modo === "ver" ? (
        <div className="flex flex-wrap gap-3">
          <Boton
            variante="secundario"
            cargando={cargando}
            onClick={() => void hacer(() => api.POST("/citas/{id}/realizar", { params }), () => "Marcamos la cita como realizada.")}
          >
            Marcar realizada
          </Boton>
          <Boton variante="secundario" onClick={() => setModo("reprogramar")}>
            Reprogramar
          </Boton>
          <Boton variante="texto" onClick={() => setModo("cancelar")}>
            Cancelar cita
          </Boton>
          {cita.motivo === "RELEVAMIENTO" ? (
            <Link
              href={`/relevamientos/nuevo?cliente=${cita.clienteId}&cita=${cita.id}`}
              className="etiqueta bg-tinta px-5 py-3 text-marfil hover:bg-salvia"
            >
              Empezar relevamiento
            </Link>
          ) : null}
        </div>
      ) : null}
      {modo === "cancelar" ? (
        <form
          aria-label="Cancelar cita"
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            void hacer(() => api.POST("/citas/{id}/cancelar", { params, body: { motivo: motivo.trim() } }), () => "Cancelamos la cita.");
          }}
        >
          <Campo etiqueta="Motivo de la cancelación" value={motivo} onChange={(e) => setMotivo(e.target.value)} required />
          <div className="flex gap-4">
            <Boton type="submit" cargando={cargando} disabled={!motivo.trim()}>
              Confirmar cancelación
            </Boton>
            <Boton type="button" variante="secundario" onClick={() => setModo("ver")}>
              Volver
            </Boton>
          </div>
        </form>
      ) : null}
      {modo === "reprogramar" ? (
        <form
          aria-label="Reprogramar cita"
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            const body = {
              inicio: aIso(nueva.fecha, nueva.hora),
              duracionMin: Number(nueva.duracion),
              enviarConfirmacion: nueva.enviarConfirmacion,
            };
            void hacer<CitaAgendada>(
              () => api.POST("/citas/{id}/reprogramar", { params, body }),
              (c) => avisoCita(`Reprogramamos la cita para el ${fechaHora(c.inicio)}.`, c, nueva.enviarConfirmacion),
            );
          }}
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Campo etiqueta="Nueva fecha" type="date" value={nueva.fecha} onChange={(e) => setNueva({ ...nueva, fecha: e.target.value })} />
            <Campo etiqueta="Nueva hora" type="time" step={900} value={nueva.hora} onChange={(e) => setNueva({ ...nueva, hora: e.target.value })} />
            <Selector etiqueta="Duración" opciones={duraciones(cita.duracionMin)} value={nueva.duracion} onChange={(e) => setNueva({ ...nueva, duracion: e.target.value })} />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={nueva.enviarConfirmacion}
              onChange={(e) => setNueva({ ...nueva, enviarConfirmacion: e.target.checked })}
              className="size-4 accent-tinta"
            />
            Enviar el nuevo horario por email al cliente
          </label>
          <div className="flex gap-4">
            <Boton type="submit" cargando={cargando}>
              Confirmar
            </Boton>
            <Boton type="button" variante="secundario" onClick={() => setModo("ver")}>
              Volver
            </Boton>
          </div>
        </form>
      ) : null}
    </section>
  );
}
