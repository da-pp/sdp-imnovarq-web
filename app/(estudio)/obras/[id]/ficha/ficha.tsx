"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { EdicionFicha, FichaTecnica, HistorialFicha } from "@/lib/api/tipos";
import {
  cambiosDeFicha,
  DIAS,
  type Dia,
  listaDeTexto,
  NOMBRE_CAMPO_FICHA,
  NOMBRE_DIA,
  validarFranja,
} from "@/lib/obras";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Datos = { ficha: FichaTecnica; historial: HistorialFicha | null };
type Franja = { dias: Dia[]; desde: string; hasta: string };
type Permiso = { descripcion: string; otorgado: boolean };

const TIPOS = [
  { valor: "", texto: "Sin indicar" },
  { valor: "DEPARTAMENTO", texto: "Departamento" },
  { valor: "CASA", texto: "Casa" },
  { valor: "OFICINA", texto: "Oficina" },
  { valor: "LOCAL", texto: "Local" },
];

/** RF-2: la ficha técnica (la edita la Arquitecta) con su historial (CA-2.4). */
export function Ficha() {
  const { api, usuario } = useSesion();
  const { id } = useParams<{ id: string }>();
  const editable = usuario?.perfil === "ARQUITECTA";
  const cargar = useCallback(async (): Promise<Datos> => {
    const path = { params: { path: { id } } };
    const ficha = await pedir<FichaTecnica>(api.GET("/obras/{id}/ficha-tecnica", path));
    const historial = editable
      ? await pedir<HistorialFicha>(api.GET("/obras/{id}/ficha-tecnica/historial", path))
      : null;
    return { ficha, historial };
  }, [api, id, editable]);
  const { datos, error, cargando, recargar } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="flex flex-col gap-4">
      <header>
        <p className="etiqueta text-salvia">
          <Link href={`/obras/${id}`} className="hover:underline">
            Carpeta de obra
          </Link>
        </p>
        <h1 className="font-serif text-4xl">Ficha técnica</h1>
      </header>
      {editable ? (
        <Editor key={datos.ficha.updatedAt} obraId={id} ficha={datos.ficha} alGuardar={recargar} />
      ) : (
        <Lectura ficha={datos.ficha} />
      )}
      {datos.historial ? <Historial historial={datos.historial} /> : null}
    </div>
  );
}

