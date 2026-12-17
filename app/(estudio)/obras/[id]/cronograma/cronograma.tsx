"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type {
  CambioCronograma,
  CarpetaObra,
  Cronograma,
  Feriado,
  HitoDeCobro,
  Pagina,
  Usuario,
} from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { desvioTexto, textoConflicto } from "@/lib/cronograma";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { Gantt } from "./gantt";
import { LineasBase } from "./lineas-base";
import { Panel } from "./panel";

type Datos = {
  gantt: Cronograma | null;
  obra: CarpetaObra["obra"];
  feriados: Feriado[];
  contratistas: Usuario[];
  hitosCobro: HitoDeCobro[];
};

type Conflicto = { fecha: string; turno: "M" | "T" | "S"; obra?: string; tarea?: string; tareaAjena?: string };

/** Espera antes de simular, para juntar varios toques de teclado (T032). */
const ESPERA_SIMULAR = 400;

/** RF-1 a RF-9: el cronograma de la obra para la Arquitecta. */
export function PaginaCronograma() {
  const { api } = useSesion();
  const { id } = useParams<{ id: string }>();
  const path = { params: { path: { id } } };

  const cargar = useCallback(async (): Promise<Datos> => {
    const { obra } = await pedir<CarpetaObra>(api.GET("/obras/{id}", path));
    let gantt: Cronograma | null = null;
    try {
      gantt = await pedir<Cronograma>(api.GET("/obras/{id}/cronograma", path));
    } catch (e) {
      if (!(e instanceof ErrorApi && e.status === 404)) throw e;
    }
    const anio = new Date().getFullYear();
    const feriados = [
      ...(await pedir<Feriado[]>(api.GET("/feriados", { params: { query: { anio } } }))),
      ...(await pedir<Feriado[]>(api.GET("/feriados", { params: { query: { anio: anio + 1 } } }))),
    ];
    const contratistas = (
      await pedir<Pagina<Usuario>>(
        api.GET("/usuarios", { params: { query: { perfil: "CONTRATISTA", estado: "ACTIVA", limit: 100 } } }),
      )
    ).items;
    const hitosCobro = gantt ? await pedir<HitoDeCobro[]>(api.GET("/obras/{id}/cronograma/hitos-cobro", path)) : [];
    return { gantt, obra, feriados, contratistas, hitosCobro };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, id]);
  const { datos, setDatos, error, cargando, recargar } = useCarga(cargar);

  const [pendientes, setPendientes] = useState<CambioCronograma[]>([]);
  const [vista, setVista] = useState<Cronograma | null>(null);
  const [problema, setProblema] = useState<{ mensaje: string; conflictos: Conflicto[] } | null>(null);
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  const simular = useCallback(
    async (cambios: CambioCronograma[], version: number): Promise<void> => {
      // Si otro cambio (o un recálculo) subió la versión, se trae la nueva y
      // se vuelve a simular la propuesta una vez.
      for (let intento = 0; ; intento++) {
        try {
          const r = await pedir<Cronograma>(
            api.POST("/obras/{id}/cronograma/cambios", { ...path, body: { version, cambios, simular: true } }),
          );
          setVista(r);
          setProblema(null);
          return;
        } catch (e) {
          if (intento === 0 && e instanceof ErrorApi && e.codigo === "CRONOGRAMA_MODIFICADO") {
            const fresco = await pedir<Cronograma>(api.GET("/obras/{id}/cronograma", path)).catch(() => null);
            if (fresco) {
              setDatos((d) => (d ? { ...d, gantt: fresco } : d));
              version = fresco.version;
              continue;
            }
          }
          setProblema({
            mensaje: mensajeDeError(e),
            conflictos: e instanceof ErrorApi ? ((e.problema.conflictos as Conflicto[] | undefined) ?? []) : [],
          });
          return;
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, id, setDatos],
  );

  useEffect(() => () => {
    if (espera.current) clearTimeout(espera.current);
  }, []);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const { gantt, obra } = datos;

  const encabezado = (
    <header>
      <p className="etiqueta text-salvia">
        <Link href={`/obras/${id}`} className="hover:underline">
          {obra.nombre}
        </Link>
      </p>
      <h1 className="font-serif text-4xl">Cronograma</h1>
    </header>
  );

  if (!gantt)
    return (
      <div className="flex flex-col gap-4">
        {encabezado}
        <p>Esta obra todavía no tiene cronograma.</p>
        <Boton
          className="self-start"
          cargando={guardando}
          onClick={async () => {
            setGuardando(true);
            try {
              await pedir(api.POST("/obras/{id}/cronograma/generar", path));
              await recargar();
            } catch (e) {
              setAviso(mensajeDeError(e));
            } finally {
              setGuardando(false);
            }
          }}
        >
          Generar desde el presupuesto
        </Boton>
        {aviso ? <Aviso>{aviso}</Aviso> : null}
      </div>
    );

  // Suspendida, el plan queda congelado hasta reanudar (N-026).
  const editable = ["PENDIENTE_DE_INICIO", "EN_CURSO"].includes(obra.estado);
  const mostrado = vista ?? gantt;

  /** Suma cambios a la propuesta y la simula (con espera, por el teclado). */
  function proponer(cambios: CambioCronograma[]) {
    const todos = [...pendientes, ...cambios];
    setPendientes(todos);
    setAviso(null);
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => void simular(todos, gantt!.version), ESPERA_SIMULAR);
  }

  function descartar() {
    if (espera.current) clearTimeout(espera.current);
    setPendientes([]);
    setVista(null);
    setProblema(null);
  }

  async function confirmar() {
    setGuardando(true);
    try {
      await pedir(api.POST("/obras/{id}/cronograma/cambios", { ...path, body: { version: gantt!.version, cambios: pendientes } }));
      descartar();
      await recargar();
      setAviso("Cambios guardados.");
    } catch (e) {
      setProblema({
        mensaje: mensajeDeError(e),
        conflictos: e instanceof ErrorApi ? ((e.problema.conflictos as Conflicto[] | undefined) ?? []) : [],
      });
    } finally {
      setGuardando(false);
    }
  }

  const tarea = mostrado.tareas.find((t) => t.id === seleccionada) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {encabezado}
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <div>
          <dt className="etiqueta text-tinta/60">Inicio previsto</dt>
          <dd>{diaParaMostrar(mostrado.inicioPrevisto)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Fin estimado</dt>
          <dd>{diaParaMostrar(mostrado.fin)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Línea base</dt>
          <dd>
            {mostrado.lineaBase
              ? `N.º ${mostrado.lineaBase.numero} · ${desvioTexto(mostrado.lineaBase.desvioDias) ?? "sin fin"}`
              : "Todavía no (se congela al iniciar)"}
          </dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Estado</dt>
          <dd>{mostrado.armado ? "Armado" : "Falta cargar duraciones"}</dd>
        </div>
      </dl>

      {obra.estado === "SUSPENDIDA" ? (
        <Aviso tipo="exito">
          La obra está suspendida: el cronograma queda congelado. Al reanudarla, las tareas pendientes se corren lo que
          duró la suspensión.
        </Aviso>
      ) : null}
      {pendientes.length ? (
        <div role="region" aria-label="Cambios sin guardar" className="flex flex-wrap items-center gap-3 border border-tinta p-3">
          <p className="grow text-sm">
            {problema
              ? "El cambio no se puede aplicar."
              : vista
                ? `Vista previa con ${pendientes.length} ${pendientes.length === 1 ? "cambio" : "cambios"}: fin ${diaParaMostrar(vista.fin)}.`
                : "Calculando…"}
          </p>
          <Boton onClick={confirmar} cargando={guardando} disabled={Boolean(problema) || !vista}>
            Confirmar
          </Boton>
          <Boton variante="secundario" onClick={descartar}>
            Descartar
          </Boton>
        </div>
      ) : null}
      {problema ? (
        <Aviso>
          {problema.mensaje}
          {problema.conflictos.length ? (
            <ul className="mt-2 list-disc pl-5">
              {problema.conflictos.map((c, i) => (
                <li key={i}>{textoConflicto(c)}</li>
              ))}
            </ul>
          ) : null}
        </Aviso>
      ) : null}
      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}
      {mostrado.conflictos.length && !problema ? (
        <Aviso>
          Hay contratistas en dos obras a la vez (por un cambio de feriados u horarios):
          <ul className="mt-2 list-disc pl-5">
            {mostrado.conflictos.map((c, i) => (
              <li key={i}>{textoConflicto(c)}</li>
            ))}
          </ul>
        </Aviso>
      ) : null}

      <div className="flex flex-col gap-4 xl:flex-row">
        <div className="min-w-0 grow">
          <Gantt
            gantt={mostrado}
            feriados={new Set(datos.feriados.map((f) => f.fecha))}
            seleccionada={seleccionada}
            alSeleccionar={setSeleccionada}
            alCambiar={proponer}
            editable={editable}
          />
        </div>
        <Panel
          key={tarea?.id ?? "etapas"}
          obraId={id}
          alRecargar={recargar}
          gantt={mostrado}
          tarea={tarea}
          obraEstado={obra.estado}
          contratistas={datos.contratistas}
          hitosCobro={datos.hitosCobro}
          editable={editable}
          alCambiar={proponer}
          alCerrar={() => setSeleccionada(null)}
        />
      </div>

      <LineasBase obraId={id} obraEstado={obra.estado} gantt={mostrado} alCambiar={recargar} />
    </div>
  );
}
