"use client";

// Spec 013 (RF-5, H13): visitas de compras de una obra. La Arquitecta agenda
// (con la lista precargada desde las elecciones por comprar), modifica y
// cancela con motivo; aparecen en su agenda y, si lo conectó, en Google
// Calendar. El cliente las ve en su portal. Las pasadas se muestran como
// realizadas; las compras que resulten se cargan por la 012 o la 009 (CA-5.2).
import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { claveDia, horaLocal } from "@/lib/agenda";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { VisitaCompras } from "@/lib/api/tipos";
import { hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";
import { armarEdicionVisita, armarMotivo, armarVisita, type ErroresVisita, estadoVisita, type FormularioVisita } from "@/lib/terminaciones";
import { fechaHora } from "@/lib/textos";

const formularioDe = (v: VisitaCompras): FormularioVisita => ({
  fecha: claveDia(new Date(v.inicio)),
  hora: horaLocal(v.inicio),
  duracionMin: String(Math.round((new Date(v.fin).getTime() - new Date(v.inicio).getTime()) / 60_000)),
  lugar: v.lugar,
  lista: v.lista.join("\n"),
});

/** Agendar (sin `visita`) o modificar una visita. */
export function FormularioVisitaCompras({
  obraId,
  visita,
  listaInicial,
  alGuardar,
  alCancelar,
}: {
  obraId: string;
  visita?: VisitaCompras;
  listaInicial?: string[];
  alGuardar: (texto: string) => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [f, setF] = useState<FormularioVisita>(() =>
    visita ? formularioDe(visita) : { fecha: "", hora: "10:00", duracionMin: "120", lugar: "", lista: (listaInicial ?? []).join("\n") },
  );
  const [errores, setErrores] = useState<ErroresVisita>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (campo: keyof FormularioVisita) => (e: { target: { value: string } }) => setF({ ...f, [campo]: e.target.value });

  async function guardar() {
    setError(null);
    const ahora = new Date();
    if (visita) {
      const r = armarEdicionVisita(visita.version, f, ahora);
      if ("errores" in r) return setErrores(r.errores);
      setErrores({});
      setOcupado(true);
      try {
        await pedir(api.PATCH("/visitas-compras/{id}", { params: { path: { id: visita.id } }, body: r.cuerpo }));
        await alGuardar("Visita modificada: avisamos al cliente.");
      } catch (e) {
        setError(mensajeDeError(e));
        setOcupado(false);
      }
      return;
    }
    const r = armarVisita(id, f, ahora);
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setOcupado(true);
    try {
      await pedir(api.POST("/obras/{obraId}/visitas-compras", { params: { path: { obraId } }, body: r.cuerpo }));
      await alGuardar("Visita agendada: le mandamos el email al cliente con la fecha, el lugar y la lista.");
    } catch (e) {
      setError(mensajeDeError(e));
      setOcupado(false);
    }
  }

  return (
    <section aria-label={visita ? "Modificar visita" : "Agendar visita"} className="flex flex-col gap-4 border p-4">
      <h3 className="text-xl">{visita ? "Modificar visita de compras" : "Agendar visita de compras"}</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Día" type="date" min={hoyIso()} value={f.fecha} onChange={cambiar("fecha")} error={errores.fecha} />
        <Campo etiqueta="Hora" type="time" value={f.hora} onChange={cambiar("hora")} />
        <Campo etiqueta="Duración (minutos)" type="number" min={15} max={480} step={15} value={f.duracionMin} onChange={cambiar("duracionMin")} error={errores.duracionMin} />
      </div>
      <Campo etiqueta="Lugar" value={f.lugar} maxLength={300} onChange={cambiar("lugar")} error={errores.lugar} />
      <AreaTexto etiqueta="Lista a comprar (una cosa por renglón)" rows={5} value={f.lista} onChange={cambiar("lista")} error={errores.lista} />
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={ocupado} onClick={() => void guardar()}>
          {visita ? "Guardar cambios" : "Agendar"}
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}

/** Una visita con fecha, lugar y lista; las acciones solo si `gestiona` y sigue agendada. */
export function TarjetaVisita({
  obraId,
  visita: v,
  gestiona,
  alCambiar,
  pie,
}: {
  obraId: string;
  visita: VisitaCompras;
  gestiona: boolean;
  alCambiar: (texto: string) => Promise<void>;
  pie?: React.ReactNode;
}) {
  const { api } = useSesion();
  const [accion, setAccion] = useState<"modificar" | "cancelar" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [errorMotivo, setErrorMotivo] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const activa = v.estado === "AGENDADA" && !v.pasada;

  async function cancelar() {
    const r = armarMotivo(v.version, motivo, "Contá por qué la cancelás.");
    if ("error" in r) return setErrorMotivo(r.error);
    setErrorMotivo(undefined);
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/visitas-compras/{id}/cancelar", { params: { path: { id: v.id } }, body: r.cuerpo }));
      setAccion(null);
      await alCambiar("Visita cancelada: avisamos al cliente.");
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li aria-label={`Visita de compras del ${fechaHora(v.inicio)}`} className={`flex flex-col gap-2 border p-4 ${activa ? "" : "text-tinta/60"}`}>
      <p className="etiqueta text-tinta/60">{estadoVisita(v)}</p>
      <p className="text-lg">{fechaHora(v.inicio)}</p>
      <p className="text-sm">Lugar: {v.lugar}</p>
      <ul className="list-inside list-disc text-sm">
        {v.lista.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
      {v.estado === "CANCELADA" && v.motivo ? <p className="text-sm">Motivo: {v.motivo}</p> : null}
      {pie}
      {gestiona && activa && accion === null ? (
        <div className="flex flex-wrap gap-3">
          <Boton variante="secundario" onClick={() => setAccion("modificar")}>
            Modificar
          </Boton>
          <Boton variante="texto" onClick={() => setAccion("cancelar")}>
            Cancelar visita
          </Boton>
        </div>
      ) : null}
      {accion === "modificar" ? (
        <FormularioVisitaCompras
          obraId={obraId}
          visita={v}
          alGuardar={async (texto) => {
            setAccion(null);
            await alCambiar(texto);
          }}
          alCancelar={() => setAccion(null)}
        />
      ) : null}
      {accion === "cancelar" ? (
        <div className="flex flex-col gap-3">
          <AreaTexto etiqueta="Motivo de la cancelación" value={motivo} maxLength={2000} onChange={(e) => setMotivo(e.target.value)} error={errorMotivo} />
          <div className="flex flex-wrap gap-4">
            <Boton variante="secundario" cargando={ocupado} onClick={() => void cancelar()}>
              Confirmar cancelación
            </Boton>
            <Boton variante="texto" type="button" onClick={() => setAccion(null)}>
              Volver
            </Boton>
          </div>
        </div>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
    </li>
  );
}
