"use client";

import { useEffect, useRef } from "react";

export type Google = {
  accounts: {
    oauth2: {
      initCodeClient: (o: {
        client_id: string;
        scope: string;
        ux_mode: "popup";
        // "consent": Google vuelve a entregar el refresh token al reconectar.
        prompt?: "" | "none" | "consent" | "select_account";
        callback: (r: { code?: string; error?: string }) => void;
        error_callback?: (e: { type: string }) => void;
      }) => { requestCode: () => void };
    };
    id: {
      initialize: (o: { client_id: string; callback: (r: { credential: string }) => void }) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
    };
  };
};

export const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const SCRIPT = "https://accounts.google.com/gsi/client";

export function cargarScript(): Promise<Google> {
  const w = window as unknown as { google?: Google };
  if (w.google) return Promise.resolve(w.google);
  return new Promise((resolver, rechazar) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (w.google ? resolver(w.google) : rechazar(new Error("Google no cargó")));
    s.onerror = () => rechazar(new Error("Google no cargó"));
    document.head.append(s);
  });
}

/**
 * Botón de Google Identity Services: entrega el id_token que valida el backend
 * (CA-3.5). Sin NEXT_PUBLIC_GOOGLE_CLIENT_ID no se muestra.
 */
export function BotonGoogle({ alObtenerToken, texto = "signin_with" }: { alObtenerToken: (idToken: string) => void; texto?: string }) {
  const contenedor = useRef<HTMLDivElement>(null);
  const callback = useRef(alObtenerToken);

  useEffect(() => {
    callback.current = alObtenerToken;
  }, [alObtenerToken]);

  useEffect(() => {
    if (!CLIENT_ID || !contenedor.current) return;
    let vigente = true;
    cargarScript()
      .then((google) => {
        if (!vigente || !contenedor.current) return;
        google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => callback.current(r.credential) });
        google.accounts.id.renderButton(contenedor.current, { theme: "outline", shape: "rectangular", text: texto, width: 320 });
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [texto]);

  if (!CLIENT_ID) return null;
  return <div ref={contenedor} className="min-h-10" />;
}
