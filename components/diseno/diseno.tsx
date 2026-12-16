"use client";
// Spec 008 (T022, T023): el diseño de una obra, por ambiente. La misma vista
// para la Arquitecta y el Diseñador (pestaña Diseño de la carpeta) y para el
// cliente (Mi obra › Diseño, pensada para el celular); cambian las acciones.
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Sello } from "@/components/ui/sello";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type {
  AmbienteDeResumen,
  DetalleVersionDiseno,
  MarcadorDiseno,
  ResumenDiseno,
  VersionDiseno,
} from "@/lib/api/tipos";
import {
  type RolDiseno,
  TEXTO_ESTADO_AMBIENTE,
  TEXTO_ESTADO_OBSERVACION,
  TEXTO_ESTADO_VERSION,
  textoVersionParaCliente,
} from "@/lib/diseno";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { AccionesAmbiente, AccionesVersion, Borrador, type Mensaje } from "./acciones";
import { subirArchivoDiseno } from "./archivos";
import { Comparar } from "./comparar";
import { Hilo } from "./hilo";
import { type PuntoNuevo, Visor } from "./visor";

export function rolDePerfil(perfil: string | undefined): RolDiseno | null {
  if (perfil === "ARQUITECTA") return "ARQ";
  if (perfil === "DISENADOR") return "DIS";
  if (perfil === "CLIENTE" || perfil === "CONTACTO") return "CLI";
  return null;
}

export function Diseno({ obraId, clienteId }: { obraId: string; clienteId?: string }) {
  const { api, usuario } = useSesion();
  const rol = rolDePerfil(usuario?.perfil);
  const cargar = useCallback(
    () => pedir<ResumenDiseno>(api.GET("/obras/{id}/diseno", { params: { path: { id: obraId } } })),
    [api, obraId],
  );
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [elegido, setElegido] = useState<string | null>(null);
  // Vive arriba: el panel se vuelve a montar cuando cambia el ambiente o su versión.
  const [mensaje, setMensaje] = useState<Mensaje>(null);

  if (cargando && !datos) return <p role="status">Cargando el diseño…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos || !rol) return null;
  if (!datos.ambientes.length)
    return (
      <EstadoVacio
        titulo="Todavía no hay diseño para mirar"
        pista={
          rol === "CLI"
            ? "Cuando el estudio publique la primera propuesta, la vas a ver acá."
            : "Agregá ambientes al checklist de la obra para empezar."
        }
      />
    );
  const ambiente = datos.ambientes.find((a) => a.nombre === elegido) ?? datos.ambientes[0];

  return (
    <div className="flex flex-col gap-6">
      {datos.cerrado ? (
        <Aviso tipo="exito">
          {rol === "CLI" ? "Aprobaste el diseño de toda la obra." : "El cliente aprobó el diseño de toda la obra."}
        </Aviso>
      ) : null}
      <nav aria-label="Ambientes" className="flex gap-2 overflow-x-auto pb-1">
        {datos.ambientes.map((a) => (
          <button
            key={a.nombre}
            type="button"
            aria-current={a.nombre === ambiente.nombre ? "true" : undefined}
            onClick={() => {
              setElegido(a.nombre);
              setMensaje(null);
            }}
            className={`flex min-h-11 shrink-0 flex-col items-start border px-3 py-2 text-left ${
              a.nombre === ambiente.nombre ? "border-tinta bg-tinta text-papel" : "border-tinta/30"
            }`}
          >
            <span className="font-medium">{a.nombre}</span>
            <span className="etiqueta opacity-70">
              {TEXTO_ESTADO_AMBIENTE[a.estado]}
              {a.observacionesAbiertas ? ` · ${a.observacionesAbiertas} abiertas` : ""}
            </span>
          </button>
        ))}
      </nav>
      <PanelAmbiente
        key={`${ambiente.nombre}:${ambiente.version}:${ambiente.ultima?.id ?? ""}:${ambiente.ultima?.version ?? ""}`}
        obraId={obraId}
        clienteId={clienteId}
        ambiente={ambiente}
        cerrado={datos.cerrado}
        puedeEscribir={datos.puedeEscribir}
        rol={rol}
        mensaje={mensaje}
        avisar={setMensaje}
        alCambiar={recargar}
      />
    </div>
  );
}

