"use client";

// Spec 009 (CA-3.2, CA-6.2, CA-6.3): fecha, franja y quién recibe una entrega.
// Advierte antes de enviar si la franja queda fuera de los horarios de la
// ficha y pide el motivo; el backend vuelve a validar.
import { Campo, Selector } from "@/components/ui/campo";
import type { ContactoEntrega, ReceptorEntrega } from "@/lib/api/tipos";
import { dentroDelReglamento, franjasDelDia, type HorarioPermitido, NOMBRE_RECEPTOR, textoFranja } from "@/lib/materiales";

export type Programacion = {
  fecha: string;
  desde: string;
  hasta: string;
  motivoFueraReglamento: string;
  recibe: ReceptorEntrega;
  receptorUsuarioId?: string;
  contactoExternoId: string;
};

export const programacionInicial = (receptorUsuarioId?: string): Programacion => ({
  fecha: "",
  desde: "09:00",
  hasta: "12:00",
  motivoFueraReglamento: "",
  recibe: receptorUsuarioId ? "CONTRATISTA" : "ARQUITECTA",
  receptorUsuarioId,
  contactoExternoId: "",
});

export function fueraDeReglamento(p: Programacion, horarios: HorarioPermitido[] | null) {
  return !!p.fecha && !dentroDelReglamento(p.fecha, p.desde, p.hasta, horarios);
}

/** Lo que falta para enviar; null si está completo. */
export function faltaEnProgramacion(p: Programacion, horarios: HorarioPermitido[] | null): string | null {
  if (!p.fecha) return "Elegí el día de la entrega.";
  if (!(p.desde < p.hasta)) return "La franja termina después de empezar.";
  if (p.recibe === "ENCARGADO" && !p.contactoExternoId) return "Elegí el contacto que recibe.";
  if (p.recibe === "CONTRATISTA" && !p.receptorUsuarioId) return "No hay contratista para recibir: elegí otra persona.";
  if (fueraDeReglamento(p, horarios) && p.motivoFueraReglamento.trim().length < 3) return "Contá por qué la entrega es fuera del horario permitido.";
  return null;
}

/** Cuerpo para la API. */
export function cuerpoProgramacion(p: Programacion) {
  return {
    fecha: p.fecha,
    desde: p.desde,
    hasta: p.hasta,
    recibe: p.recibe,
    ...(p.recibe === "CONTRATISTA" && p.receptorUsuarioId ? { receptorUsuarioId: p.receptorUsuarioId } : {}),
    ...(p.recibe === "ENCARGADO" && p.contactoExternoId ? { contactoExternoId: p.contactoExternoId } : {}),
    ...(p.motivoFueraReglamento.trim() ? { motivoFueraReglamento: p.motivoFueraReglamento.trim() } : {}),
  };
}

export function CamposProgramacion({
  p,
  setP,
  horarios,
  contactos,
  receptores = ["CONTRATISTA", "ENCARGADO", "CLIENTE", "ARQUITECTA"],
}: {
  p: Programacion;
  setP: (c: Partial<Programacion>) => void;
  horarios: HorarioPermitido[] | null;
  contactos: ContactoEntrega[];
  receptores?: ReceptorEntrega[];
}) {
  const fuera = fueraDeReglamento(p, horarios);
  const permitidas = p.fecha ? franjasDelDia(p.fecha, horarios) : [];
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="etiqueta text-tinta/60">Entrega</legend>
      <Campo etiqueta="Día" type="date" value={p.fecha} onChange={(e) => setP({ fecha: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Desde" type="time" value={p.desde} onChange={(e) => setP({ desde: e.target.value })} />
        <Campo etiqueta="Hasta" type="time" value={p.hasta} onChange={(e) => setP({ hasta: e.target.value })} />
      </div>
      {fuera ? (
        <div role="alert" className="flex flex-col gap-2 border-l-2 border-tinta bg-tinta/5 px-3 py-2 text-sm">
          <p>
            Fuera de los horarios permitidos de la obra.{" "}
            {permitidas.length ? `Ese día se puede de ${permitidas.map((v) => textoFranja(v.desde, v.hasta)).join(" y ")}.` : "Ese día no se permiten entregas."}
          </p>
          <Campo etiqueta="Motivo" value={p.motivoFueraReglamento} onChange={(e) => setP({ motivoFueraReglamento: e.target.value })} />
        </div>
      ) : null}
      {receptores.length > 1 ? (
        <Selector
          etiqueta="Recibe"
          value={p.recibe}
          onChange={(e) => setP({ recibe: e.target.value as ReceptorEntrega })}
          opciones={receptores.map((r) => ({ valor: r, texto: NOMBRE_RECEPTOR[r] }))}
        />
      ) : null}
      {p.recibe === "ENCARGADO" ? (
        contactos.length ? (
          <Selector
            etiqueta="Contacto"
            value={p.contactoExternoId}
            onChange={(e) => setP({ contactoExternoId: e.target.value })}
            opciones={[{ valor: "", texto: "Elegí…" }, ...contactos.map((c) => ({ valor: c.id, texto: `${c.nombre}${c.rol ? ` (${c.rol})` : ""}` }))]}
          />
        ) : (
          <p className="text-sm text-tinta/70">La obra no tiene contactos externos cargados.</p>
        )
      ) : null}
    </fieldset>
  );
}
