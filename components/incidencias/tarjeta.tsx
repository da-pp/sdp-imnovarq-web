// Spec 015 (plan §6.6): una incidencia en las listas del estudio (resumen).
import Link from "next/link";
import type { IncidenciaResumen } from "@/lib/api/tipos";
import { claseCriticidad, claseEstadoIncidencia, NOMBRE_CRITICIDAD, NOMBRE_ESTADO_INCIDENCIA, NOMBRE_TIPO_INCIDENCIA } from "@/lib/incidencias";
import { fechaHora } from "@/lib/textos";

export function TarjetaIncidencia({ i }: { i: IncidenciaResumen }) {
  return (
    <li data-testid="incidencia">
      <Link href={`/obras/${i.obra.id}/incidencias/${i.id}`} className="flex flex-col gap-1 border p-4 hover:border-salvia">
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`etiqueta px-2 py-0.5 ${claseCriticidad(i.criticidad)}`}>{NOMBRE_CRITICIDAD[i.criticidad]}</span>
          <span className={`etiqueta px-2 py-0.5 ${claseEstadoIncidencia(i.estado)}`}>{NOMBRE_ESTADO_INCIDENCIA[i.estado]}</span>
          <span className="etiqueta text-tinta/60">{NOMBRE_TIPO_INCIDENCIA[i.tipo]}</span>
          {i.visibleCliente ? <span className="etiqueta text-salvia">Visible para el cliente</span> : null}
        </span>
        <span>{i.descripcion}</span>
        <span className="text-xs text-tinta/60">
          {i.tarea ? `${i.tarea.titulo} · ` : ""}
          {i.responsable ? `Responsable: ${i.responsable.nombre}` : "Sin asignar"} · {fechaHora(i.creadaEn)}
        </span>
      </Link>
    </li>
  );
}