function Editor({ obraId, ficha, alGuardar }: { obraId: string; ficha: FichaTecnica; alGuardar: () => Promise<void> }) {
  const { api } = useSesion();
  const [f, setF] = useState({
    direccion: ficha.direccion,
    superficieTotal: ficha.superficieTotal ?? "",
    superficieIntervenir: ficha.superficieIntervenir ?? "",
    tipoInmueble: ficha.tipoInmueble ?? "",
    piso: ficha.piso ?? "",
    ascensor: ficha.ascensor,
    estructura: ficha.estructura ?? "",
    estadoPrevio: ficha.estadoPrevio ?? "",
    acopio: ficha.acopio ?? "",
    gremios: (ficha.gremios ?? []).join(", "),
    mesesGarantia: String(ficha.mesesGarantia),
  });
  const [servicios, setServicios] = useState({ agua: false, luz: false, gas: false, ...(ficha.servicios ?? {}) });
  const [reglamento, setReglamento] = useState({
    ruido: ficha.reglamento.ruido ?? "",
    cargaDescarga: ficha.reglamento.cargaDescarga ?? "",
    ascensor: ficha.reglamento.ascensor ?? "",
    otras: ficha.reglamento.otras ?? "",
  });
  const [franjas, setFranjas] = useState<Franja[]>(ficha.horariosPermitidos as Franja[]);
  const [ruido, setRuido] = useState<Franja[] | null>((ficha.franjasRuido as Franja[] | null) ?? null);
  const [permisos, setPermisos] = useState<Permiso[]>(ficha.permisos ?? []);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

  const texto = (v: string) => v.trim() || null;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function guardar() {
    setError(null);
    setAviso(null);
    const franjaMala = franjas.map(validarFranja).find(Boolean);
    if (franjaMala) return setError(`Horarios: ${franjaMala}`);
    const ruidoMala = (ruido ?? []).map(validarFranja).find(Boolean);
    if (ruidoMala) return setError(`Ruido: ${ruidoMala}`);
    const meses = Number(f.mesesGarantia);
    if (!Number.isInteger(meses) || meses < 0 || meses > 120)
      return setErrores({ mesesGarantia: "Entre 0 y 120 meses." });
    const reg = Object.fromEntries(Object.entries(reglamento).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]));
    const despues: EdicionFicha = {
      direccion: f.direccion.trim(),
      superficieTotal: texto(f.superficieTotal),
      superficieIntervenir: texto(f.superficieIntervenir),
      tipoInmueble: (f.tipoInmueble || null) as EdicionFicha["tipoInmueble"],
      piso: texto(f.piso),
      ascensor: f.ascensor,
      estructura: texto(f.estructura),
      estadoPrevio: texto(f.estadoPrevio),
      servicios,
      acopio: texto(f.acopio),
      horariosPermitidos: franjas,
      franjasRuido: ruido,
      reglamento: reg,
      gremios: listaDeTexto(f.gremios),
      permisos: permisos.filter((p) => p.descripcion.trim()).map((p) => ({ ...p, descripcion: p.descripcion.trim() })),
      mesesGarantia: meses,
    };
    const cambios = cambiosDeFicha(ficha as unknown as Partial<EdicionFicha>, despues);
    if (!Object.keys(cambios).length) return setAviso("No hay cambios para guardar.");
    setGuardando(true);
    try {
      await pedir(api.PATCH("/obras/{id}/ficha-tecnica", { params: { path: { id: obraId } }, body: cambios }));
      setErrores({});
      await alGuardar();
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  async function adjuntar(archivo: File | undefined) {
    if (!archivo) return;
    const formulario = new FormData();
    formulario.append("archivo", archivo);
    setSubiendo(true);
    setError(null);
    try {
      await pedir(
        api.POST("/obras/{id}/ficha-tecnica/adjuntos", {
          params: { path: { id: obraId } },
          body: formulario as never,
          bodySerializer: (b: unknown) => b as FormData,
        }),
      );
      await alGuardar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <form
      className="flex flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        void guardar();
      }}
    >
      <Seccion titulo="Inmueble">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Dirección" value={f.direccion} onChange={set("direccion")} error={errores.direccion} required />
          <Selector etiqueta="Tipo de inmueble" value={f.tipoInmueble} onChange={set("tipoInmueble")} opciones={TIPOS} />
          <Campo etiqueta="Superficie total (m²)" inputMode="decimal" value={f.superficieTotal} onChange={set("superficieTotal")} error={errores.superficieTotal} />
          <Campo
            etiqueta="Superficie a intervenir (m²)"
            inputMode="decimal"
            value={f.superficieIntervenir}
            onChange={set("superficieIntervenir")}
            error={errores.superficieIntervenir}
          />
          <Campo etiqueta="Piso" value={f.piso} onChange={set("piso")} />
          <Selector
            etiqueta="Ascensor"
            value={f.ascensor === null ? "" : String(f.ascensor)}
            onChange={(e) => setF({ ...f, ascensor: e.target.value === "" ? null : e.target.value === "true" })}
            opciones={[
              { valor: "", texto: "Sin indicar" },
              { valor: "true", texto: "Tiene" },
              { valor: "false", texto: "No tiene" },
            ]}
          />
          <Campo etiqueta="Estructura" value={f.estructura} onChange={set("estructura")} />
          <Campo etiqueta="Acopio y descarga" value={f.acopio} onChange={set("acopio")} />
        </div>
        <AreaTexto etiqueta="Estado previo" value={f.estadoPrevio} onChange={set("estadoPrevio")} />
        <fieldset className="flex gap-6">
          <legend className="etiqueta mb-2 text-tinta/60">Servicios</legend>
          {(["agua", "luz", "gas"] as const).map((s) => (
            <label key={s} className="flex items-center gap-2 capitalize">
              <input type="checkbox" checked={Boolean(servicios[s])} onChange={(e) => setServicios({ ...servicios, [s]: e.target.checked })} />
              {s}
            </label>
          ))}
        </fieldset>
      </Seccion>

      <Seccion titulo="Horarios permitidos" descripcion="Recortan los turnos de los gremios y las entregas de materiales.">
        <EditorFranjas franjas={franjas} alCambiar={setFranjas} />
      </Seccion>

      <Seccion titulo="Horarios de ruido" descripcion="Las tareas ruidosas del cronograma solo se agendan en estas franjas.">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={ruido !== null}
            onChange={(e) => setRuido(e.target.checked ? [{ dias: ["LUN", "MAR", "MIE", "JUE", "VIE"], desde: "09:00", hasta: "18:00" }] : null)}
          />
          El edificio restringe el ruido
        </label>
        {ruido !== null ? <EditorFranjas franjas={ruido} alCambiar={setRuido} /> : null}
      </Seccion>

      <Seccion titulo="Reglamento del edificio">
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo etiqueta="Horarios de ruido" value={reglamento.ruido} onChange={(e) => setReglamento({ ...reglamento, ruido: e.target.value })} />
          <Campo etiqueta="Carga y descarga" value={reglamento.cargaDescarga} onChange={(e) => setReglamento({ ...reglamento, cargaDescarga: e.target.value })} />
          <Campo etiqueta="Uso del ascensor" value={reglamento.ascensor} onChange={(e) => setReglamento({ ...reglamento, ascensor: e.target.value })} />
        </div>
        <AreaTexto etiqueta="Otras reglas" value={reglamento.otras} onChange={(e) => setReglamento({ ...reglamento, otras: e.target.value })} />
      </Seccion>

      <Seccion titulo="Gremios, permisos y garantía">
        <Campo etiqueta="Gremios requeridos" ayuda="Separados por coma." value={f.gremios} onChange={set("gremios")} />
        <div className="flex flex-col gap-2">
          <p className="etiqueta text-tinta/60">Permisos municipales o del consorcio</p>
          {permisos.map((p, i) => (
            <div key={i} className="flex flex-wrap items-end gap-3">
              <Campo
                etiqueta={`Permiso ${i + 1}`}
                value={p.descripcion}
                onChange={(e) => setPermisos(permisos.map((x, j) => (j === i ? { ...x, descripcion: e.target.value } : x)))}
              />
              <label className="flex items-center gap-2 pb-2 text-sm">
                <input type="checkbox" checked={p.otorgado} onChange={(e) => setPermisos(permisos.map((x, j) => (j === i ? { ...x, otorgado: e.target.checked } : x)))} />
                Otorgado
              </label>
              <Boton type="button" variante="secundario" onClick={() => setPermisos(permisos.filter((_, j) => j !== i))}>
                Quitar
              </Boton>
            </div>
          ))}
          <div>
            <Boton type="button" variante="secundario" onClick={() => setPermisos([...permisos, { descripcion: "", otorgado: false }])}>
              Agregar permiso
            </Boton>
          </div>
        </div>
        <Campo etiqueta="Meses de garantía" type="number" min={0} max={120} value={f.mesesGarantia} onChange={set("mesesGarantia")} error={errores.mesesGarantia} />
      </Seccion>

      <Seccion titulo="Fotos y adjuntos">
        <Archivos obraId={obraId} ficha={ficha} alError={setError} />
        <label className="flex flex-col gap-1 text-sm">
          <span className="etiqueta text-tinta/60">Adjuntar un archivo (hasta 10 MB)</span>
          <input type="file" disabled={subiendo} onChange={(e) => void adjuntar(e.target.files?.[0])} />
        </label>
      </Seccion>

      <div className="sticky bottom-0 flex flex-col gap-3 border-t bg-marfil py-4">
        {error ? <Aviso>{error}</Aviso> : null}
        {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}
        <div>
          <Boton type="submit" cargando={guardando}>
            Guardar la ficha
          </Boton>
        </div>
      </div>
    </form>
  );
}