function PanelAmbiente({
  obraId,
  clienteId,
  ambiente,
  cerrado,
  puedeEscribir,
  rol,
  mensaje,
  avisar: setMensaje,
  alCambiar,
}: {
  obraId: string;
  clienteId?: string;
  ambiente: AmbienteDeResumen;
  cerrado: boolean;
  /** false para el contacto Solo lectura o con la obra terminada. */
  puedeEscribir: boolean;
  rol: RolDiseno;
  mensaje: Mensaje;
  avisar: (m: Mensaje) => void;
  alCambiar: () => void;
}) {
  const { api } = useSesion();
  const cargar = useCallback(
    () =>
      ambiente.id
        ? pedir<VersionDiseno[]>(
            api.GET("/obras/{id}/diseno/versiones", {
              params: { path: { id: obraId }, query: { ambienteId: ambiente.id } },
            }),
          )
        : Promise.resolve([] as VersionDiseno[]),
    [api, obraId, ambiente.id],
  );
  const { datos: versiones } = useCarga(cargar);
  const [versionId, setVersionId] = useState<string | null>(null);
  const actual = versiones?.find((v) => v.id === versionId) ?? versiones?.at(-1) ?? null;
  const enCurso = versiones?.some((v) => v.estado === "BORRADOR" || v.estado === "POR_LIBERAR");
  const indice = actual && versiones ? versiones.indexOf(actual) : -1;

  return (
    <section aria-label={`Diseño de ${ambiente.nombre}`} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-3xl">{ambiente.nombre}</h2>
        {versiones && versiones.length > 1 ? (
          <Selector
            etiqueta="Versión"
            value={actual?.id ?? ""}
            onChange={(e) => setVersionId(e.target.value)}
            opciones={versiones.map((v) => ({
              valor: v.id,
              texto: `${v.numero ? `v${v.numero}` : "Nueva"} · ${rol === "CLI" ? textoVersionParaCliente(v) : TEXTO_ESTADO_VERSION[v.estado]}`,
            }))}
          />
        ) : null}
      </header>
      {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
      {rol === "ARQ" && puedeEscribir ? (
        <AccionesAmbiente
          obraId={obraId}
          clienteId={clienteId}
          ambiente={ambiente}
          cerrado={cerrado}
          sinVersiones={!versiones?.length}
          alCambiar={alCambiar}
          avisar={setMensaje}
        />
      ) : null}
      {ambiente.estado === "EXCLUIDO" ? (
        <p className="text-tinta/70">Sin diseño{ambiente.motivoExclusion ? `: ${ambiente.motivoExclusion}` : ""}.</p>
      ) : null}
      {rol === "DIS" && puedeEscribir && ambiente.estado === "ABIERTO" && versiones && !enCurso ? (
        <NuevaVersion
          obraId={obraId}
          ambiente={ambiente.nombre}
          hayAnteriores={versiones.length > 0}
          alCrear={alCambiar}
        />
      ) : null}
      {actual ? (
        <DetalleVersion
          key={`${actual.id}:${actual.version}`}
          obraId={obraId}
          version={actual}
          anterior={indice > 0 && versiones ? versiones[indice - 1] : null}
          otras={(versiones ?? []).filter((v) => v.id !== actual.id && v.numero !== null && v.estado !== "BORRADOR")}
          ambiente={ambiente}
          puedeEscribir={puedeEscribir}
          rol={rol}
          alCambiar={alCambiar}
          avisar={setMensaje}
        />
      ) : ambiente.estado === "ABIERTO" && rol !== "DIS" ? (
        <p className="text-tinta/60">El Diseñador todavía no armó una propuesta para este ambiente.</p>
      ) : null}
    </section>
  );
}

function NuevaVersion({
  obraId,
  ambiente,
  hayAnteriores,
  alCrear,
}: {
  obraId: string;
  ambiente: string;
  hayAnteriores: boolean;
  alCrear: () => void;
}) {
  const { api } = useSesion();
  const [titulo, setTitulo] = useState("");
  const [notas, setNotas] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await pedir(
        api.POST("/obras/{id}/diseno/versiones", {
          params: { path: { id: obraId } },
          body: {
            id: crypto.randomUUID(),
            ambiente,
            titulo: titulo.trim() || `Propuesta ${ambiente}`,
            ...(notas.trim() ? { notas: notas.trim() } : {}),
          },
        }),
      );
      alCrear();
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  }
  return (
    <form onSubmit={crear} className="flex flex-wrap items-end gap-3 border p-4">
      <Campo
        etiqueta={hayAnteriores ? "Título de la nueva versión" : "Título de la primera propuesta"}
        value={titulo}
        maxLength={150}
        onChange={(e) => setTitulo(e.target.value)}
        className="min-w-64 flex-1"
      />
      <AreaTexto
        etiqueta="Notas para el cliente (opcional)"
        value={notas}
        maxLength={2000}
        onChange={(e) => setNotas(e.target.value)}
        className="w-full"
      />
      <Boton type="submit" cargando={enviando}>
        Nueva versión
      </Boton>
      {error ? <Aviso>{error}</Aviso> : null}
    </form>
  );
}

