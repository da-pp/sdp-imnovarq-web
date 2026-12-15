"use client";

// Spec 007 (T032): lo de la tarea que agrega la 007 al panel del Gantt:
// estado real, monto al contratista, planos, envío, reasignación, unir y
// dividir. El backend decide; acá se arma el pedido y se muestra el error.
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type {
  CambioCronograma,
  CandidatosDeTarea,
  Cronograma,
  DetalleTarea,
  PlanoTarea,
  ResultadoEnvio,
  TareaGantt,
} from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { desvioTexto } from "@/lib/cronograma";
import { claseEstado, motivoNoEnviada, NOMBRE_ESTADO_TAREA, promedioTexto, reasignable } from "@/lib/tareas";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Props = {
  obraId: string;
  gantt: Cronograma;
  tarea: TareaGantt;
  editable: boolean;
  alCambiar: (cambios: CambioCronograma[]) => void;
  alRecargar: () => Promise<void> | void;
};

const MONTO = /^\d{1,12}([.,]\d{1,2})?$/;
const montoTexto = (m: string | null | undefined) =>
  m == null ? "—" : `$ ${Number(m).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Etiqueta del estado real de la tarea (CA-11.2). */
export function EstadoTarea({ estado }: { estado: TareaGantt["estado"] }) {
  if (!estado || !(estado in NOMBRE_ESTADO_TAREA)) return null;
  const e = estado as keyof typeof NOMBRE_ESTADO_TAREA;
  return <span className={`etiqueta inline-block px-2 py-0.5 ${claseEstado(e)}`}>{NOMBRE_ESTADO_TAREA[e]}</span>;
}

export function SeccionTarea007({ obraId, gantt, tarea: t, editable, alCambiar, alRecargar }: Props) {
  const planificada = t.estado === "PLANIFICADA" || t.estado === null;
  const [aviso, setAviso] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);

  return (
    <section aria-label="Ejecución" className="flex flex-col gap-3 border-t pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <EstadoTarea estado={t.estado} />
        {t.inicioReal ? <span>Inició el {diaParaMostrar(t.inicioReal)}</span> : null}
        {t.aprobadaEn ? <span>· Aprobada el {diaParaMostrar(t.aprobadaEn)}</span> : null}
        {t.aprobadaEn && desvioTexto(t.desvioRealDias) ? <span>· {desvioTexto(t.desvioRealDias)}</span> : null}
      </div>
      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <Monto tarea={t} editable={editable && (planificada || t.estado === "RECHAZADA")} alCambiar={alCambiar} />

      {planificada && t.contratista && editable ? (
        <EnviarUna obraId={obraId} tarea={t} alListo={alRecargar} alAviso={setAviso} />
      ) : null}
      {t.estado && reasignable(t.estado) ? <Reasignar tarea={t} alListo={alRecargar} alAviso={setAviso} /> : null}

      <Planos tareaId={t.id} editable={editable && t.estado !== "APROBADA" && t.estado !== "PAGADA"} />

      {planificada && editable ? (
        <>
          <Dividir tarea={t} alCambiar={alCambiar} />
          <Unir gantt={gantt} tarea={t} alCambiar={alCambiar} />
        </>
      ) : null}
    </section>
  );
}

/** CA-1.2: monto al contratista; vacío vuelve al costo de mano de obra. */
function Monto({
  tarea: t,
  editable,
  alCambiar,
}: {
  tarea: TareaGantt;
  editable: boolean;
  alCambiar: (c: CambioCronograma[]) => void;
}) {
  const [monto, setMonto] = useState(t.montoContratista?.replace(".", ",") ?? "");
  const valido = !monto.trim() || MONTO.test(monto.trim());
  const nuevo = monto.trim() ? monto.trim().replace(",", ".") : null;
  const cambio = valido && (nuevo === null ? t.montoEditado : Number(nuevo) !== Number(t.montoContratista));
  if (!editable)
    return (
      <p>
        <span className="etiqueta text-tinta/60">Monto al contratista</span> {montoTexto(t.montoContratista)}
        {t.montoEditado ? " (editado)" : ""}
      </p>
    );
  return (
    <div className="flex items-end gap-2">
      <Campo
        etiqueta="Monto al contratista"
        inputMode="decimal"
        value={monto}
        onChange={(e) => setMonto(e.target.value)}
        error={valido ? undefined : "Un número con hasta 2 decimales"}
        ayuda={t.montoEditado ? "Editado a mano. Vacío: vuelve al costo de mano de obra" : "Costo de mano de obra del presupuesto"}
      />
      <Boton variante="secundario" disabled={!cambio} onClick={() => alCambiar([{ tipo: "monto", tareaId: t.id, monto: nuevo }])}>
        Usar
      </Boton>
    </div>
  );
}

type AlAviso = (a: { tipo: "error" | "exito"; texto: string } | null) => void;

function EnviarUna({ obraId, tarea, alListo, alAviso }: { obraId: string; tarea: TareaGantt; alListo: () => unknown; alAviso: AlAviso }) {
  const { api } = useSesion();
  const [enviando, setEnviando] = useState(false);
  async function enviar() {
    setEnviando(true);
    try {
      const r = await pedir<ResultadoEnvio>(
        api.POST("/obras/{id}/tareas/enviar", { params: { path: { id: obraId } }, body: { tareaIds: [tarea.id] } }),
      );
      const no = r.noEnviadas[0];
      alAviso(
        no
          ? { tipo: "error", texto: `No se envió: ${motivoNoEnviada(no.motivo)}.` }
          : {
              tipo: "exito",
              texto: r.habilitacionVerificada
                ? "Asignación enviada."
                : "Asignación enviada. Habilitación sin verificar: el ART y el seguro se controlan con los legajos.",
            },
      );
      await alListo();
    } catch (e) {
      alAviso({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setEnviando(false);
    }
  }
  return (
    <Boton className="self-start" cargando={enviando} onClick={enviar}>
      Enviar asignación
    </Boton>
  );
}

/** CA-9.1 y CA-2.1: reasignar con candidatos y sus métricas internas. */
function Reasignar({ tarea, alListo, alAviso }: { tarea: TareaGantt; alListo: () => unknown; alAviso: AlAviso }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [candidatos, setCandidatos] = useState<CandidatosDeTarea | null>(null);
  const [elegido, setElegido] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const path = { params: { path: { id: tarea.id } } };

  async function abrir() {
    setAbierto(true);
    try {
      setCandidatos(await pedir<CandidatosDeTarea>(api.GET("/tareas/{id}/candidatos", path)));
    } catch (e) {
      alAviso({ tipo: "error", texto: mensajeDeError(e) });
    }
  }

  async function confirmar() {
    setEnviando(true);
    try {
      const d = await pedir<DetalleTarea>(api.GET("/tareas/{id}", path));
      await pedir(
        api.POST("/tareas/{id}/reasignar", { ...path, body: { contratistaId: elegido, motivo: motivo.trim(), version: d.version } }),
      );
      alAviso({ tipo: "exito", texto: "Tarea reasignada. Avisamos a los dos contratistas." });
      setAbierto(false);
      await alListo();
    } catch (e) {
      alAviso({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setEnviando(false);
    }
  }

  if (!abierto)
    return (
      <Boton variante="secundario" className="self-start" onClick={abrir}>
        Reasignar
      </Boton>
    );
  return (
    <fieldset className="flex flex-col gap-2 border p-3">
      <legend className="etiqueta px-1">Reasignar</legend>
      {!candidatos ? (
        <p role="status">Cargando…</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {candidatos
            .filter((c) => !c.previsto)
            .map((c) => (
              <li key={c.id}>
                <label className="flex min-h-11 items-start gap-2">
                  <input type="radio" name="candidato" checked={elegido === c.id} onChange={() => setElegido(c.id)} />
                  <span>
                    {c.nombre} {c.apellido}
                    <span className="block text-xs text-tinta/70">
                      {promedioTexto(c.calificacion)}
                      {c.calificacion ? " ★" : ""} · {c.pctCorrecciones ?? "0"} % correcciones · {c.diasAtraso} días de atraso
                      {c.disponible ? "" : " · Ocupado en esas fechas"}
                      {c.habilitado ? "" : " · No habilitado"}
                    </span>
                  </span>
                </label>
              </li>
            ))}
        </ul>
      )}
      {candidatos?.some((c) => !c.habilitacionVerificada) ? (
        <p className="text-xs text-tinta/70">Habilitación sin verificar: el ART y el seguro llegan con los legajos.</p>
      ) : null}
      <Campo etiqueta="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} ayuda="Lo ven los dos contratistas" />
      <div className="flex gap-2">
        <Boton cargando={enviando} disabled={!elegido || motivo.trim().length < 3} onClick={confirmar}>
          Reasignar
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </fieldset>
  );
}

/** CA-1.2: planos de la tarea, que el contratista ve al aceptar. */
function Planos({ tareaId, editable }: { tareaId: string; editable: boolean }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const path = { params: { path: { id: tareaId } } };

  const leer = useCallback(
    () => pedir<PlanoTarea[]>(api.GET("/tareas/{id}/planos", { params: { path: { id: tareaId } } })),
    [api, tareaId],
  );
  const { datos: planos, error: errorCarga, recargar: cargar } = useCarga(leer);

  async function subir(archivo: File) {
    const formulario = new FormData();
    formulario.append("archivo", archivo);
    setSubiendo(true);
    setError(null);
    try {
      await pedir(api.POST("/tareas/{id}/planos", { ...path, body: formulario as never, bodySerializer: (b: unknown) => b as FormData }));
      await cargar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <h3 className="etiqueta text-tinta/60">Planos</h3>
      {error || errorCarga ? <Aviso>{error ?? errorCarga}</Aviso> : null}
      {planos?.length ? (
        <ul>
          {planos.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2">
              <Boton
                variante="texto"
                onClick={() =>
                  void abrirArchivo(() =>
                    api.GET("/tareas/{id}/planos/{archivoId}", {
                      params: { path: { id: tareaId, archivoId: p.id } },
                      parseAs: "blob",
                    }),
                  ).catch((e) => setError(mensajeDeError(e)))
                }
              >
                {p.nombre}
              </Boton>
              {editable ? (
                <Boton
                  variante="texto"
                  aria-label={`Quitar ${p.nombre}`}
                  onClick={async () => {
                    try {
                      await pedir(api.DELETE("/tareas/{id}/planos/{archivoId}", { params: { path: { id: tareaId, archivoId: p.id } } }));
                      await cargar();
                    } catch (e) {
                      setError(mensajeDeError(e));
                    }
                  }}
                >
                  Quitar
                </Boton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-tinta/60">{planos ? "Sin planos" : "Cargando…"}</p>
      )}
      {editable ? (
        <label className="etiqueta flex min-h-11 cursor-pointer items-center underline">
          {subiendo ? "Subiendo…" : "Agregar plano (PDF o imagen, hasta 10 MB)"}
          <input
            type="file"
            className="sr-only"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            disabled={subiendo}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void subir(f);
            }}
          />
        </label>
      ) : null}
    </div>
  );
}

/** CA-1.1: dividir repartiendo las cantidades de cada ítem entre las partes. */
function Dividir({ tarea: t, alCambiar }: { tarea: TareaGantt; alCambiar: (c: CambioCronograma[]) => void }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [alcance, setAlcance] = useState<NonNullable<DetalleTarea["alcance"]> | null>(null);
  const [partes, setPartes] = useState<{ titulo: string; cantidades: Record<string, string> }[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function abrir() {
    setAbierto(true);
    try {
      const d = await pedir<DetalleTarea>(api.GET("/tareas/{id}", { params: { path: { id: t.id } } }));
      const a = d.alcance ?? [];
      setAlcance(a);
      setPartes([1, 2].map((n) => ({ titulo: `${t.titulo} (${n})`, cantidades: Object.fromEntries(a.map((i) => [i.itemId, ""])) })));
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  const num = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : 0);
  const errores =
    alcance?.flatMap((i) => {
      const suma = partes.reduce((s, p) => s + num(p.cantidades[i.itemId] ?? ""), 0);
      return Math.abs(suma - Number(i.cantidad)) > 0.0005
        ? [`${i.descripcion}: suman ${suma.toLocaleString("es-AR")} de ${Number(i.cantidad).toLocaleString("es-AR")} ${i.unidad}`]
        : [];
    }) ?? [];

  function aplicar() {
    alCambiar([
      {
        tipo: "dividir",
        tareaId: t.id,
        partes: partes.map((p) => ({
          titulo: p.titulo.trim(),
          items: Object.entries(p.cantidades)
            .filter(([, c]) => num(c) > 0)
            .map(([itemId, c]) => ({ itemId, cantidad: String(num(c)) })),
        })),
      },
    ]);
    setAbierto(false);
  }

  if (!abierto)
    return (
      <Boton variante="texto" className="self-start" onClick={abrir}>
        Dividir…
      </Boton>
    );
  return (
    <fieldset className="flex flex-col gap-2 border p-3">
      <legend className="etiqueta px-1">Dividir</legend>
      {error ? <Aviso>{error}</Aviso> : null}
      {!alcance ? <p role="status">Cargando…</p> : null}
      {partes.map((p, n) => (
        <div key={n} className="flex flex-col gap-1">
          <Campo
            etiqueta={`Parte ${n + 1}`}
            value={p.titulo}
            onChange={(e) => setPartes((ps) => ps.map((x, i) => (i === n ? { ...x, titulo: e.target.value } : x)))}
          />
          {alcance?.map((i) => (
            <Campo
              key={i.itemId}
              etiqueta={`${i.descripcion} (${i.unidad})`}
              inputMode="decimal"
              value={p.cantidades[i.itemId] ?? ""}
              onChange={(e) =>
                setPartes((ps) =>
                  ps.map((x, k) => (k === n ? { ...x, cantidades: { ...x.cantidades, [i.itemId]: e.target.value } } : x)),
                )
              }
            />
          ))}
        </div>
      ))}
      {errores.length ? (
        <ul className="list-disc pl-5 text-xs" role="alert">
          {errores.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Boton variante="texto" onClick={() => setPartes((ps) => [...ps, { titulo: `${t.titulo} (${ps.length + 1})`, cantidades: {} }])}>
          Otra parte
        </Boton>
        <Boton disabled={!alcance || errores.length > 0 || partes.some((p) => !p.titulo.trim())} onClick={aplicar}>
          Dividir
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </fieldset>
  );
}

/** CA-1.1: unir con otras tareas planificadas de la obra. */
function Unir({ gantt, tarea: t, alCambiar }: { gantt: Cronograma; tarea: TareaGantt; alCambiar: (c: CambioCronograma[]) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [otras, setOtras] = useState<string[]>([]);
  const [titulo, setTitulo] = useState(t.titulo);
  const candidatas = gantt.tareas.filter((x) => x.id !== t.id && (x.estado === "PLANIFICADA" || x.estado === null));
  if (!candidatas.length) return null;
  if (!abierto)
    return (
      <Boton variante="texto" className="self-start" onClick={() => setAbierto(true)}>
        Unir con…
      </Boton>
    );
  return (
    <fieldset className="flex flex-col gap-2 border p-3">
      <legend className="etiqueta px-1">Unir</legend>
      {candidatas.map((x) => (
        <label key={x.id} className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            checked={otras.includes(x.id)}
            onChange={(e) => setOtras((o) => (e.target.checked ? [...o, x.id] : o.filter((y) => y !== x.id)))}
          />
          {x.titulo}
        </label>
      ))}
      <Campo etiqueta="Nombre de la tarea unida" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      <div className="flex gap-2">
        <Boton
          disabled={!otras.length || !titulo.trim()}
          onClick={() => {
            alCambiar([{ tipo: "unir", tareaIds: [t.id, ...otras], titulo: titulo.trim(), etapaId: t.etapaId }]);
            setAbierto(false);
          }}
        >
          Unir
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </fieldset>
  );
}

/** CA-2.0 a CA-2.3: enviar todas las asignaciones, con las no enviadas y su motivo. */
export function EnviarAsignaciones({ obraId, gantt, alListo }: { obraId: string; gantt: Cronograma; alListo: () => unknown }) {
  const { api } = useSesion();
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoEnvio | null>(null);
  const [error, setError] = useState<string | null>(null);
  const titulo = (id: string) => gantt.tareas.find((t) => t.id === id)?.titulo ?? "Tarea";
  const pendientes = gantt.tareas.filter((t) => t.estado === "PLANIFICADA" && t.contratista).length;

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      setResultado(await pedir<ResultadoEnvio>(api.POST("/obras/{id}/tareas/enviar", { params: { path: { id: obraId } }, body: {} })));
      await alListo();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 text-sm">
      <Boton className="self-start" cargando={enviando} disabled={!pendientes} onClick={enviar}>
        Enviar asignaciones{pendientes ? ` (${pendientes})` : ""}
      </Boton>
      {error ? <Aviso>{error}</Aviso> : null}
      {resultado ? (
        <Aviso tipo={resultado.noEnviadas.length ? "error" : "exito"}>
          {resultado.enviadas.length} {resultado.enviadas.length === 1 ? "enviada" : "enviadas"}.
          {resultado.noEnviadas.length ? (
            <ul className="mt-2 list-disc pl-5">
              {resultado.noEnviadas.map((n) => (
                <li key={n.tareaId}>
                  {titulo(n.tareaId)}: {motivoNoEnviada(n.motivo)}
                </li>
              ))}
            </ul>
          ) : null}
          {!resultado.habilitacionVerificada ? (
            <p className="mt-2">Habilitación sin verificar: el ART y el seguro se controlan con los legajos (spec 010).</p>
          ) : null}
        </Aviso>
      ) : null}
    </div>
  );
}
