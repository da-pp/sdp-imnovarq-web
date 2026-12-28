"use client";

// Spec 014 (CA-3.2, CA-3.4, H6): la entrega del encargo. La Arquitecta o
// Administración la programan o reprograman (fecha, franja opcional y motivo)
// y marcan Recibido (hoy o antes). Atrasar la entrega mueve la instalación en
// el cronograma y avisa: lo hace la API.
import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { EncargoEstudio } from "@/lib/api/tipos";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import { armarRecepcion, armarReprogramacion, type ErroresEntrega, type FormularioEntrega, textoEntrega } from "@/lib/encargos";
import { useSesion } from "@/lib/sesion/sesion";

export function EntregaEncargo({ e, alCambiar }: { e: EncargoEstudio; alCambiar: (texto: string) => Promise<void> }) {
  const [accion, setAccion] = useState<"reprogramar" | "recibir" | null>(null);
  const programada = Boolean(e.entrega.fecha);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg" data-testid="entrega-encargo">
        {textoEntrega(e)}
      </p>
      {e.fechaEstimada && e.entrega.fecha !== e.fechaEstimada ? (
        <p className="text-xs text-tinta/55">Fecha estimada al activarse: {diaParaMostrar(e.fechaEstimada)}</p>
      ) : null}
      {e.puedo.reprogramar || e.puedo.recibir ? (
        <div className="flex flex-wrap gap-3">
          {e.puedo.reprogramar ? (
            <Boton variante="secundario" aria-expanded={accion === "reprogramar"} onClick={() => setAccion(accion === "reprogramar" ? null : "reprogramar")}>
              {programada ? "Reprogramar entrega" : "Programar entrega"}
            </Boton>
          ) : null}
          {e.puedo.recibir ? (
            <Boton variante="secundario" aria-expanded={accion === "recibir"} onClick={() => setAccion(accion === "recibir" ? null : "recibir")}>
              Recibido
            </Boton>
          ) : null}
        </div>
      ) : null}
      {accion === "reprogramar" ? (
        <Reprogramar
          e={e}
          alTerminar={async (t) => {
            setAccion(null);
            await alCambiar(t);
          }}
        />
      ) : null}
      {accion === "recibir" ? (
        <Recibir
          e={e}
          alTerminar={async (t) => {
            setAccion(null);
            await alCambiar(t);
          }}
        />
      ) : null}
    </div>
  );
}

function Reprogramar({ e, alTerminar }: { e: EncargoEstudio; alTerminar: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const [f, setF] = useState<FormularioEntrega>({ fecha: e.entrega.fecha ?? "", desde: e.entrega.desde ?? "", hasta: e.entrega.hasta ?? "", motivo: "" });
  const [errores, setErrores] = useState<ErroresEntrega>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (campo: keyof FormularioEntrega) => (ev: { target: { value: string } }) => setF({ ...f, [campo]: ev.target.value });

  async function guardar() {
    const r = armarReprogramacion(e.version, f);
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.PATCH("/encargos/{id}/entrega", { params: { path: { id: e.id } }, body: r.cuerpo }));
      await alTerminar("Entrega guardada. Si se atrasó, la instalación se movió en el cronograma y se avisó a los afectados.");
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border p-3" aria-label="Reprogramar entrega">
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo etiqueta="Fecha de entrega" type="date" value={f.fecha} onChange={cambiar("fecha")} error={errores.fecha} />
        <Campo etiqueta="Desde (opcional)" type="time" value={f.desde} onChange={cambiar("desde")} error={errores.desde} />
        <Campo etiqueta="Hasta (opcional)" type="time" value={f.hasta} onChange={cambiar("hasta")} error={errores.hasta} />
      </div>
      <AreaTexto etiqueta="Motivo" value={f.motivo} maxLength={500} onChange={cambiar("motivo")} error={errores.motivo} />
      {error ? <Aviso>{error}</Aviso> : null}
      <Boton className="self-start" cargando={ocupado} onClick={() => void guardar()}>
        Guardar entrega
      </Boton>
    </div>
  );
}

function Recibir({ e, alTerminar }: { e: EncargoEstudio; alTerminar: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const [fecha, setFecha] = useState(hoyIso);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function guardar() {
    const r = armarRecepcion(e.version, fecha, hoyIso());
    if ("error" in r) return setError(r.error);
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/encargos/{id}/recibir", { params: { path: { id: e.id } }, body: r.cuerpo }));
      await alTerminar("Encargo recibido. La instalación ya puede empezar el día de obra siguiente.");
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border p-3" aria-label="Marcar recibido">
      <Campo etiqueta="Día en que llegó" type="date" value={fecha} max={hoyIso()} onChange={(ev) => setFecha(ev.target.value)} />
      <p className="text-xs text-tinta/55">Recibir no habilita sola la cuota contra entrega: se marca en el plan de cuotas.</p>
      {error ? <Aviso>{error}</Aviso> : null}
      <Boton className="self-start" cargando={ocupado} onClick={() => void guardar()}>
        Confirmar recibido
      </Boton>
    </div>
  );
}