function DetalleVersion({
  obraId,
  version,
  anterior,
  otras,
  ambiente,
  puedeEscribir,
  rol,
  alCambiar,
  avisar,
}: {
  obraId: string;
  version: VersionDiseno;
  anterior: VersionDiseno | null;
  /** Versiones publicadas del ambiente para comparar (CA-5.1). */
  otras: VersionDiseno[];
  ambiente: AmbienteDeResumen;
  puedeEscribir: boolean;
  rol: RolDiseno;
  alCambiar: () => void;
  avisar: (m: Mensaje) => void;
}) {
  const { api, token } = useSesion();
  const vid = version.id;
  const cargarDetalle = useCallback(
    () => pedir<DetalleVersionDiseno>(api.GET("/diseno/versiones/{vid}", { params: { path: { vid } } })),
    [api, vid],
  );
  const cargarMarcadores = useCallback(
    () => pedir<MarcadorDiseno[]>(api.GET("/diseno/versiones/{vid}/marcadores", { params: { path: { vid } } })),
    [api, vid],
  );
  const detalle = useCarga(cargarDetalle);
  const marcadores = useCarga(cargarMarcadores);
  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState<PuntoNuevo | null>(null);
  const [comparar, setComparar] = useState(false);
  const [contra, setContra] = useState<string | null>(null);
  const [sello, setSello] = useState(false);
  const d = detalle.datos;
  const abierto = ambiente.estado === "ABIERTO" && puedeEscribir;
  const puedeMarcar =
    abierto &&
    ((rol === "CLI" && version.estado === "PUBLICADA") ||
      (rol === "ARQ" && (version.estado === "PUBLICADA" || version.estado === "POR_LIBERAR")));
  const recargarTodo = () => {
    marcadores.recargar();
    alCambiar();
  };

  if (detalle.error) return <Aviso>{detalle.error}</Aviso>;
  if (!d) return <p role="status">Cargando la versión…</p>;
  const ms = marcadores.datos ?? [];
  const marcador = ms.find((m) => m.id === seleccionado) ?? null;
  const comparable = otras.find((v) => v.id === contra) ?? anterior ?? otras.at(-1) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <p className="flex flex-wrap items-center gap-2">
        <span className="etiqueta border px-2 py-0.5">
          {d.numero ? `v${d.numero}` : "Borrador"} ·{" "}
          {rol === "CLI" ? textoVersionParaCliente(d) : TEXTO_ESTADO_VERSION[d.estado]}
          {rol !== "CLI" && d.listaParaAprobar && d.estado === "PUBLICADA" ? " · lista para aprobar" : ""}
        </span>
        <span className="font-medium">{d.titulo}</span>
      </p>
      {d.notas ? <p className="whitespace-pre-wrap text-tinta/80">{d.notas}</p> : null}
      {d.devolucion ? <Aviso>La Arquitecta la devolvió: {d.devolucion.comentario}</Aviso> : null}
      {sello || (d.estado === "APROBADA" && rol === "CLI") ? <Sello>Aprobado</Sello> : null}
      {d.aprobacion && rol !== "CLI" ? (
        <p className="text-sm text-tinta/70">
          Aprobada por {d.aprobacion.por} el {new Date(d.aprobacion.fecha).toLocaleDateString("es-AR")}.
        </p>
      ) : null}

      {rol === "DIS" && d.estado === "BORRADOR" ? (
        <Borrador
          obraId={obraId}
          detalle={d}
          primera={(d.numero === null || d.numero === 1) && !otras.some((v) => v.numero !== null)}
          ambienteId={ambiente.id}
          token={token}
          alCambiar={() => detalle.recargar()}
          alPublicar={alCambiar}
          avisar={avisar}
        />
      ) : null}

      {comparable?.numero && d.archivos.length ? (
        <div className="flex flex-wrap items-end gap-3">
          <Boton variante="texto" onClick={() => setComparar((c) => !c)}>
            {comparar ? "Volver a la versión" : "Comparar versiones"}
          </Boton>
          {comparar && otras.length > 1 ? (
            <Selector
              etiqueta="Comparar con"
              value={comparable.id}
              onChange={(e) => setContra(e.target.value)}
              opciones={otras.map((v) => ({ valor: v.id, texto: `v${v.numero} · ${v.titulo}` }))}
            />
          ) : null}
        </div>
      ) : null}
      {comparar && comparable ? (
        <CompararCon key={comparable.id} anteriorId={comparable.id} despues={d} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            {puedeMarcar ? (
              <p className="text-sm text-tinta/70">
                {rol === "ARQ"
                  ? "Tocá la imagen para dejar una nota interna."
                  : "Tocá la imagen donde quieras un cambio."}
              </p>
            ) : null}
            <Visor
              versionId={vid}
              archivos={d.archivos}
              marcadores={ms}
              seleccionado={seleccionado}
              alSeleccionar={(id) => {
                setNuevo(null);
                setSeleccionado(id);
              }}
              alMarcar={
                puedeMarcar
                  ? (p) => {
                      setSeleccionado(null);
                      setNuevo(p);
                    }
                  : undefined
              }
              nuevo={nuevo}
            />
          </div>
          <div className="flex flex-col gap-3">
            {nuevo ? (
              <NuevoMarcador
                versionId={vid}
                punto={nuevo}
                interno={rol === "ARQ"}
                token={token}
                alCancelar={() => setNuevo(null)}
                alCrear={(id) => {
                  setNuevo(null);
                  setSeleccionado(id);
                  recargarTodo();
                }}
              />
            ) : marcador ? (
              <Hilo
                marcador={marcador}
                rol={rol}
                puedeEscribir={abierto && (!marcador.interno || rol !== "CLI")}
                alCambiar={recargarTodo}
              />
            ) : null}
            {ms.length ? (
              <ul aria-label="Marcadores" className="flex flex-col gap-1">
                {ms.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setNuevo(null);
                        setSeleccionado(m.id);
                      }}
                      className={`flex min-h-11 w-full items-center justify-between gap-2 border-b px-1 text-left ${
                        m.id === seleccionado ? "font-medium" : ""
                      }`}
                    >
                      <span>
                        {m.rotulo} · {m.mensajes[0]?.texto}
                      </span>
                      <span className="etiqueta shrink-0 text-tinta/60">{TEXTO_ESTADO_OBSERVACION[m.estado]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      )}

      <AccionesVersion
        detalle={d}
        ambiente={ambiente}
        puedeEscribir={puedeEscribir}
        rol={rol}
        alCambiar={alCambiar}
        alAprobar={() => setSello(true)}
        avisar={avisar}
      />
    </div>
  );
}

function CompararCon({ anteriorId, despues }: { anteriorId: string; despues: DetalleVersionDiseno }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<DetalleVersionDiseno>(api.GET("/diseno/versiones/{vid}", { params: { path: { vid: anteriorId } } })),
    [api, anteriorId],
  );
  const { datos } = useCarga(cargar);
  return datos ? <Comparar antes={datos} despues={despues} /> : <p role="status">Cargando…</p>;
}

