"use client";
// Spec 008 (T021, CA-4.1 a 4.3): el hilo de un marcador, con sus acciones
// según el rol. Las respuestas no avisan por email (plan §6.3).
import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { MarcadorDiseno } from "@/lib/api/tipos";
import { type AccionObservacion, accionesObservacion, type RolDiseno, TEXTO_ESTADO_OBSERVACION } from "@/lib/diseno";
import { useSesion } from "@/lib/sesion/sesion";
import { diaParaMostrar } from "@/lib/cobros";
import { useArchivo } from "./archivos";

const TEXTO_ACCION: Record<AccionObservacion, string> = {
  REVISAR: "Lo estoy revisando",
  CORREGIR: "Marcar corregido",
  APROBAR: "Aprobar la corrección",
  DEVOLVER: "Todavía no",
};

export function Hilo({
  marcador,
  rol,
  puedeEscribir,
  alCambiar,
}: {
  marcador: MarcadorDiseno;
  rol: RolDiseno;
  /** Con el ambiente abierto y permiso de escritura. */
  puedeEscribir: boolean;
  alCambiar: () => void;
}) {
  const { api } = useSesion();
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devolviendo, setDevolviendo] = useState(false);
  const acciones = puedeEscribir ? accionesObservacion(marcador, rol) : [];

  async function responder(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setEnviando(true);
    setError(null);
    try {
      await pedir(
        api.POST("/diseno/marcadores/{mid}/mensajes", {
          params: { path: { mid: marcador.id } },
          body: { id: crypto.randomUUID(), texto: texto.trim() },
        }),
      );
      setTexto("");
      alCambiar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  async function accion(a: AccionObservacion) {
    if (a === "DEVOLVER" && !devolviendo) {
      setDevolviendo(true);
      return;
    }
    if (a === "DEVOLVER" && texto.trim().length < 3) {
      setError("Contá qué falta corregir.");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await pedir(
        api.POST("/diseno/marcadores/{mid}/transiciones", {
          params: { path: { mid: marcador.id } },
          body: {
            version: marcador.version,
            accion: a,
            ...(a === "DEVOLVER" ? { comentario: texto.trim() } : {}),
          },
        }),
      );
      setTexto("");
      setDevolviendo(false);
      alCambiar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label={`Marcador ${marcador.rotulo}`} className="flex flex-col gap-3 border p-4">
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-serif text-xl">
          {marcador.interno ? "Nota interna" : "Marcador"} {marcador.rotulo}
          {marcador.versionNumero ? <span className="text-tinta/60"> · v{marcador.versionNumero}</span> : null}
        </h3>
        <span className="etiqueta border px-2 py-0.5">{TEXTO_ESTADO_OBSERVACION[marcador.estado]}</span>
      </header>
      <ol className="flex flex-col gap-3">
        {marcador.mensajes.map((m) => (
          <li key={m.id} className="flex flex-col gap-1">
            <p className="text-sm text-tinta/60">
              {m.autor} · {diaParaMostrar(m.createdAt.slice(0, 10))}
            </p>
            <p className="whitespace-pre-wrap">{m.texto}</p>
            {m.adjuntoId ? <Adjunto versionId={marcador.versionId} archivoId={m.adjuntoId} /> : null}
          </li>
        ))}
      </ol>
      {error ? <Aviso>{error}</Aviso> : null}
      {puedeEscribir ? (
        <form onSubmit={responder} className="flex flex-col gap-2">
          <AreaTexto
            etiqueta={devolviendo ? "¿Qué falta corregir?" : "Responder"}
            value={texto}
            maxLength={2000}
            onChange={(e) => setTexto(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {!devolviendo ? (
              <Boton type="submit" variante="secundario" cargando={enviando} disabled={!texto.trim()}>
                Responder
              </Boton>
            ) : null}
            {acciones.map((a) => (
              <Boton
                key={a}
                type="button"
                variante={a === "APROBAR" || a === "CORREGIR" ? "principal" : "secundario"}
                disabled={enviando}
                onClick={() => void accion(a)}
              >
                {devolviendo && a === "DEVOLVER" ? "Devolver con este comentario" : TEXTO_ACCION[a]}
              </Boton>
            ))}
          </div>
        </form>
      ) : null}
    </section>
  );
}

function Adjunto({ versionId, archivoId }: { versionId: string; archivoId: string }) {
  const a = useArchivo(versionId, archivoId);
  return a?.url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={a.url} alt="Foto de referencia" className="max-h-48 max-w-full self-start border" />
  ) : null;
}
