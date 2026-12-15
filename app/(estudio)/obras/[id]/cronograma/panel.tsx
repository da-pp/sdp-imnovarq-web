"use client";

import { useState } from "react";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import type {
  CambioCronograma,
  Cronograma,
  EstadoObra,
  HitoDeCobro,
  Modalidad,
  TareaGantt,
  Usuario,
} from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import {
  desvioTexto,
  horasParaApi,
  jornadasTexto,
  NOMBRE_DESPLAZAMIENTO,
  NOMBRE_MODALIDAD,
  validarHoras,
} from "@/lib/cronograma";
import { EnviarAsignaciones, SeccionTarea007 } from "./tarea-007";

type Props = {
  obraId: string;
  alRecargar: () => Promise<void> | void;
  gantt: Cronograma;
  tarea: TareaGantt | null;
  obraEstado: EstadoObra;
  contratistas: Usuario[];
  hitosCobro: HitoDeCobro[];
  editable: boolean;
  alCambiar: (cambios: CambioCronograma[]) => void;
  alCerrar: () => void;
};

const nuevoId = () => crypto.randomUUID();

/** Panel lateral: la tarea elegida o, sin elegir, las etapas (CA-8.2). */
export function Panel(p: Props) {
  return (
    <aside aria-label={p.tarea ? `Tarea ${p.tarea.titulo}` : "Etapas"} className="flex w-full shrink-0 flex-col gap-4 border p-4 xl:w-80">
      {p.tarea ? <PanelTarea {...p} tarea={p.tarea} /> : <PanelEtapas {...p} />}
    </aside>
  );
}

