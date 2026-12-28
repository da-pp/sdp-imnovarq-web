"use client";

// Spec 015 RF-1 (plan §6.8): abrir una incidencia, primero para el celular.
// Tipo limitado por perfil y por el estado de la tarea (un bloqueo, solo En
// curso), criticidad, descripción, fotos por tus, tarea (la del contratista
// siempre; `?tarea=` la preselecciona) y contactos externos (solo la Arquitecta).
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Selector } from "@/components/ui/campo";
import { pedir } from "@/lib/api/errores";
import type { CarpetaObra, ContactoExterno, CriticidadIncidencia, EstadoTarea, IncidenciaSegunRol, TareaDeObra, TareaMia, TipoIncidencia } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import {
  armarIncidencia,
  CRITICIDADES,
  type ErroresIncidencia,
  mensajeIncidencia,
  NOMBRE_CRITICIDAD,
  NOMBRE_TIPO_INCIDENCIA,
  tareaReportable,
  tareaVinculable,
  tiposParaTarea,
} from "@/lib/incidencias";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { SubirFotos } from "./fotos";

type Opciones = { obra: CarpetaObra["obra"]; tareas: { id: string; titulo: string; estado: EstadoTarea }[]; contactos: ContactoExterno[] };

export function NuevaIncidencia() {
  const { api, usuario } = useSesion();
  const { id: obraId } = useParams<{ id: string }>();
  const tareaPedida = useSearchParams().get("tarea") ?? "";
  const router = useRouter();
  const perfil = usuario!.perfil;
  const esArquitecta = perfil === "ARQUITECTA";

  const cargar = useCallback(async (): Promise<Opciones> => {
    const { obra } = await pedir<CarpetaObra>(api.GET("/obras/{id}", { params: { path: { id: obraId } } }));
    if (esArquitecta) {
      const [tareas, delCliente, deLaObra] = await Promise.all([
        pedir<TareaDeObra[]>(api.GET("/obras/{id}/tareas", { params: { path: { id: obraId } } })),
        pedir<{ items: ContactoExterno[] }>(api.GET("/contactos-externos", { params: { query: { clienteId: obra.clienteId } } })).catch(() => ({ items: [] })),
        pedir<{ items: ContactoExterno[] }>(api.GET("/contactos-externos", { params: { query: { obraId } } })).catch(() => ({ items: [] })),
      ]);
      const contactos = [...delCliente.items, ...deLaObra.items.filter((c) => !delCliente.items.some((d) => d.id === c.id))];
      return { obra, tareas: tareas.filter((t) => tareaVinculable(t.estado)), contactos };
    }
    // H4: el contratista, sobre una de sus tareas de esta obra.
    const mias = await pedir<TareaMia[]>(api.GET("/mis-tareas", {}));
    return { obra, tareas: mias.filter((t) => t.obra.id === obraId && tareaReportable(t.estado)), contactos: [] };
  }, [api, obraId, esArquitecta]);
  const { datos, error } = useCarga(cargar);

  const [id] = useState(nuevoId);
  const [tipo, setTipo] = useState<TipoIncidencia | "">("");
  const [criticidad, setCriticidad] = useState<CriticidadIncidencia>("MEDIA");
  const [descripcion, setDescripcion] = useState("");
  const [tareaElegida, setTarea] = useState<string | null>(null);
  const [contactos, setContactos] = useState<string[]>([]);
  const [fotos, setFotos] = useState<{ ids: string[]; subiendo: boolean }>({ ids: [], subiendo: false });
  const [errores, setErrores] = useState<ErroresIncidencia>({});
  const [falla, setFalla] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status">Cargando…</p>;

  const tareaId = tareaElegida ?? (datos.tareas.some((t) => t.id === tareaPedida) ? tareaPedida : !esArquitecta && datos.tareas.length === 1 ? datos.tareas[0].id : "");
  const tarea = datos.tareas.find((t) => t.id === tareaId) ?? null;
  const tipos = tiposParaTarea(perfil, tarea?.estado ?? null);
  const tipoValido = tipo && tipos.includes(tipo) ? tipo : "";

  async function abrir() {
    const r = armarIncidencia(perfil, { id, tipo: tipoValido, criticidad, descripcion, fotoIds: fotos.ids, tareaId, contactoExternoIds: contactos });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setFalla(null);
    setEnviando(true);
    try {
      const i = await pedir<IncidenciaSegunRol>(api.POST("/obras/{obraId}/incidencias", { params: { path: { obraId } }, body: r.cuerpo }));
      router.push(`/obras/${obraId}/incidencias/${i.id}?creada=1`);
    } catch (e) {
      setFalla(mensajeIncidencia(e));
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 pb-24">
      <header className="flex flex-col gap-2">
        <Link href={`/obras/${obraId}/incidencias`} className="etiqueta text-tinta/60 hover:underline">
          ← Incidencias de la obra
        </Link>
        <p className="etiqueta text-salvia">{datos.obra.nombre}</p>
        <h1 className="font-serif text-4xl">{esArquitecta ? "Nueva incidencia" : "Reportar un problema"}</h1>
      </header>

      {!esArquitecta && !datos.tareas.length ? (
        <Aviso>No tenés tareas en esta obra sobre las que reportar un problema.</Aviso>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void abrir();
          }}
        >
          <div className="flex flex-col gap-1">
            <Selector
              etiqueta={esArquitecta ? "Tarea (opcional)" : "Tu tarea"}
              name="tarea"
              value={tareaId}
              onChange={(e) => setTarea(e.target.value)}
              opciones={[
                ...(esArquitecta || !tareaId ? [{ valor: "", texto: esArquitecta ? "Sin tarea" : "Elegí la tarea" }] : []),
                ...datos.tareas.map((t) => ({ valor: t.id, texto: t.titulo })),
              ]}
            />
            {errores.tarea ? <p className="text-xs">{errores.tarea}</p> : null}
          </div>

          <div className="flex flex-col gap-1">
            <Selector
              etiqueta="Tipo de problema"
              name="tipo"
              value={tipoValido}
              onChange={(e) => setTipo(e.target.value as TipoIncidencia | "")}
              opciones={[{ valor: "", texto: "Elegí el tipo" }, ...tipos.map((t) => ({ valor: t, texto: NOMBRE_TIPO_INCIDENCIA[t] }))]}
            />
            {tipoValido === "BLOQUEO_TAREA" ? (
              <p className="text-xs text-tinta/70">La tarea queda frenada hasta que se resuelva, y el cronograma se corre.</p>
            ) : tarea && !tipos.includes("BLOQUEO_TAREA") ? (
              <p className="text-xs text-tinta/60">Un bloqueo solo se reporta con la tarea en curso.</p>
            ) : null}
            {errores.tipo ? <p className="text-xs">{errores.tipo}</p> : null}
          </div>

          <Selector
            etiqueta="Criticidad"
            name="criticidad"
            value={criticidad}
            onChange={(e) => setCriticidad(e.target.value as CriticidadIncidencia)}
            opciones={CRITICIDADES.map((c) => ({ valor: c, texto: NOMBRE_CRITICIDAD[c] }))}
          />

          <AreaTexto
            etiqueta="Qué pasa"
            name="descripcion"
            value={descripcion}
            maxLength={2000}
            onChange={(e) => setDescripcion(e.target.value)}
            error={errores.descripcion}
            placeholder="Contalo en pocas palabras: qué, dónde y desde cuándo"
          />

          <SubirFotos
            destino={{ entidad: "incidencia-foto", entidadId: obraId }}
            etiqueta="Sacar o elegir fotos"
            error={errores.fotos}
            alCambiar={(ids, subiendo) => setFotos({ ids, subiendo })}
          />

          {esArquitecta && datos.contactos.length ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="etiqueta text-tinta/60">Contactos externos</legend>
              {datos.contactos.map((c) => (
                <label key={c.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={contactos.includes(c.id)}
                    onChange={(e) => setContactos((cs) => (e.target.checked ? [...cs, c.id] : cs.filter((x) => x !== c.id)))}
                  />
                  {c.nombre}
                  {c.rol ? <span className="text-tinta/60">({c.rol})</span> : null}
                </label>
              ))}
            </fieldset>
          ) : null}

          {falla ? <Aviso>{falla}</Aviso> : null}
          <Boton type="submit" cargando={enviando} disabled={fotos.subiendo}>
            {fotos.subiendo ? "Subiendo fotos…" : esArquitecta ? "Abrir la incidencia" : "Reportar el problema"}
          </Boton>
        </form>
      )}
    </div>
  );
}