function Archivos({ obraId, ficha, alError }: { obraId: string; ficha: FichaTecnica; alError: (e: string) => void }) {
  const { api } = useSesion();
  const todos = [...(ficha.fotos ?? []), ...(ficha.adjuntos ?? [])];
  if (!todos.length) return <p className="text-sm text-tinta/60">Todavía no hay fotos ni adjuntos.</p>;
  return (
    <ul className="divide-y border-y text-sm">
      {todos.map((a) => (
        <li key={a.id} className="flex justify-between gap-4 py-2">
          <button
            type="button"
            className="text-left underline underline-offset-4"
            onClick={() =>
              void abrirArchivo(() =>
                api.GET("/obras/{id}/ficha-tecnica/archivos/{archivoId}", {
                  params: { path: { id: obraId, archivoId: a.id } },
                  parseAs: "blob",
                }),
              ).catch((e) => alError(mensajeDeError(e)))
            }
          >
            {a.nombre}
          </button>
          <span className="text-tinta/55">{fechaHora(a.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Diseñador, Administración y contratista: solo lectura (el contratista ve lo operativo). */
function Lectura({ ficha }: { ficha: FichaTecnica }) {
  const filas: [string, string][] = [
    ["Dirección", ficha.direccion],
    ...(ficha.tipoInmueble ? [["Tipo de inmueble", ficha.tipoInmueble.toLowerCase()] as [string, string]] : []),
    ...(ficha.piso ? [["Piso", ficha.piso] as [string, string]] : []),
    ...(ficha.acopio ? [["Acopio y descarga", ficha.acopio] as [string, string]] : []),
    ...(ficha.gremios?.length ? [["Gremios", ficha.gremios.join(", ")] as [string, string]] : []),
  ];
  return (
    <div className="flex flex-col">
      <Seccion titulo="Datos">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[12rem_1fr]">
          {filas.map(([t, v]) => (
            <div key={t} className="contents">
              <dt className="text-tinta/60">{t}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Seccion>
      <Seccion titulo="Horarios permitidos">
        {ficha.horariosPermitidos.length ? (
          <ul className="text-sm">
            {ficha.horariosPermitidos.map((h, i) => (
              <li key={i}>
                {h.dias.map((d) => NOMBRE_DIA[d]).join(", ")}: {h.desde} a {h.hasta}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-tinta/60">Sin restricciones cargadas.</p>
        )}
      </Seccion>
      <Seccion titulo="Reglamento del edificio">
        <ul className="text-sm">
          {ficha.reglamento.ruido ? <li>Ruido: {ficha.reglamento.ruido}</li> : null}
          {ficha.reglamento.cargaDescarga ? <li>Carga y descarga: {ficha.reglamento.cargaDescarga}</li> : null}
          {ficha.reglamento.ascensor ? <li>Ascensor: {ficha.reglamento.ascensor}</li> : null}
          {ficha.reglamento.otras ? <li>{ficha.reglamento.otras}</li> : null}
        </ul>
      </Seccion>
    </div>
  );
}

function Historial({ historial }: { historial: HistorialFicha }) {
  const valor = (v: unknown) =>
    v === null || v === undefined
      ? "—"
      : typeof v === "string"
        ? v
        : typeof v === "object" && "nombre" in v
          ? String(v.nombre)
          : JSON.stringify(v);
  return (
    <Seccion titulo="Historial de cambios" descripcion="Quién cambió qué y cuándo.">
      {historial.length ? (
        <ol className="divide-y border-y text-sm">
          {historial.map((h) => (
            <li key={h.id} className="grid gap-1 py-2 sm:grid-cols-[10rem_12rem_1fr]">
              <span className="text-tinta/55">{fechaHora(h.fecha)}</span>
              <span>{NOMBRE_CAMPO_FICHA[h.campo] ?? h.campo}</span>
              <span className="break-words">
                {valor(h.antes)} → {valor(h.despues)}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-tinta/60">Todavía no hubo cambios.</p>
      )}
    </Seccion>
  );
}

/** Lista editable de franjas por día y hora (horarios permitidos y de ruido). */
function EditorFranjas({ franjas, alCambiar }: { franjas: Franja[]; alCambiar: (f: Franja[]) => void }) {
  const cambiar = (i: number, c: Partial<Franja>) => alCambiar(franjas.map((x, j) => (j === i ? { ...x, ...c } : x)));
  return (
    <>
      {franjas.map((fr, i) => (
        <fieldset key={i} className="flex flex-wrap items-end gap-3 border p-3" aria-label={`Franja ${i + 1}`}>
          <div className="flex flex-wrap gap-2">
            {DIAS.map((d) => (
              <label key={d} className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={fr.dias.includes(d)}
                  onChange={(e) => cambiar(i, { dias: e.target.checked ? [...fr.dias, d] : fr.dias.filter((y) => y !== d) })}
                />
                {NOMBRE_DIA[d]}
              </label>
            ))}
          </div>
          <Campo etiqueta="Desde" type="time" value={fr.desde} onChange={(e) => cambiar(i, { desde: e.target.value })} />
          <Campo etiqueta="Hasta" type="time" value={fr.hasta} onChange={(e) => cambiar(i, { hasta: e.target.value })} />
          <Boton type="button" variante="secundario" onClick={() => alCambiar(franjas.filter((_, j) => j !== i))}>
            Quitar
          </Boton>
        </fieldset>
      ))}
      <div>
        <Boton type="button" variante="secundario" onClick={() => alCambiar([...franjas, { dias: ["LUN", "MAR", "MIE", "JUE", "VIE"], desde: "08:00", hasta: "18:00" }])}>
          Agregar franja
        </Boton>
      </div>
    </>
  );
}
