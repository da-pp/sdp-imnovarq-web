"use client";

// Spec 013 (CA-2.1, H16): los comentarios de una selección. Son inmutables; los
// escriben la Arquitecta y el titular o un contacto Completo (`puedo.comentar`)
// y cada uno avisa por email a la otra parte.
import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ComentarioSeleccion } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";
import { armarComentario } from "@/lib/terminaciones";
import { fechaHora, NOMBRE_PERFIL } from "@/lib/textos";

export function Comentarios({
  seleccionId,
  comentarios,
  puedeComentar,
  alComentar,
}: {
  seleccionId: string;
  comentarios: ComentarioSeleccion[];
  puedeComentar: boolean;
  alComentar: (texto: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [id, setId] = useState(nuevoId);
  const [texto, setTexto] = useState("");
  const [errorTexto, setErrorTexto] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar() {
    const r = armarComentario(id, texto);
    if ("error" in r) return setErrorTexto(r.error);
    setErrorTexto(undefined);
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/selecciones/{id}/comentarios", { params: { path: { id: seleccionId } }, body: r.cuerpo }));
      setTexto("");
      setId(nuevoId());
      await alComentar("Comentario enviado.");
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  if (!comentarios.length && !puedeComentar) return null;
  return (
    <div className="flex flex-col gap-3">
      <h4 className="etiqueta text-tinta/60">Comentarios</h4>
      {comentarios.length ? (
        <ul className="divide-y border-y text-sm">
          {comentarios.map((c) => (
            <li key={c.id} className="flex flex-col gap-0.5 py-2">
              <span className="text-xs text-tinta/60">
                {c.autor.nombre}
                {c.autor.rol in NOMBRE_PERFIL ? ` (${NOMBRE_PERFIL[c.autor.rol as keyof typeof NOMBRE_PERFIL]})` : ""} · {fechaHora(c.creadoEn)}
              </span>
              <span className="whitespace-pre-line">{c.texto}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {puedeComentar ? (
        <div className="flex flex-col gap-2">
          <AreaTexto etiqueta="Tu comentario" value={texto} maxLength={1000} onChange={(e) => setTexto(e.target.value)} error={errorTexto} />
          <Boton variante="secundario" className="self-start" cargando={ocupado} onClick={() => void enviar()}>
            Comentar
          </Boton>
          {error ? <Aviso>{error}</Aviso> : null}
        </div>
      ) : null}
    </div>
  );
}
