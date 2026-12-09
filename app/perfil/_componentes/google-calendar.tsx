"use client";

import { useCallback, useState } from "react";
import { CLIENT_ID, cargarScript } from "@/components/boton-google";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ConexionGoogleCalendar } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const ALCANCE = "https://www.googleapis.com/auth/calendar.events";

/**
 * CA-4.6 a CA-4.9: la Arquitecta conecta su propio Google Calendar. La web
 * pide el código de autorización con Google Identity Services y el backend lo
 * canjea; el token nunca pasa por el navegador.
 */
export function GoogleCalendar() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<ConexionGoogleCalendar>(api.GET("/integraciones/google-calendar")), [api]);
  const { datos, setDatos, error: errorCarga } = useCarga(cargar);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function conectar() {
    setError(null);
    setCargando(true);
    try {
      const google = await cargarScript();
      const codigo = await new Promise<string>((resolver, rechazar) => {
        google.accounts.oauth2
          .initCodeClient({
            client_id: CLIENT_ID!,
            scope: ALCANCE,
            ux_mode: "popup",
            // Sin consentimiento explícito, Google no repite el refresh token al reconectar (H3).
            prompt: "consent",
            callback: (r) => (r.code ? resolver(r.code) : rechazar(new Error(r.error ?? "sin código"))),
            error_callback: (e) => rechazar(new Error(e.type)),
          })
          .requestCode();
      });
      setDatos(await pedir<ConexionGoogleCalendar>(api.POST("/integraciones/google-calendar/conectar", { body: { codigo } })));
    } catch (e) {
      setError(e instanceof Error && !("problema" in e) ? "No se completó la autorización de Google." : mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  async function desconectar() {
    setError(null);
    setCargando(true);
    try {
      await pedir(api.DELETE("/integraciones/google-calendar"));
      setDatos({ conectada: false, estado: null });
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Seccion
      titulo="Google Calendar"
      descripcion="Las citas se publican en tu calendario y tus horarios ocupados aparecen en la agenda. La agenda funciona igual sin conectarlo."
    >
      <Aviso>{errorCarga ?? error}</Aviso>
      {datos?.estado === "CON_ERROR" ? (
        <Aviso>No pudimos sincronizar con tu calendario: la conexión falló o se revocó. Reconectalo para seguir.</Aviso>
      ) : null}
      {datos ? (
        <div className="flex flex-wrap items-center gap-4">
          <p className="text-sm">{datos.conectada ? (datos.estado === "CON_ERROR" ? "Conectado, con error" : "Conectado") : "Sin conectar"}</p>
          {!CLIENT_ID ? (
            <p className="text-xs text-tinta/55">La conexión con Google no está configurada en este entorno.</p>
          ) : !datos.conectada || datos.estado === "CON_ERROR" ? (
            <Boton variante="secundario" cargando={cargando} onClick={() => void conectar()}>
              {datos.conectada ? "Reconectar" : "Conectar Google Calendar"}
            </Boton>
          ) : null}
          {datos.conectada ? (
            <Boton variante="texto" disabled={cargando} onClick={() => void desconectar()}>
              Desconectar
            </Boton>
          ) : null}
        </div>
      ) : null}
    </Seccion>
  );
}
