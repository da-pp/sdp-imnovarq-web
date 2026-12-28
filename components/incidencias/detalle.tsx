"use client";

// Spec 015 (plan §6.8): detalle de una incidencia para la Arquitecta, el
// responsable y quien la abrió. Fotos de apertura y resolución, historial y
// una acción principal según `puedo`: Asignar, Marcar resuelta, Cerrar o
// Reabrir. La Arquitecta además ajusta criticidad, visibilidad y contactos,
// genera el adicional de un problema técnico y, con `?suspender=1` en una
// Crítica, confirma la suspensión de la obra en un paso (CA-2.1, H13).
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Selector } from "@/components/ui/campo";
import { ErrorApi, pedir } from "@/lib/api/errores";
import type {
  AdicionalIncidencia,
  CarpetaObra,
  ContactoExterno,
  CriticidadIncidencia,
  IncidenciaArquitecta,
  IncidenciaSegunRol,
  Perfil,
  ResponsableIncidencia,
} from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import {
  abreSuspension,
  accionPrincipal,
  armarAsignacion,
  armarCierre,
  armarEdicion,
  armarReapertura,
  armarResolucion,
  claseCriticidad,
  claseEstadoIncidencia,
  CRITICIDADES,
  esVistaArquitecta,
  fotosPorMomento,
  mensajeIncidencia,
  motivoSuspension,
  NOMBRE_ACCION_INCIDENCIA,
  NOMBRE_CRITICIDAD,
  NOMBRE_ESTADO_INCIDENCIA,
  NOMBRE_TIPO_INCIDENCIA,
  objetoAdicional,
  puedo as puedoDe,
} from "@/lib/incidencias";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora, NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";
import { FotoApi, SubirFotos } from "./fotos";

const perfilEnLlano = (p: string) => NOMBRE_PERFIL[p as Perfil] ?? p;