function PanelTarea({
  obraId,
  alRecargar,
  gantt,
  tarea: t,
  contratistas,
  hitosCobro,
  editable,
  alCambiar,
  alCerrar,
}: Props & { tarea: TareaGantt }) {
  const [titulo, setTitulo] = useState(t.titulo);
  const [horas, setHoras] = useState(t.duracionHoras ? String(Number(t.duracionHoras)).replace(".", ",") : "");
  const [modalidad, setModalidad] = useState<Modalidad>(t.modalidad);
  const [ruidosa, setRuidosa] = useState(t.ruidosa);
  const [contratista, setContratista] = useState(t.contratista?.id ?? "");
  const [noAntesDe, setNoAntesDe] = useState(t.noAntesDe ?? "");
  const [etapa, setEtapa] = useState(t.etapaId);
  const [hito, setHito] = useState(t.hito?.nombre ?? "");
  const [cuota, setCuota] = useState(t.hito?.cuotaId ?? "");
  const errorHoras = validarHoras(horas);

  const predecesoras = gantt.dependencias.filter((d) => d.sucesoraId === t.id);
  const sucesoras = gantt.dependencias.filter((d) => d.predecesoraId === t.id);
  const titulo_ = (id: string) => gantt.tareas.find((x) => x.id === id)?.titulo ?? "—";
  const cuotasLibres = hitosCobro.filter((c) => !c.hito || c.hito.id === t.hito?.id);

  function aplicar() {
    const cambios: CambioCronograma[] = [];
    if (titulo.trim() && titulo.trim() !== t.titulo) cambios.push({ tipo: "renombrar", tareaId: t.id, titulo: titulo.trim() });
    const h = horas.trim() ? horasParaApi(horas) : null;
    if ((h === null ? null : Number(h)) !== (t.duracionHoras === null ? null : Number(t.duracionHoras)))
      cambios.push({ tipo: "duracion", tareaId: t.id, horas: h });
    if (modalidad !== t.modalidad) cambios.push({ tipo: "modalidad", tareaId: t.id, modalidad });
    if (ruidosa !== t.ruidosa) cambios.push({ tipo: "ruidosa", tareaId: t.id, ruidosa });
    if (contratista !== (t.contratista?.id ?? ""))
      cambios.push({ tipo: "contratista", tareaId: t.id, contratistaId: contratista || null });
    if ((noAntesDe || null) !== t.noAntesDe) cambios.push({ tipo: "mover", tareaId: t.id, noAntesDe: noAntesDe || null });
    if (etapa !== t.etapaId) cambios.push({ tipo: "moverTarea", tareaId: t.id, etapaId: etapa });
    if (hito.trim() && (hito.trim() !== t.hito?.nombre || (cuota || null) !== (t.hito?.cuotaId ?? null)))
      cambios.push({ tipo: "marcarHito", tareaId: t.id, nombre: hito.trim(), cuotaId: cuota || null });
    if (!hito.trim() && t.hito) cambios.push({ tipo: "quitarHito", hitoId: t.hito.id });
    if (cambios.length) alCambiar(cambios);
  }

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="etiqueta text-salvia">Tarea</p>
          <h2 className="font-serif text-2xl">{t.titulo}</h2>
        </div>
        <Boton variante="texto" onClick={alCerrar}>
          Cerrar
        </Boton>
      </div>
      <p className="text-sm text-tinta/70">
        {t.inicio ? `Del ${diaParaMostrar(t.inicio)} al ${diaParaMostrar(t.fin)}` : "Sin fechas"}
        {t.desplazadaPor ? ` · ${NOMBRE_DESPLAZAMIENTO[t.desplazadaPor]}` : ""}
        {t.critica ? " · Ruta crítica" : ""}
        {desvioTexto(t.desvioDias) ? ` · ${desvioTexto(t.desvioDias)}` : ""}
      </p>
      {t.duracionCalculada ? (
        <p className="text-xs text-tinta/60">Calculada desde el presupuesto: {jornadasTexto(t.duracionCalculada)}.</p>
      ) : null}

      <SeccionTarea007 obraId={obraId} gantt={gantt} tarea={t} editable={editable} alCambiar={alCambiar} alRecargar={alRecargar} />

      <fieldset disabled={!editable} className="flex flex-col gap-3">
        <Campo etiqueta="Nombre" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        <Campo
          etiqueta="Duración (horas)"
          inputMode="decimal"
          value={horas}
          error={errorHoras ?? undefined}
          ayuda={horas && !errorHoras ? jornadasTexto(horasParaApi(horas)) : "Jornadas de 8 h"}
          onChange={(e) => setHoras(e.target.value)}
        />
        <Selector
          etiqueta="Modalidad"
          value={modalidad}
          onChange={(e) => setModalidad(e.target.value as Modalidad)}
          opciones={Object.entries(NOMBRE_MODALIDAD).map(([valor, texto]) => ({ valor, texto }))}
        />
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={ruidosa} onChange={(e) => setRuidosa(e.target.checked)} />
          Hace ruido (respeta las franjas de la ficha)
        </label>
        <Selector
          etiqueta="Contratista previsto"
          value={contratista}
          onChange={(e) => setContratista(e.target.value)}
          opciones={[
            { valor: "", texto: "Sin asignar" },
            ...contratistas.map((c) => ({ valor: c.id, texto: `${c.nombre} ${c.apellido ?? ""}`.trim() })),
          ]}
        />
        <Campo
          etiqueta="No antes del"
          type="date"
          value={noAntesDe}
          onChange={(e) => setNoAntesDe(e.target.value)}
          ayuda="Vacío: lo antes posible"
        />
        <Selector
          etiqueta="Etapa"
          value={etapa}
          onChange={(e) => setEtapa(e.target.value)}
          opciones={gantt.etapas.map((e) => ({ valor: e.id, texto: e.nombre }))}
        />
        <Campo
          etiqueta="Hito"
          value={hito}
          onChange={(e) => setHito(e.target.value)}
          ayuda={t.hito?.aprobadoEn ? "Aprobado: ya no se cambia" : "Vacío: sin hito"}
          disabled={Boolean(t.hito?.aprobadoEn)}
        />
        {hito.trim() ? (
          <Selector
            etiqueta="Cuota que habilita"
            value={cuota}
            onChange={(e) => setCuota(e.target.value)}
            disabled={Boolean(t.hito?.aprobadoEn)}
            opciones={[
              { valor: "", texto: "Ninguna" },
              ...cuotasLibres.map((c) => ({ valor: c.cuotaId, texto: `Cuota ${c.numero}: ${c.concepto}` })),
            ]}
          />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Boton onClick={aplicar} disabled={Boolean(errorHoras)}>
            Aplicar
          </Boton>
          <Boton variante="secundario" onClick={() => alCambiar([{ tipo: "eliminar", tareaId: t.id }])}>
            Eliminar
          </Boton>
        </div>
      </fieldset>

      <section className="flex flex-col gap-1 text-sm">
        <h3 className="etiqueta text-tinta/60">Espera a</h3>
        {predecesoras.length ? (
          <ul>
            {predecesoras.map((d) => (
              <li key={d.predecesoraId} className="flex items-center justify-between gap-2">
                {titulo_(d.predecesoraId)}
                {editable ? (
                  <Boton
                    variante="texto"
                    onClick={() => alCambiar([{ tipo: "dependencia", ...d, quitar: true }])}
                    aria-label={`Quitar dependencia de ${titulo_(d.predecesoraId)}`}
                  >
                    Quitar
                  </Boton>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-tinta/60">Nada</p>
        )}
        {editable ? (
          <Selector
            etiqueta="Agregar: espera a"
            value=""
            onChange={(e) =>
              e.target.value && alCambiar([{ tipo: "dependencia", predecesoraId: e.target.value, sucesoraId: t.id }])
            }
            opciones={[
              { valor: "", texto: "Elegí una tarea" },
              ...gantt.tareas
                .filter((x) => x.id !== t.id && !predecesoras.some((d) => d.predecesoraId === x.id))
                .map((x) => ({ valor: x.id, texto: x.titulo })),
            ]}
          />
        ) : null}
        <h3 className="etiqueta mt-2 text-tinta/60">La esperan</h3>
        <p className={sucesoras.length ? "" : "text-tinta/60"}>
          {sucesoras.length ? sucesoras.map((d) => titulo_(d.sucesoraId)).join(", ") : "Nada"}
        </p>
      </section>
    </>
  );
}

function PanelEtapas({ obraId, alRecargar, gantt, obraEstado, editable, hitosCobro, alCambiar }: Props) {
  const [nuevaEtapa, setNuevaEtapa] = useState("");
  const [nuevaTarea, setNuevaTarea] = useState("");
  const [etapaTarea, setEtapaTarea] = useState(gantt.etapas[0]?.id ?? "");
  const [inicio, setInicio] = useState(gantt.inicioPrevisto);

  return (
    <>
      <div>
        <p className="etiqueta text-salvia">Etapas</p>
        <p className="text-sm text-tinta/70">Elegí una tarea en el Gantt para editarla.</p>
      </div>
      {editable ? <EnviarAsignaciones obraId={obraId} gantt={gantt} alListo={alRecargar} /> : null}
      <fieldset disabled={!editable} className="flex flex-col gap-4">
        {gantt.etapas.map((e) => (
          <EditorEtapa key={e.id} etapa={e} hitosCobro={hitosCobro} alCambiar={alCambiar} />
        ))}
        <form
          className="flex flex-col gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!nuevaEtapa.trim()) return;
            alCambiar([{ tipo: "crearEtapa", id: nuevoId(), nombre: nuevaEtapa.trim() }]);
            setNuevaEtapa("");
          }}
        >
          <Campo etiqueta="Nueva etapa" value={nuevaEtapa} onChange={(e) => setNuevaEtapa(e.target.value)} />
          <Boton variante="secundario" type="submit">
            Agregar etapa
          </Boton>
        </form>
        <form
          className="flex flex-col gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!nuevaTarea.trim() || !etapaTarea) return;
            alCambiar([{ tipo: "crear", id: nuevoId(), titulo: nuevaTarea.trim(), etapaId: etapaTarea }]);
            setNuevaTarea("");
          }}
        >
          <Campo etiqueta="Nueva tarea" value={nuevaTarea} onChange={(e) => setNuevaTarea(e.target.value)} />
          <Selector
            etiqueta="En la etapa"
            value={etapaTarea}
            onChange={(e) => setEtapaTarea(e.target.value)}
            opciones={gantt.etapas.map((e) => ({ valor: e.id, texto: e.nombre }))}
          />
          <Boton variante="secundario" type="submit">
            Agregar tarea
          </Boton>
        </form>
        {obraEstado === "PENDIENTE_DE_INICIO" ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (inicio && inicio !== gantt.inicioPrevisto) alCambiar([{ tipo: "inicioPrevisto", fecha: inicio }]);
            }}
          >
            <Campo
              etiqueta="Inicio previsto"
              type="date"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
              ayuda="Primer día posible de la obra"
            />
            <Boton variante="secundario" type="submit">
              Cambiar inicio
            </Boton>
          </form>
        ) : null}
      </fieldset>
    </>
  );
}

