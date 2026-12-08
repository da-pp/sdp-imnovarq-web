"use client";

import type { Client } from "openapi-fetch";
import { createContext, type ReactNode, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { paths } from "@/lib/api/schema";
import type { SesionApi, UsuarioDeSesion } from "@/lib/api/tipos";
import { type EstadoSesion, GestorSesion } from "./gestor";

type ValorSesion = {
  estado: EstadoSesion["estado"];
  usuario: UsuarioDeSesion | null;
  /** Cliente de la API con el access token vigente. */
  api: Client<paths>;
  iniciar: (sesion: SesionApi) => void;
  cerrar: () => Promise<void>;
  refrescar: () => Promise<boolean>;
  /** Access token vigente (subidas tus). */
  token: () => string | null;
};

const Contexto = createContext<GestorSesion | null>(null);
const CARGANDO: EstadoSesion = { estado: "cargando", usuario: null };

/** Al cargar la app intenta recuperar la sesión con la cookie de refresh. */
export function SesionProvider({ children }: { children: ReactNode }) {
  const [gestor] = useState(() => new GestorSesion());
  useEffect(() => {
    void gestor.refrescar();
    return () => gestor.detener();
  }, [gestor]);
  return <Contexto value={gestor}>{children}</Contexto>;
}

export function useSesion(): ValorSesion {
  const gestor = useContext(Contexto);
  if (!gestor) throw new Error("useSesion fuera de SesionProvider");
  const { estado, usuario } = useSyncExternalStore(gestor.suscribir, gestor.obtener, () => CARGANDO);
  return {
    estado,
    usuario,
    api: gestor.api,
    iniciar: gestor.iniciar,
    cerrar: gestor.cerrar,
    refrescar: gestor.refrescar,
    token: gestor.tokenActual,
  };
}