export function DetalleIncidencia() {
  const { api } = useSesion();
  const { id: obraId, incidenciaId } = useParams<{ id: string; incidenciaId: string }>();
  const parametros = useSearchParams();
  const router = useRouter();
  const cargar = useCallback(() => pedir<IncidenciaSegunRol>(api.GET("/incidencias/{id}", { params: { path: { id: incidenciaId } } })), [api, incidenciaId]);
  const { datos: i, setDatos, error, recargar } = useCarga(cargar);
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(
    parametros.get("creada") ? { tipo: "exito", texto: "Listo: la incidencia quedó abierta." } : null,
  );

  if (error) return <Aviso>{error}</Aviso>;
  if (!i) return <p role="status">Cargando…</p>;

  const p = puedoDe(i);
  const arq = esVistaArquitecta(i) ? i : null;
  const principal = accionPrincipal(i);
  const { apertura, resolucion } = fotosPorMomento(i.fotos);
  const foto = (fotoId: string) => () =>
    api.GET("/incidencias/{id}/fotos/{fotoId}", { params: { path: { id: i.id, fotoId } }, parseAs: "blob" });

  /** Aplica la respuesta de una acción; si la incidencia cambió, recarga. */
  async function hacer(llamada: () => Promise<IncidenciaSegunRol>, exito: string): Promise<boolean> {
    setAviso(null);
    try {
      setDatos(await llamada());
      setAviso({ tipo: "exito", texto: exito });
      return true;
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeIncidencia(e) });
      if (e instanceof ErrorApi && e.codigo === "INCIDENCIA_MODIFICADA") await recargar();
      return false;
    }
  }
  const path = { params: { path: { id: i.id } } };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-24" data-testid="detalle-incidencia">
      <header className="flex flex-col gap-2">
        <Link href={`/obras/${obraId}/incidencias`} className="etiqueta text-tinta/60 hover:underline">
          ← Incidencias de {i.obra.nombre}
        </Link>
        <p className="etiqueta text-salvia">{NOMBRE_TIPO_INCIDENCIA[i.tipo]}</p>
        <h1 className="font-serif text-3xl whitespace-pre-line">{i.descripcion}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`etiqueta px-2 py-0.5 ${claseEstadoIncidencia(i.estado)}`} data-testid="estado-incidencia">
            {NOMBRE_ESTADO_INCIDENCIA[i.estado]}
          </span>
          <span className={`etiqueta px-2 py-0.5 ${claseCriticidad(i.criticidad)}`} data-testid="criticidad-incidencia">
            {NOMBRE_CRITICIDAD[i.criticidad]}
          </span>
          {arq?.visibleCliente ? <span className="etiqueta px-2 py-0.5 border border-salvia">Visible para el cliente</span> : null}
        </p>
      </header>

      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      {arq && p.suspenderObra ? (
        <Suspender
          incidencia={arq}
          abierto={abreSuspension(parametros.get("suspender"), p)}
          alSuspender={async () => {
            router.replace(`/obras/${obraId}/incidencias/${i.id}`, { scroll: false });
            await recargar();
            setAviso({ tipo: "exito", texto: "La obra quedó suspendida." });
          }}
        />
      ) : null}

      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <Dato titulo="Responsable">{i.responsable ? `${i.responsable.nombre} (${perfilEnLlano(i.responsable.perfil)})` : "Sin asignar"}</Dato>
        <Dato titulo="La abrió">
          {i.abiertaPor.nombre} ({perfilEnLlano(i.abiertaPor.perfil)}) · {fechaHora(i.creadaEn)}
        </Dato>
        {i.tarea ? (
          <Dato titulo="Tarea">
            {arq ? (
              <Link href={`/obras/${obraId}/tareas/${i.tarea.id}`} className="underline underline-offset-4">
                {i.tarea.titulo}
              </Link>
            ) : (
              i.tarea.titulo
            )}
            {i.tipo === "BLOQUEO_TAREA" && i.estado !== "RESUELTA" && i.estado !== "CERRADA" ? (
              <span className="block text-tinta/70">La tarea quedó frenada hasta que se resuelva.</span>
            ) : null}
          </Dato>
        ) : null}
        {i.deCliente ? <Dato titulo="Origen">La abrió el cliente</Dato> : null}
        {i.migrada ? <Dato titulo="Origen">Convertida de un bloqueo manual (sin foto)</Dato> : null}
      </dl>

      {apertura.length ? (
        <Fotos titulo="Fotos del problema">
          {apertura.map((f) => (
            <li key={f.id}>
              <FotoApi cargar={foto(f.id)} nombre="Foto del problema" />
            </li>
          ))}
        </Fotos>
      ) : null}
      {resolucion.length ? (
        <Fotos titulo="Fotos de la resolución">
          {resolucion.map((f) => (
            <li key={f.id}>
              <FotoApi cargar={foto(f.id)} nombre="Foto de la resolución" />
            </li>
          ))}
        </Fotos>
      ) : null}

      {principal === "resolver" ? (
        <Resolver
          obraId={i.obra.id}
          alResolver={(c, fotoIds) => {
            const r = armarResolucion(i.version, c, fotoIds);
            if ("errores" in r) return Promise.resolve(r.errores);
            return hacer(
              () => pedir<IncidenciaSegunRol>(api.POST("/incidencias/{id}/resolver", { ...path, body: r.cuerpo })),
              i.tipo === "BLOQUEO_TAREA" ? "Marcaste la incidencia resuelta: la tarea vuelve a En curso." : "Marcaste la incidencia resuelta.",
            ).then(() => ({}));
          }}
        />
      ) : null}

      {arq && p.asignar ? (
        <Asignar
          incidencia={arq}
          principal={principal === "asignar"}
          alAsignar={(responsableId, comentario) => {
            const r = armarAsignacion(i.version, responsableId, comentario);
            if ("error" in r) return Promise.resolve(r.error);
            return hacer(() => pedir<IncidenciaSegunRol>(api.POST("/incidencias/{id}/asignar", { ...path, body: r.cuerpo })), "Asignada.").then((ok) =>
              ok ? null : "",
            );
          }}
        />
      ) : null}

      {arq && p.cerrar ? (
        <ConComentario
          titulo="Cerrar"
          etiqueta="Comentario (opcional)"
          principal={principal === "cerrar"}
          alConfirmar={(c, visible) => {
            const r = armarCierre(i.version, c, visible);
            if ("error" in r) return Promise.resolve(r.error);
            return hacer(() => pedir<IncidenciaSegunRol>(api.POST("/incidencias/{id}/cerrar", { ...path, body: r.cuerpo })), "Incidencia cerrada.").then((ok) =>
              ok ? null : "",
            );
          }}
        />
      ) : null}

      {arq && p.reabrir ? (
        <ConComentario
          titulo="Reabrir"
          etiqueta="Motivo"
          principal={principal === "reabrir"}
          alConfirmar={(c, visible) => {
            const r = armarReapertura(i.version, c, visible);
            if ("error" in r) return Promise.resolve(r.error);
            return hacer(
              () => pedir<IncidenciaSegunRol>(api.POST("/incidencias/{id}/reabrir", { ...path, body: r.cuerpo })),
              "Reabierta: vuelve a En gestión con el mismo responsable.",
            ).then((ok) => (ok ? null : ""));
          }}
        />
      ) : null}

      {arq && p.editar ? (
        <Ajustes
          incidencia={arq}
          alGuardar={(cambios, exito) => {
            const r = armarEdicion(arq, cambios);
            if (!r) return Promise.resolve();
            return hacer(() => pedir<IncidenciaSegunRol>(api.PATCH("/incidencias/{id}", { ...path, body: r.cuerpo })), exito).then(() => undefined);
          }}
        />
      ) : null}

      {arq && (p.generarAdicional || arq.presupuestoAdicional) ? (
        <Adicional incidencia={arq} alError={(t) => setAviso({ tipo: "error", texto: t })} />
      ) : null}

      {i.contactosExternos.length && !(arq && p.editar) ? (
        <section aria-label="Contactos externos" className="flex flex-col gap-1">
          <h2 className="etiqueta text-tinta/60">Contactos externos</h2>
          <ul className="text-sm">
            {i.contactosExternos.map((c) => (
              <li key={c.id}>
                {c.nombre}
                {c.rol ? ` (${c.rol})` : ""} {c.telefono ?? ""} {c.email ?? ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Historial" className="flex flex-col gap-2">
        <h2 className="etiqueta text-tinta/60">Historial</h2>
        <ol className="flex flex-col gap-2 text-sm" data-testid="historial-incidencia">
          {i.historial.map((h, n) => (
            <li key={n} className="border-l-2 pl-3">
              <p className="etiqueta">
                {NOMBRE_ACCION_INCIDENCIA[h.accion]}
                {h.accion === "ASIGNAR" && h.responsable ? ` a ${h.responsable.nombre}` : ""} · {fechaHora(h.fecha)}
                {h.usuario ? ` · ${h.usuario.nombre}` : ""}
              </p>
              {h.comentario ? (
                <p className="whitespace-pre-line">
                  {h.comentario}
                  {h.comentarioVisible ? <span className="text-tinta/60"> (lo ve el cliente)</span> : null}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="etiqueta text-tinta/60">{titulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Fotos({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-2">
      <h2 className="etiqueta text-tinta/60">{titulo}</h2>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{children}</ul>
    </section>
  );
}

/** CA-3.2: el responsable resuelve con foto y comentario (interno). */
function Resolver({ obraId, alResolver }: { obraId: string; alResolver: (comentario: string, fotoIds: string[]) => Promise<Partial<Record<"comentario" | "fotos", string>>> }) {
  const [comentario, setComentario] = useState("");
  const [fotos, setFotos] = useState<{ ids: string[]; subiendo: boolean }>({ ids: [], subiendo: false });
  const [errores, setErrores] = useState<Partial<Record<"comentario" | "fotos", string>>>({});
  const [enviando, setEnviando] = useState(false);
  return (
    <section aria-label="Marcar resuelta" className="flex flex-col gap-3 border p-4">
      <h2 className="etiqueta">Marcar resuelta</h2>
      <p className="text-sm text-tinta/70">Sacá una foto de cómo quedó y contá qué se hizo. La Arquitecta la revisa y la cierra.</p>
      <SubirFotos destino={{ entidad: "incidencia-foto", entidadId: obraId }} error={errores.fotos} alCambiar={(ids, subiendo) => setFotos({ ids, subiendo })} />
      <AreaTexto etiqueta="Qué se hizo" name="comentario" value={comentario} maxLength={2000} onChange={(e) => setComentario(e.target.value)} error={errores.comentario} />
      <Boton
        cargando={enviando}
        disabled={fotos.subiendo}
        onClick={async () => {
          setEnviando(true);
          setErrores(await alResolver(comentario, fotos.ids));
          setEnviando(false);
        }}
      >
        Marcar resuelta
      </Boton>
    </section>
  );
}

/** CA-3.1 y H8: asignar o reasignar entre los candidatos de la obra. */
function Asignar({
  incidencia: i,
  principal,
  alAsignar,
}: {
  incidencia: IncidenciaArquitecta;
  principal: boolean;
  alAsignar: (responsableId: string, comentario: string) => Promise<string | null>;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(principal);
  const [candidatos, setCandidatos] = useState<ResponsableIncidencia[] | null>(null);
  const [responsable, setResponsable] = useState("");
  const [comentario, setComentario] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const titulo = i.responsable ? "Reasignar" : "Asignar";

  useEffect(() => {
    if (!abierto || candidatos !== null) return;
    void pedir<ResponsableIncidencia[]>(api.GET("/obras/{obraId}/incidencias/responsables", { params: { path: { obraId: i.obra.id } } }))
      .then(setCandidatos)
      .catch((e) => {
        setCandidatos([]);
        setError(mensajeIncidencia(e));
      });
  }, [abierto, candidatos, api, i.obra.id]);

  if (!abierto)
    return (
      <Boton variante="secundario" className="self-start" onClick={() => setAbierto(true)}>
        {titulo}
      </Boton>
    );
  const opciones = (candidatos ?? []).filter((c) => c.usuarioId !== i.responsable?.id);
  return (
    <section aria-label={titulo} className="flex flex-col gap-3 border p-4">
      <h2 className="etiqueta">{titulo}</h2>
      {candidatos === null ? (
        <p role="status">Cargando…</p>
      ) : (
        <Selector
          etiqueta="Quién se encarga"
          name="responsable"
          value={responsable}
          onChange={(e) => setResponsable(e.target.value)}
          opciones={[{ valor: "", texto: "Elegí" }, ...opciones.map((c) => ({ valor: c.usuarioId, texto: `${c.nombre} (${perfilEnLlano(c.perfil)})` }))]}
        />
      )}
      <AreaTexto etiqueta="Comentario (opcional)" value={comentario} maxLength={2000} onChange={(e) => setComentario(e.target.value)} />
      {error ? <p className="text-xs">{error}</p> : null}
      <div className="flex gap-2">
        <Boton
          cargando={enviando}
          onClick={async () => {
            setEnviando(true);
            const e = await alAsignar(responsable, comentario);
            setEnviando(false);
            setError(e || null);
            if (e === null) {
              setAbierto(false);
              setComentario("");
              setResponsable("");
            }
          }}
        >
          {titulo}
        </Boton>
        {!principal ? (
          <Boton variante="texto" onClick={() => setAbierto(false)}>
            Cancelar
          </Boton>
        ) : null}
      </div>
    </section>
  );
}

/** CA-3.3 y H11: cerrar o reabrir, con "Que lo vea el cliente". */
function ConComentario(p: { titulo: string; etiqueta: string; principal: boolean; alConfirmar: (comentario: string, visible: boolean) => Promise<string | null> }) {
  const [abierto, setAbierto] = useState(p.principal);
  const [comentario, setComentario] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  if (!abierto)
    return (
      <Boton variante="secundario" className="self-start" onClick={() => setAbierto(true)}>
        {p.titulo}
      </Boton>
    );
  return (
    <section aria-label={p.titulo} className="flex flex-col gap-3 border p-4">
      <h2 className="etiqueta">{p.titulo}</h2>
      <AreaTexto etiqueta={p.etiqueta} value={comentario} maxLength={2000} onChange={(e) => setComentario(e.target.value)} />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
        Que lo vea el cliente
      </label>
      {error ? <p className="text-xs">{error}</p> : null}
      <div className="flex gap-2">
        <Boton
          cargando={enviando}
          onClick={async () => {
            setEnviando(true);
            const e = await p.alConfirmar(comentario, visible);
            setEnviando(false);
            setError(e || null);
          }}
        >
          {p.titulo}
        </Boton>
        {!p.principal ? (
          <Boton variante="texto" onClick={() => setAbierto(false)}>
            Cancelar
          </Boton>
        ) : null}
      </div>
    </section>
  );
}

/** CA-1.5, CA-6.2 y H16: criticidad, visibilidad para el cliente y contactos externos. */
function Ajustes({
  incidencia: i,
  alGuardar,
}: {
  incidencia: IncidenciaArquitecta;
  alGuardar: (cambios: { criticidad?: CriticidadIncidencia; visibleCliente?: boolean; contactoExternoIds?: string[] }, exito: string) => Promise<void>;
}) {
  const { api } = useSesion();
  const [contactos, setContactos] = useState<ContactoExterno[] | null>(null);
  const [elegidos, setElegidos] = useState<string[]>(i.contactosExternos.map((c) => c.id));

  async function cargarContactos() {
    try {
      const { obra } = await pedir<CarpetaObra>(api.GET("/obras/{id}", { params: { path: { id: i.obra.id } } }));
      const [a, b] = await Promise.all([
        pedir<{ items: ContactoExterno[] }>(api.GET("/contactos-externos", { params: { query: { clienteId: obra.clienteId } } })),
        pedir<{ items: ContactoExterno[] }>(api.GET("/contactos-externos", { params: { query: { obraId: obra.id } } })),
      ]);
      setContactos([...a.items, ...b.items.filter((c) => !a.items.some((d) => d.id === c.id))]);
    } catch {
      setContactos([]);
    }
  }

  return (
    <section aria-label="Ajustes" className="flex flex-col gap-3 border p-4">
      <h2 className="etiqueta">Ajustes</h2>
      <Selector
        etiqueta="Criticidad"
        name="criticidad"
        value={i.criticidad}
        onChange={(e) => void alGuardar({ criticidad: e.target.value as CriticidadIncidencia }, "Criticidad actualizada.")}
        opciones={CRITICIDADES.map((c) => ({ valor: c, texto: NOMBRE_CRITICIDAD[c] }))}
      />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="visibleCliente"
          checked={i.visibleCliente}
          onChange={(e) =>
            void alGuardar({ visibleCliente: e.target.checked }, e.target.checked ? "Ahora el cliente la ve (sin responsable ni tarea)." : "El cliente ya no la ve.")
          }
        />
        Visible para el cliente
      </label>
      <div className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">Contactos externos</p>
        {i.contactosExternos.length ? (
          <ul className="text-sm">
            {i.contactosExternos.map((c) => (
              <li key={c.id}>
                {c.nombre}
                {c.rol ? ` (${c.rol})` : ""} {c.telefono ?? ""} {c.email ?? ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-tinta/60">Ninguno.</p>
        )}
        {contactos === null ? (
          <Boton variante="texto" className="self-start" onClick={() => void cargarContactos()}>
            Cambiar contactos
          </Boton>
        ) : (
          <div className="flex flex-col gap-1">
            {contactos.length ? (
              contactos.map((c) => (
                <label key={c.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={elegidos.includes(c.id)}
                    onChange={(e) => setElegidos((cs) => (e.target.checked ? [...cs, c.id] : cs.filter((x) => x !== c.id)))}
                  />
                  {c.nombre}
                  {c.rol ? <span className="text-tinta/60">({c.rol})</span> : null}
                </label>
              ))
            ) : (
              <p className="text-sm text-tinta/60">El cliente y la obra no tienen contactos externos.</p>
            )}
            <Boton
              variante="secundario"
              className="self-start"
              onClick={async () => {
                await alGuardar({ contactoExternoIds: elegidos }, "Contactos actualizados.");
                setContactos(null);
              }}
            >
              Guardar contactos
            </Boton>
          </div>
        )}
      </div>
    </section>
  );
}

/** CA-5.1 y H15: un adicional por incidencia (idempotente), que se completa en el editor de la 003. */
function Adicional({ incidencia: i, alError }: { incidencia: IncidenciaArquitecta; alError: (t: string) => void }) {
  const { api } = useSesion();
  const router = useRouter();
  const [presupuestoId] = useState(nuevoId);
  const [enviando, setEnviando] = useState(false);
  if (i.presupuestoAdicional)
    return (
      <p className="text-sm">
        Adicional generado:{" "}
        <Link href={`/presupuestos/${i.presupuestoAdicional.id}`} className="underline underline-offset-4">
          presupuesto {i.presupuestoAdicional.numero}
        </Link>
      </p>
    );
  return (
    <section aria-label="Adicional" className="flex flex-col gap-2 border p-4">
      <h2 className="etiqueta">Presupuesto adicional</h2>
      <p className="text-sm text-tinta/70">Se crea en borrador con «{objetoAdicional(i.descripcion)}» y lo completás en el editor.</p>
      <Boton
        variante="secundario"
        className="self-start"
        cargando={enviando}
        onClick={async () => {
          setEnviando(true);
          try {
            const r = await pedir<AdicionalIncidencia>(api.POST("/incidencias/{id}/adicional", { params: { path: { id: i.id } }, body: { presupuestoId } }));
            router.push(`/presupuestos/${r.presupuesto.id}`);
          } catch (e) {
            alError(mensajeIncidencia(e));
            setEnviando(false);
          }
        }}
      >
        Generar adicional
      </Boton>
    </section>
  );
}

/** CA-2.1 y H13: suspender la obra en un paso, con el motivo prellenado y "el cliente ve el motivo" apagado. */
function Suspender({ incidencia: i, abierto: abiertoInicial, alSuspender }: { incidencia: IncidenciaArquitecta; abierto: boolean; alSuspender: () => Promise<void> }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(abiertoInicial);
  const [motivo, setMotivo] = useState(() => motivoSuspension(i.descripcion));
  const [visibleCliente, setVisibleCliente] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (!abierto)
    return (
      <Boton variante="secundario" className="self-start" onClick={() => setAbierto(true)}>
        Suspender la obra
      </Boton>
    );
  return (
    <section role="dialog" aria-label="Suspender la obra" className="flex flex-col gap-3 border-2 border-tinta p-4" data-testid="suspender-obra">
      <h2 className="etiqueta">Suspender la obra</h2>
      <p className="text-sm">Incidencia crítica en {i.obra.nombre}. Confirmá para suspender la obra ahora.</p>
      <AreaTexto etiqueta="Motivo" name="motivo" value={motivo} maxLength={1000} onChange={(e) => setMotivo(e.target.value)} />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={visibleCliente} onChange={(e) => setVisibleCliente(e.target.checked)} />
        El cliente ve el motivo
      </label>
      {error ? <p role="alert" className="text-xs">{error}</p> : null}
      <div className="flex gap-2">
        <Boton
          cargando={enviando}
          onClick={async () => {
            if (!motivo.trim()) return setError("Indicá el motivo.");
            setEnviando(true);
            setError(null);
            try {
              const { obra } = await pedir<CarpetaObra>(api.GET("/obras/{id}", { params: { path: { id: i.obra.id } } }));
              await pedir(api.POST("/obras/{id}/suspender", { params: { path: { id: obra.id } }, body: { version: obra.version, motivo: motivo.trim(), visibleCliente } }));
              setAbierto(false);
              await alSuspender();
            } catch (e) {
              setError(mensajeIncidencia(e));
            } finally {
              setEnviando(false);
            }
          }}
        >
          Confirmar la suspensión
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
