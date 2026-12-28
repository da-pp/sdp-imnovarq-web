"use client";

// Spec 015 (CA-2.3, H14): el panel de pendientes hasta la 018. La Arquitecta
// ve lo que espera su acción (Abiertas y Resueltas) y aparte lo En gestión;
// Administración y el contratista, sus En gestión asignadas. Por obra.
import { useCallback } from "react";
import { TarjetaIncidencia } from "@/components/incidencias/tarjeta";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { BandejaIncidencias, IncidenciaResumen } from "@/lib/api/tipos";
import { agruparPorObra } from "@/lib/incidencias";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function Bandeja() {
  const { api, usuario } = useSesion();
  const cargar = useCallback(() => pedir<BandejaIncidencias>(api.GET("/incidencias", { params: { query: { pendientes: "true" } } })), [api]);
  const { datos, error } = useCarga(cargar);
  const esArquitecta = usuario?.perfil === "ARQUITECTA";

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status">Cargando…</p>;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 pb-24">
      <header className="flex flex-col gap-2">
        <p className="etiqueta text-salvia">Pendientes</p>
        <h1 className="font-serif text-4xl">Incidencias</h1>
      </header>
      <Grupo
        titulo={esArquitecta ? "Esperan tu acción" : "Asignadas a vos"}
        pista={esArquitecta ? "Abiertas para asignar y resueltas para cerrar." : "Marcalas resueltas con una foto cuando estén listas."}
        lista={datos.incidencias}
        vacio={esArquitecta ? "No hay incidencias que esperen tu acción." : "No tenés incidencias asignadas."}
        testid="bandeja-pendientes"
      />
      {esArquitecta ? (
        <Grupo titulo="En gestión" pista="Con responsable asignado." lista={datos.enGestion ?? []} vacio="No hay incidencias en gestión." testid="bandeja-en-gestion" />
      ) : null}
    </div>
  );
}

function Grupo(p: { titulo: string; pista: string; lista: IncidenciaResumen[]; vacio: string; testid: string }) {
  return (
    <section aria-label={p.titulo} className="flex flex-col gap-3" data-testid={p.testid}>
      <h2 className="text-2xl">
        {p.titulo} <span className="text-tinta/60">({p.lista.length})</span>
      </h2>
      <p className="text-sm text-tinta/60">{p.pista}</p>
      {p.lista.length ? (
        agruparPorObra(p.lista).map((g) => (
          <div key={g.obra.id} className="flex flex-col gap-2">
            <h3 className="etiqueta text-tinta/70">{g.obra.nombre}</h3>
            <ul className="flex flex-col gap-2">
              {g.incidencias.map((i) => (
                <TarjetaIncidencia key={i.id} i={i} />
              ))}
            </ul>
          </div>
        ))
      ) : (
        <EstadoVacio compacto titulo={p.vacio} pista="Cuando haya, aparecen acá ordenadas por criticidad." />
      )}
    </section>
  );
}