function NuevoMarcador({
  versionId,
  punto,
  interno,
  token,
  alCancelar,
  alCrear,
}: {
  versionId: string;
  punto: PuntoNuevo;
  interno: boolean;
  token: () => string | null;
  alCancelar: () => void;
  alCrear: (id: string) => void;
}) {
  const { api } = useSesion();
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setEnviando(true);
    setError(null);
    try {
      // La foto de referencia sube primero, con el id que la nombra (Const. VI);
      // la API le saca el EXIF.
      let adjuntoId: string | undefined;
      if (foto) {
        adjuntoId = crypto.randomUUID();
        await subirArchivoDiseno({
          entidad: "diseno-adjunto",
          versionId,
          archivo: foto,
          tipo: foto.type,
          archivoId: adjuntoId,
          token,
        });
      }
      const id = crypto.randomUUID();
      await pedir(
        api.POST("/diseno/versiones/{vid}/marcadores", {
          params: { path: { vid: versionId } },
          body: {
            id,
            archivoId: punto.archivoId,
            ...(punto.pagina ? { pagina: punto.pagina } : {}),
            x: punto.x,
            y: punto.y,
            texto: texto.trim(),
            ...(adjuntoId ? { adjuntoId } : {}),
          },
        }),
      );
      alCrear(id);
    } catch (err) {
      setError(mensajeDeError(err));
      setEnviando(false);
    }
  }

  return (
    <form
      onSubmit={guardar}
      aria-label={interno ? "Nota interna" : "Nuevo comentario"}
      className="flex flex-col gap-3 border p-4"
    >
      <AreaTexto
        etiqueta={interno ? "Nota interna (el cliente no la ve)" : "¿Qué te gustaría cambiar acá?"}
        value={texto}
        maxLength={2000}
        autoFocus
        onChange={(e) => setTexto(e.target.value)}
      />
      {!interno ? (
        <label className="flex flex-col gap-1">
          <span className="etiqueta">Foto de referencia (opcional)</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFoto(e.target.files?.[0] ?? null)}
            className="min-h-11"
          />
        </label>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex gap-2">
        <Boton type="submit" cargando={enviando} disabled={!texto.trim()}>
          Guardar
        </Boton>
        <Boton type="button" variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
