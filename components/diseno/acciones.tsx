"use client";
// Spec 008 (T022, T023): lo que cada rol hace con una versión o un ambiente.
// Dis: subir, corregir y publicar el borrador; marcarlo listo. Arq: liberar
// o devolver la v1; "Sin diseño" y reabrir por adicional. Cliente: aprobar.
import { useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { AmbienteDeResumen, DetalleVersionDiseno, MarcadorDiseno } from "@/lib/api/tipos";
import { ACEPTA_DISENO, limiteDeTipo, type RolDiseno, tamanoLegible, tipoArchivoDiseno } from "@/lib/diseno";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { subirArchivoDiseno } from "./archivos";

export type Mensaje = { tipo?: "exito" | "error"; texto: string } | null;

export function Borrador({
  obraId,
  detalle,
  primera,
  ambienteId,
  token,
  alCambiar,
  alPublicar,
  avisar,
}: {
  obraId: string;
  detalle: DetalleVersionDiseno;
  /** Ninguna versión del ambiente se publicó todavía: va a la Arquitecta (CA-1.3). */
  primera: boolean;
  ambienteId: string | null;
  token: () => string | null;
  alCambiar: () => void;
  alPublicar: () => void;
  avisar: (m: Mensaje) => void;
}) {
  const { api } = useSesion();
  const [subiendo, setSubiendo] = useState<{ nombre: string; progreso: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [resuelve, setResuelve] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [titulo, setTitulo] = useState(detalle.titulo);
  const [notas, setNotas] = useState(detalle.notas ?? "");
  const [guardando, setGuardando] = useState(false);
  const cambiado = titulo.trim() !== detalle.titulo || notas.trim() !== (detalle.notas ?? "");
  const cargarAbiertas = useCallback(
    () =>
      ambienteId && !primera
        ? pedir<MarcadorDiseno[]>(
            api.GET("/obras/{id}/diseno/observaciones", { params: { path: { id: obraId }, query: { ambienteId } } }),
          )
        : Promise.resolve([] as MarcadorDiseno[]),
    [api, obraId, ambienteId, primera],
  );
  const { datos: observaciones } = useCarga(cargarAbiertas);
  const abiertas = (observaciones ?? []).filter((m) => m.estado === "PENDIENTE" || m.estado === "EN_REVISION");

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    setError(null);
    for (const archivo of Array.from(archivos)) {
      const tipo = tipoArchivoDiseno(archivo);
      if (!tipo) {
        setError(`${archivo.name}: ese tipo de archivo no se admite.`);
        continue;
      }
      if (archivo.size > limiteDeTipo(tipo)) {
        setError(`${archivo.name} supera ${tamanoLegible(limiteDeTipo(tipo))}.`);
        continue;
      }
      setSubiendo((s) => [...s, { nombre: archivo.name, progreso: 0 }]);
      try {
        await subirArchivoDiseno({
          entidad: "diseno-version",
          versionId: detalle.id,
          archivo,
          tipo,
          token,
          alProgresar: (p) => setSubiendo((s) => s.map((x) => (x.nombre === archivo.name ? { ...x, progreso: p } : x))),
        });
      } catch (e) {
        setError(`${archivo.name}: ${(e as Error).message}`);
      } finally {
        setSubiendo((s) => s.filter((x) => x.nombre !== archivo.name));
      }
    }
    alCambiar();
  }

  async function quitar(archivoId: string) {
    await pedir(
      api.DELETE("/diseno/versiones/{vid}/archivos/{archivoId}", { params: { path: { vid: detalle.id, archivoId } } }),
    ).catch((e) => setError(mensajeDeError(e)));
    alCambiar();
  }

  /** CA-1.1: título y notas del borrador, con la versión vigente. */
  async function guardarTexto(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) return;
    setGuardando(true);
    setError(null);
    try {
      await pedir(
        api.PATCH("/diseno/versiones/{vid}", {
          params: { path: { vid: detalle.id } },
          body: { version: detalle.version, titulo: titulo.trim(), notas: notas.trim() || null },
        }),
      );
      alCambiar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function publicar() {
    setEnviando(true);
    setError(null);
    try {
      const r = await pedir<DetalleVersionDiseno>(
        api.POST("/diseno/versiones/{vid}/publicar", {
          params: { path: { vid: detalle.id } },
          body: { version: detalle.version, ...(resuelve.length ? { resuelve } : {}) },
        }),
      );
      avisar({
        tipo: "exito",
        texto:
          r.estado === "POR_LIBERAR"
            ? "Publicada. La Arquitecta la revisa antes de que la vea el cliente."
            : "Publicada. El cliente ya la puede ver.",
      });
      alPublicar();
    } catch (e) {
      setError(mensajeDeError(e));
      setEnviando(false);
    }
  }

  async function descartar() {
    try {
      await pedir(api.DELETE("/diseno/versiones/{vid}", { params: { path: { vid: detalle.id } } }));
      alPublicar();
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <div className="flex flex-col gap-3 border p-4">
      <form onSubmit={guardarTexto} aria-label="Título y notas" className="flex flex-col gap-2">
        <Campo etiqueta="Título" value={titulo} maxLength={150} onChange={(e) => setTitulo(e.target.value)} />
        <AreaTexto
          etiqueta="Notas para el cliente (opcional)"
          value={notas}
          maxLength={2000}
          onChange={(e) => setNotas(e.target.value)}
        />
        {cambiado ? (
          <Boton
            type="submit"
            variante="secundario"
            className="self-start"
            cargando={guardando}
            disabled={!titulo.trim()}
          >
            Guardar título y notas
          </Boton>
        ) : null}
      </form>
      <label className="flex flex-col gap-1">
        <span className="etiqueta">Subir imágenes, PDF o modelos (DWG, DXF, SKP)</span>
        <input
          type="file"
          multiple
          accept={ACEPTA_DISENO}
          onChange={(e) => void subir(e.target.files)}
          className="min-h-11"
        />
      </label>
      {subiendo.map((s) => (
        <p key={s.nombre} role="status">
          Subiendo {s.nombre}… {Math.round(s.progreso * 100)}%
        </p>
      ))}
      {detalle.archivos.length ? (
        <ul aria-label="Archivos de la versión" className="flex flex-col gap-1">
          {detalle.archivos.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 border-b">
              <span>
                {a.nombre} <span className="text-tinta/60">· {tamanoLegible(a.bytes)}</span>
              </span>
              <Boton variante="texto" onClick={() => void quitar(a.id)}>
                Quitar
              </Boton>
            </li>
          ))}
        </ul>
      ) : null}
      {abiertas.length ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="etiqueta">Esta versión corrige</legend>
          {abiertas.map((m) => (
            <label key={m.id} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={resuelve.includes(m.id)}
                onChange={(e) => setResuelve((r) => (e.target.checked ? [...r, m.id] : r.filter((x) => x !== m.id)))}
              />
              {m.rotulo} (v{m.versionNumero}) · {m.mensajes[0]?.texto}
            </label>
          ))}
        </fieldset>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-2">
        <Boton
          onClick={() => void publicar()}
          cargando={enviando}
          disabled={!detalle.archivos.length || subiendo.length > 0}
        >
          {primera ? "Publicar para la Arquitecta" : "Publicar al cliente"}
        </Boton>
        {detalle.numero === null ? (
          <Boton variante="texto" onClick={() => void descartar()}>
            Descartar borrador
          </Boton>
        ) : null}
      </div>
    </div>
  );
}

type Faltante = { itemId: string; concepto: string };

export function AccionesVersion({
  detalle,
  ambiente,
  puedeEscribir,
  rol,
  alCambiar,
  alAprobar,
  avisar,
}: {
  detalle: DetalleVersionDiseno;
  ambiente: AmbienteDeResumen;
  puedeEscribir: boolean;
  rol: RolDiseno;
  alCambiar: () => void;
  alAprobar: () => void;
  avisar: (m: Mensaje) => void;
}) {
  const { api } = useSesion();
  const [enviando, setEnviando] = useState(false);
  const [comentario, setComentario] = useState("");
  const [faltantes, setFaltantes] = useState<Faltante[]>([]);
  const [error, setError] = useState<string | null>(null);
  const vid = detalle.id;
  const version = detalle.version;
  const params = { params: { path: { vid } } };

  async function hacer(que: "liberar" | "devolver" | "lista-para-aprobar" | "aprobar") {
    setEnviando(true);
    setError(null);
    setFaltantes([]);
    try {
      if (que === "liberar") await pedir(api.POST("/diseno/versiones/{vid}/liberar", { ...params, body: { version } }));
      if (que === "devolver")
        await pedir(
          api.POST("/diseno/versiones/{vid}/devolver", { ...params, body: { version, comentario: comentario.trim() } }),
        );
      if (que === "lista-para-aprobar")
        await pedir(api.POST("/diseno/versiones/{vid}/lista-para-aprobar", { ...params, body: { version } }));
      if (que === "aprobar") {
        await pedir(api.POST("/diseno/versiones/{vid}/aprobar", { ...params, body: { version, confirmo: true } }));
        alAprobar();
      }
      avisar({
        tipo: "exito",
        texto: {
          liberar: "Liberada: el cliente ya la ve.",
          devolver: "Devuelta al Diseñador.",
          "lista-para-aprobar": "Avisamos al cliente que la puede aprobar.",
          aprobar: `Aprobaste el diseño de ${ambiente.nombre}.`,
        }[que],
      });
      alCambiar();
    } catch (e) {
      if (e instanceof ErrorApi && e.codigo === "CHECKLIST_INCOMPLETO")
        setFaltantes((e.problema.faltantes as Faltante[] | undefined) ?? []);
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  if (ambiente.estado !== "ABIERTO" || !puedeEscribir) return null;
  if (rol === "ARQ" && detalle.estado === "POR_LIBERAR")
    return (
      <div className="flex flex-col gap-3 border p-4">
        <h3 className="font-serif text-xl">Revisar la primera propuesta</h3>
        {error ? <Aviso>{error}</Aviso> : null}
        {faltantes.length ? (
          <ul aria-label="Faltan en el checklist" className="list-disc pl-6">
            {faltantes.map((f) => (
              <li key={f.itemId}>{f.concepto}</li>
            ))}
          </ul>
        ) : null}
        <Deslizar
          etiqueta="Deslizá para liberarla al cliente"
          cargando={enviando}
          alConfirmar={() => void hacer("liberar")}
        />
        <AreaTexto
          etiqueta="O devolvela con un comentario"
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
        />
        <Boton
          variante="secundario"
          className="self-start"
          disabled={comentario.trim().length < 3 || enviando}
          onClick={() => void hacer("devolver")}
        >
          Devolver al Diseñador
        </Boton>
      </div>
    );
  if (rol === "DIS" && detalle.estado === "PUBLICADA" && !detalle.listaParaAprobar)
    return (
      <div className="flex flex-col gap-2">
        {error ? <Aviso>{error}</Aviso> : null}
        <Boton
          variante="secundario"
          className="self-start"
          cargando={enviando}
          onClick={() => void hacer("lista-para-aprobar")}
        >
          Marcar lista para aprobar
        </Boton>
      </div>
    );
  if (rol === "CLI" && detalle.estado === "PUBLICADA" && detalle.listaParaAprobar)
    return (
      <div className="flex flex-col gap-3 border p-4">
        <h3 className="font-serif text-xl">¿Te gusta cómo quedó?</h3>
        <p className="text-tinta/80">
          Si aprobás el diseño de {ambiente.nombre}, queda firme: para cambiarlo después hace falta un adicional.
        </p>
        {error ? <Aviso>{error}</Aviso> : null}
        <Deslizar
          etiqueta={`Deslizá para aprobar ${ambiente.nombre}`}
          cargando={enviando}
          alConfirmar={() => void hacer("aprobar")}
        />
      </div>
    );
  return null;
}

type Adicional = { id: string; numero: string; objeto: string; obraId?: string | null };

export function AccionesAmbiente({
  obraId,
  clienteId,
  ambiente,
  cerrado,
  sinVersiones,
  alCambiar,
  avisar,
}: {
  obraId: string;
  clienteId?: string;
  ambiente: AmbienteDeResumen;
  cerrado: boolean;
  sinVersiones: boolean;
  alCambiar: () => void;
  avisar: (m: Mensaje) => void;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState<"EXCLUIR" | "REABRIR" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [adicional, setAdicional] = useState("");
  const [adicionales, setAdicionales] = useState<{ id: string; texto: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const reabrible = ambiente.estado === "APROBADO" || (ambiente.estado === "EXCLUIDO" && cerrado);

  useEffect(() => {
    if (abierto !== "REABRIR" || adicionales) return;
    let vivo = true;
    // RF-8: solo un adicional aceptado de esta obra reabre el diseño.
    (clienteId
      ? pedir<Adicional[]>(api.GET("/presupuestos", { params: { query: { clienteId, estado: "ACEPTADO" } } }))
      : Promise.resolve([] as Adicional[])
    )
      .then(
        (ps) =>
          vivo &&
          setAdicionales(
            ps.filter((p) => p.obraId === obraId).map((p) => ({ id: p.id, texto: `${p.numero} · ${p.objeto}` })),
          ),
      )
      .catch(() => vivo && setAdicionales([]));
    return () => {
      vivo = false;
    };
  }, [abierto, api, clienteId, obraId, adicionales]);

  async function enviar(que: "excluir" | "incluir" | "reabrir") {
    setEnviando(true);
    setError(null);
    try {
      const path = { id: obraId };
      if (que === "excluir")
        await pedir(
          api.POST("/obras/{id}/diseno/ambientes/excluir", {
            params: { path },
            body: { ambiente: ambiente.nombre, motivo: motivo.trim() },
          }),
        );
      if (que === "incluir" && ambiente.id)
        await pedir(
          api.POST("/obras/{id}/diseno/ambientes/incluir", {
            params: { path },
            body: { ambienteId: ambiente.id, version: ambiente.version },
          }),
        );
      if (que === "reabrir")
        await pedir(
          api.POST("/obras/{id}/diseno/ambientes/reabrir", {
            params: { path },
            body: { ambiente: ambiente.nombre, presupuestoAdicionalId: adicional, motivo: motivo.trim() },
          }),
        );
      avisar({
        tipo: "exito",
        texto: { excluir: "Marcado sin diseño.", incluir: "Vuelve a tener diseño.", reabrir: "Ambiente reabierto." }[
          que
        ],
      });
      setAbierto(null);
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {ambiente.estado === "ABIERTO" && sinVersiones ? (
          <Boton variante="texto" onClick={() => setAbierto(abierto === "EXCLUIR" ? null : "EXCLUIR")}>
            Sin diseño
          </Boton>
        ) : null}
        {ambiente.estado === "EXCLUIDO" && !cerrado ? (
          <Boton variante="texto" cargando={enviando} onClick={() => void enviar("incluir")}>
            Volver a incluir
          </Boton>
        ) : null}
        {reabrible ? (
          <Boton variante="texto" onClick={() => setAbierto(abierto === "REABRIR" ? null : "REABRIR")}>
            Reabrir por un adicional
          </Boton>
        ) : null}
      </div>
      {abierto ? (
        <div className="flex flex-col gap-3 border p-4">
          {abierto === "REABRIR" ? (
            adicionales?.length ? (
              <Selector
                etiqueta="Adicional aceptado"
                value={adicional}
                onChange={(e) => setAdicional(e.target.value)}
                opciones={[
                  { valor: "", texto: "Elegí el adicional" },
                  ...adicionales.map((a) => ({ valor: a.id, texto: a.texto })),
                ]}
              />
            ) : (
              <p className="text-tinta/70">
                {adicionales
                  ? "La obra no tiene adicionales aceptados. Primero acordá el adicional con el cliente."
                  : "Buscando adicionales…"}
              </p>
            )
          ) : null}
          <AreaTexto etiqueta="Motivo" value={motivo} maxLength={500} onChange={(e) => setMotivo(e.target.value)} />
          {error ? <Aviso>{error}</Aviso> : null}
          <Boton
            className="self-start"
            cargando={enviando}
            disabled={motivo.trim().length < 3 || (abierto === "REABRIR" && !adicional)}
            onClick={() => void enviar(abierto === "EXCLUIR" ? "excluir" : "reabrir")}
          >
            {abierto === "EXCLUIR" ? "Marcar sin diseño" : "Reabrir"}
          </Boton>
        </div>
      ) : null}
    </div>
  );
}
