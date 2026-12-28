"use client";

// Spec 010 RF-6 y RF-7 (vista del estudio): credenciales del contratista y de
// sus ayudantes. Administración revoca (CA-7.2) o emite una nueva, que
// reemplaza a la activa (H14). La Arquitecta las ve sin DNI ni enlace.
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Credencial, Legajo } from "@/lib/api/tipos";
import { fechaHora } from "@/lib/textos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function SeccionCredenciales({ l, editable }: { l: Legajo; editable: boolean }) {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<Credencial[]>(api.GET("/legajos/{id}/credenciales", { params: { path: { id: l.id } } })), [api, l.id]);
  const { datos, error, recargar } = useCarga(cargar);
  const [persona, setPersona] = useState("");
  const [emitiendo, setEmitiendo] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  if (l.usuario.perfil !== "CONTRATISTA") return null;

  const personas = [
    { valor: "", texto: `${l.usuario.nombre} ${l.usuario.apellido} (titular)` },
    ...l.ayudantes.filter((a) => a.activo).map((a) => ({ valor: a.id, texto: `${a.nombre} (ayudante)` })),
  ];
  const activas = (datos ?? []).filter((c) => c.estado === "ACTIVA");
  const revocadas = (datos ?? []).filter((c) => c.estado === "REVOCADA");

  async function emitir() {
    setEmitiendo(true);
    setErrorAccion(null);
    setAviso(null);
    try {
      await pedir(api.POST("/legajos/{id}/credenciales", { params: { path: { id: l.id } }, body: persona ? { ayudanteId: persona } : {} }));
      setAviso("Credencial emitida. Si había una activa, quedó revocada.");
      await recargar();
    } catch (e) {
      setErrorAccion(mensajeDeError(e));
    } finally {
      setEmitiendo(false);
    }
  }

  return (
    <Seccion titulo="Credenciales" descripcion="El QR que muestran en la obra. Se emite la primera vez que se usa.">
      <Aviso>{error}</Aviso>
      <Aviso tipo="exito">{aviso}</Aviso>
      {datos && !datos.length ? <EstadoVacio compacto titulo="Sin credenciales" pista="Se emiten cuando el contratista abre Mi credencial o cuando las emitís acá." /> : null}
      {activas.length ? (
        <ul className="flex flex-col divide-y border-y">
          {activas.map((c) => (
            <FilaCredencial key={c.id} c={c} editable={editable} alCambiar={recargar} />
          ))}
        </ul>
      ) : null}
      {editable ? (
        <div className="flex flex-wrap items-end gap-3">
          <Selector etiqueta="Emitir una credencial nueva para" value={persona} onChange={(e) => setPersona(e.target.value)} opciones={personas} />
          <Boton variante="secundario" cargando={emitiendo} onClick={() => void emitir()}>
            Emitir credencial
          </Boton>
        </div>
      ) : null}
      <Aviso>{errorAccion}</Aviso>
      {revocadas.length ? (
        <details>
          <summary className="etiqueta flex min-h-11 cursor-pointer items-center text-tinta/60">Revocadas ({revocadas.length})</summary>
          <ul className="text-sm text-tinta/70">
            {revocadas.map((c) => (
              <li key={c.id} className="py-1">
                {c.nombre} · revocada {fechaHora(c.revocadaEn)}
                {c.motivoRevocacion ? ` · ${c.motivoRevocacion}` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Seccion>
  );
}

function FilaCredencial({ c, editable, alCambiar }: { c: Credencial; editable: boolean; alCambiar: () => Promise<void> }) {
  const { api } = useSesion();
  const [revocando, setRevocando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function revocar() {
    setEnviando(true);
    setError(null);
    try {
      await pedir(api.POST("/credenciales/{id}/revocar", { params: { path: { id: c.id } }, body: { motivo: motivo.trim() } }));
      setRevocando(false);
      await alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">
          {c.nombre} <span className="text-sm font-normal text-tinta/60">{c.persona === "AYUDANTE" ? "· ayudante" : "· titular"}</span>
        </p>
        <p className={`etiqueta px-2 py-0.5 ${c.habilitadoHoy ? "bg-salvia/40" : "border border-tinta/40"}`}>Habilitado hoy: {c.habilitadoHoy ? "Sí" : "No"}</p>
      </div>
      <p className="text-sm text-tinta/60">Emitida {fechaHora(c.emitidaEn)}</p>
      <Aviso>{error}</Aviso>
      {editable ? (
        revocando ? (
          <div className="flex flex-col gap-3">
            <AreaTexto etiqueta="¿Por qué la revocás?" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <div className="flex gap-3">
              <Boton variante="secundario" disabled={motivo.trim().length < 3} cargando={enviando} onClick={() => void revocar()}>
                Revocar credencial
              </Boton>
              <Boton variante="texto" onClick={() => setRevocando(false)}>
                Cancelar
              </Boton>
            </div>
          </div>
        ) : (
          <Boton variante="texto" className="self-start" onClick={() => setRevocando(true)}>
            Revocar
          </Boton>
        )
      ) : null}
    </li>
  );
}
