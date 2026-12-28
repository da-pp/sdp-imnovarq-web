"use client";

// Spec 015 (plan §6.8, H19: página aparte, enlazada desde la pestaña
// Incidencias de la carpeta). La API filtra por rol: la Arquitecta ve todas,
// el contratista las que abrió o tiene asignadas, Administración las asignadas.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { TarjetaIncidencia } from "@/components/incidencias/tarjeta";
import { Aviso } from "@/components/ui/aviso";
import { Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { CriticidadIncidencia, EstadoIncidencia, EstadoObra, IncidenciasDeObra } from "@/lib/api/tipos";
import { abreIncidencias, CRITICIDADES, ESTADOS_INCIDENCIA, NOMBRE_CRITICIDAD, NOMBRE_ESTADO_INCIDENCIA } from "@/lib/incidencias";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function IncidenciasObra() {
  const { id } = useParams<{ id: string }>();
  const { api, usuario } = useSesion();
  const [estado, setEstado] = useState<EstadoIncidencia | "">("");
  const [criticidad, setCriticidad] = useState<CriticidadIncidencia | "">("");
  const cargar = useCallback(
    () =>
      pedir<IncidenciasDeObra>(
        api.GET("/obras/{obraId}/incidencias", {
          params: { path: { obraId: id }, query: { ...(estado ? { estado } : {}), ...(criticidad ? { criticidad } : {}) } },
        }),
      ),
    [api, id, estado, criticidad],
  );
  const { datos: v, error } = useCarga(cargar);

  if (error) return <Aviso>{error}</Aviso>;
  if (!v) return <p role="status">Cargando…</p>;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-24">
      <header className="flex flex-col gap-2">
        <Link href={`/obras/${id}`} className="etiqueta text-tinta/60 hover:underline">
          ← Carpeta de la obra
        </Link>
        <p className="etiqueta text-salvia">Incidencias</p>
        <h1 className="font-serif text-4xl">{v.obra.nombre}</h1>
        <p className="text-sm text-tinta/70">{NOMBRE_ESTADO_OBRA[v.obra.estado as EstadoObra] ?? v.obra.estado}</p>
      </header>

      {usuario && abreIncidencias(usuario.perfil) ? (
        <Link href={`/obras/${id}/incidencias/nueva`} className="etiqueta flex min-h-11 items-center justify-center bg-tinta px-6 py-3 text-marfil hover:bg-salvia sm:self-start">
          {usuario.perfil === "ARQUITECTA" ? "Nueva incidencia" : "Reportar un problema"}
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <Selector
          etiqueta="Estado"
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoIncidencia | "")}
          opciones={[{ valor: "", texto: "Todos" }, ...ESTADOS_INCIDENCIA.map((e) => ({ valor: e, texto: NOMBRE_ESTADO_INCIDENCIA[e] }))]}
        />
        <Selector
          etiqueta="Criticidad"
          value={criticidad}
          onChange={(e) => setCriticidad(e.target.value as CriticidadIncidencia | "")}
          opciones={[{ valor: "", texto: "Todas" }, ...CRITICIDADES.map((c) => ({ valor: c, texto: NOMBRE_CRITICIDAD[c] }))]}
        />
      </div>

      {v.incidencias.length ? (
        <ul className="flex flex-col gap-3" aria-label="Incidencias">
          {v.incidencias.map((i) => (
            <TarjetaIncidencia key={i.id} i={i} />
          ))}
        </ul>
      ) : (
        <EstadoVacio titulo="No hay incidencias" pista="Cuando alguien reporte un problema en la obra, con su foto, aparece acá." />
      )}
    </div>
  );
}
