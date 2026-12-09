"use client";

import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { pedir } from "@/lib/api/errores";
import type { Usuario } from "@/lib/api/tipos";
import { PERFILES_GOOGLE } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";
import { Datos } from "./datos";
import { Firma } from "./firma";
import { Google } from "./google";
import { GoogleCalendar } from "./google-calendar";
import { Notificaciones } from "./notificaciones";
import { SegundoFactor } from "./segundo-factor";
import { SolicitudesPendientes } from "./solicitudes-pendientes";

/** RF-7: Mi perfil. */
export function MiPerfil() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<Usuario>(api.GET("/yo")), [api]);
  const { datos: yo, setDatos, error, recargar } = useCarga(cargar);

  if (error) return <Aviso>{error}</Aviso>;
  if (!yo) return <p role="status" className="text-sm text-tinta/50">Cargando…</p>;

  return (
    <>
      <header className="mb-4 flex flex-col gap-2">
        <span className="etiqueta text-salvia">{NOMBRE_PERFIL[yo.perfil]}</span>
        <h1 className="text-4xl">Mi perfil</h1>
        <p className="text-sm text-tinta/60">{yo.email}</p>
      </header>
      <SolicitudesPendientes />
      <Datos yo={yo} alGuardar={setDatos} />
      {yo.perfil === "ARQUITECTA" ? <Firma yo={yo} alGuardar={setDatos} /> : null}
      <SegundoFactor yo={yo} alCambiar={() => void recargar()} />
      {PERFILES_GOOGLE.includes(yo.perfil) ? <Google yo={yo} alCambiar={setDatos} /> : null}
      {yo.perfil === "ARQUITECTA" ? <GoogleCalendar /> : null}
      <Notificaciones />
    </>
  );
}
