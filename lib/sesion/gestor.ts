import type { Client } from "openapi-fetch";
import { crearClienteApi } from "@/lib/api/cliente";
import { pedir } from "@/lib/api/errores";
import type { paths } from "@/lib/api/schema";
import type { SesionApi, UsuarioDeSesion } from "@/lib/api/tipos";

export type EstadoSesion =
  | { estado: "cargando"; usuario: null }
  | { estado: "anonimo"; usuario: null }
  | { estado: "autenticado"; usuario: UsuarioDeSesion };

/** Margen para renovar el access token antes de que venza. */
const MARGEN_MS = 60_000;

/**
 * Sesión de la web, sin React. El access token vive solo en memoria; el refresh
 * va en cookie httpOnly (plan §6.1). Renueva el token antes de que venza y
 * nunca hace dos renovaciones a la vez: el refresh rota y reusarlo revoca la familia.
 */
export class GestorSesion {
  readonly api: Client<paths>;
  private token: string | null = null;
  private instantanea: EstadoSesion = { estado: "cargando", usuario: null };
  private readonly oyentes = new Set<() => void>();
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private enCurso: Promise<boolean> | null = null;

  constructor(opciones: { baseUrl?: string; fetch?: (req: Request) => Promise<Response> } = {}) {
    this.api = crearClienteApi({ ...opciones, obtenerToken: () => this.token });
  }

  obtener = (): EstadoSesion => this.instantanea;

  suscribir = (oyente: () => void): (() => void) => {
    this.oyentes.add(oyente);
    return () => this.oyentes.delete(oyente);
  };

  /** Guarda la sesión que devolvió login, 2FA, Google o el registro. */
  iniciar = (s: SesionApi): void => {
    this.token = s.accessToken;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => void this.refrescar(), Math.max(s.expiraEn * 1000 - MARGEN_MS, 10_000));
    this.publicar({ estado: "autenticado", usuario: s.usuario });
  };

  /** Access token vigente, para clientes que no usan openapi-fetch (subidas tus, spec 002). */
  tokenActual = (): string | null => this.token;

  /** Renueva el access token con la cookie; false si no hay sesión. */
  refrescar = (): Promise<boolean> => {
    this.enCurso ??= pedir<SesionApi>(this.api.POST("/auth/refresh", { body: {} }))
      .then((s) => {
        this.iniciar(s);
        return true;
      })
      .catch(() => {
        this.limpiar();
        return false;
      })
      .finally(() => {
        this.enCurso = null;
      });
    return this.enCurso;
  };

  cerrar = async (): Promise<void> => {
    await pedir(this.api.POST("/auth/logout", { body: {} })).catch(() => undefined);
    this.limpiar();
  };

  detener(): void {
    clearTimeout(this.temporizador);
  }

  private limpiar(): void {
    clearTimeout(this.temporizador);
    this.token = null;
    this.publicar({ estado: "anonimo", usuario: null });
  }

  private publicar(estado: EstadoSesion): void {
    this.instantanea = estado;
    for (const oyente of this.oyentes) oyente();
  }
}