function EditorEtapa({
  etapa: e,
  hitosCobro,
  alCambiar,
}: {
  etapa: Cronograma["etapas"][number];
  hitosCobro: HitoDeCobro[];
  alCambiar: (c: CambioCronograma[]) => void;
}) {
  const [nombre, setNombre] = useState(e.nombre);
  const [inicio, setInicio] = useState(e.manual ? (e.inicio ?? "") : "");
  const [fin, setFin] = useState(e.manual ? (e.fin ?? "") : "");
  const [hito, setHito] = useState(e.hito?.nombre ?? "");
  const [cuota, setCuota] = useState(e.hito?.cuotaId ?? "");
  const aprobado = Boolean(e.hito?.aprobadoEn);
  const cuotasLibres = hitosCobro.filter((c) => !c.hito || c.hito.id === e.hito?.id);
  return (
    <form
      className="flex flex-col gap-2 border-b pb-3"
      aria-label={`Etapa ${e.nombre}`}
      onSubmit={(ev) => {
        ev.preventDefault();
        const cambios: CambioCronograma[] = [];
        const nuevoNombre = nombre.trim() && nombre.trim() !== e.nombre ? nombre.trim() : undefined;
        const fechasAntes = e.manual ? [e.inicio ?? null, e.fin ?? null] : [null, null];
        if (nuevoNombre || (inicio || null) !== fechasAntes[0] || (fin || null) !== fechasAntes[1])
          cambios.push({
            tipo: "etapa",
            etapaId: e.id,
            ...(nuevoNombre ? { nombre: nuevoNombre } : {}),
            inicio: inicio || null,
            fin: fin || null,
          });
        if (!aprobado) {
          if (hito.trim() && (hito.trim() !== e.hito?.nombre || (cuota || null) !== (e.hito?.cuotaId ?? null)))
            cambios.push({ tipo: "marcarHito", etapaId: e.id, nombre: hito.trim(), cuotaId: cuota || null });
          if (!hito.trim() && e.hito) cambios.push({ tipo: "quitarHito", hitoId: e.hito.id });
        }
        if (cambios.length) alCambiar(cambios);
      }}
    >
      <Campo etiqueta="Etapa" value={nombre} onChange={(ev) => setNombre(ev.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Campo etiqueta="Desde" type="date" value={inicio} onChange={(ev) => setInicio(ev.target.value)} />
        <Campo etiqueta="Hasta" type="date" value={fin} onChange={(ev) => setFin(ev.target.value)} />
      </div>
      <p className="text-xs text-tinta/60">
        {e.inicio ? `Hoy: ${diaParaMostrar(e.inicio)} a ${diaParaMostrar(e.fin)}` : "Sin fechas"}. Vacío: las de sus tareas.
      </p>
      <Campo
        etiqueta="Hito de la etapa"
        value={hito}
        onChange={(ev) => setHito(ev.target.value)}
        disabled={aprobado}
        ayuda={aprobado ? "Aprobado: ya no se cambia" : "Se cumple al terminar la etapa. Vacío: sin hito"}
      />
      {hito.trim() ? (
        <Selector
          etiqueta="Cuota que habilita"
          value={cuota}
          onChange={(ev) => setCuota(ev.target.value)}
          disabled={aprobado}
          opciones={[
            { valor: "", texto: "Ninguna" },
            ...cuotasLibres.map((c) => ({ valor: c.cuotaId, texto: `Cuota ${c.numero}: ${c.concepto}` })),
          ]}
        />
      ) : null}
      <Boton variante="secundario" type="submit">
        Guardar etapa
      </Boton>
    </form>
  );
}
