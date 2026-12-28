"use client";

// Spec 010 RF-1: secciones de datos del legajo (Identidad, Fiscal y bancario,
// Gremios y zona). Se muestra lo que manda la API: la Arquitecta no recibe DNI,
// CUIT, CBU, alias ni fecha de nacimiento (CA-1.7) y esas filas no aparecen.
// Solo Administración edita (regla 4).
import { type FormEvent, type ReactNode, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Legajo, LegajoCompleto } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { cambiosDeLegajo, esLegajoCompleto, type FormLegajo, formDeLegajo, NOMBRE_CONDICION_IVA } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";
import { SubirArchivo } from "./archivo";
import { FotoLegajo } from "./foto";

type Fila = [string, ReactNode];

export function Datos({ filas }: { filas: Fila[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {filas.map(([e, v]) => (
        <div key={e}>
          <dt className="etiqueta text-tinta/55">{e}</dt>
          <dd className="mt-1 break-words">{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

const o = (v: string | null | undefined) => (v == null || v === "" ? "—" : v);

/** Edición de los campos de una sección: solo manda lo que cambió (con la versión). */
function useEdicion(l: Legajo, alGuardar: (l: LegajoCompleto) => void) {
  const { api } = useSesion();
  const [form, setForm] = useState<FormLegajo | null>(null);
  const [errores, setErrores] = useState<Partial<Record<keyof FormLegajo, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const completo = esLegajoCompleto(l) ? l : null;

  const abrir = () => {
    if (!completo) return;
    setForm(formDeLegajo(completo));
    setErrores({});
    setError(null);
  };
  const cerrar = () => setForm(null);
  const cambiar = (k: keyof FormLegajo, v: string | string[]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    if (!form || !completo) return;
    const r = cambiosDeLegajo(completo, form);
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    if (!r.cambiaAlgo) return cerrar();
    setGuardando(true);
    setError(null);
    try {
      const nuevo = await pedir<LegajoCompleto>(api.PATCH("/legajos/{id}", { params: { path: { id: l.id } }, body: r.cuerpo }));
      setForm(null);
      alGuardar(nuevo);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }
  return { form, errores, error, guardando, abrir, cerrar, cambiar, guardar };
}

type Edicion = ReturnType<typeof useEdicion>;

function Formulario({ e, children }: { e: Edicion; children: ReactNode }) {
  return (
    <form onSubmit={(ev) => void e.guardar(ev)} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
      <Aviso>{e.error}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={e.guardando}>
          Guardar
        </Boton>
        <Boton type="button" variante="texto" onClick={e.cerrar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

function Editar({ editable, e }: { editable: boolean; e: Edicion }) {
  if (!editable || e.form) return null;
  return (
    <div>
      <Boton variante="secundario" onClick={e.abrir}>
        Editar
      </Boton>
    </div>
  );
}

type Props = { l: Legajo; editable: boolean; alGuardar: (l: LegajoCompleto) => void };

/** CA-1.1 (identidad): nombre, apellido y email son de la cuenta, de solo lectura (H1). */
export function SeccionIdentidad({ l, editable, alGuardar, extra }: Props & { extra?: ReactNode }) {
  const e = useEdicion(l, alGuardar);
  const { api } = useSesion();
  const [versionFoto, setVersionFoto] = useState(0);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const nombre = `${l.usuario.nombre} ${l.usuario.apellido}`;
  const filas: Fila[] = [
    ["Nombre", nombre],
    ["Email", l.usuario.email],
    ["Teléfono", o(l.usuario.telefono)],
    ["Nombre de fantasía", o(l.nombreFantasia)],
  ];
  if (esLegajoCompleto(l)) filas.splice(2, 0, ["DNI", o(l.dni)], ["Fecha de nacimiento", l.fechaNacimiento ? diaParaMostrar(l.fechaNacimiento) : "—"]);

  async function nuevaFoto(archivoId: string) {
    if (!esLegajoCompleto(l)) return;
    setErrorFoto(null);
    try {
      const nuevo = await pedir<LegajoCompleto>(api.PATCH("/legajos/{id}", { params: { path: { id: l.id } }, body: { version: l.version, fotoId: archivoId } }));
      setVersionFoto((v) => v + 1);
      alGuardar(nuevo);
    } catch (err) {
      setErrorFoto(mensajeDeError(err));
    }
  }

  return (
    <Seccion titulo="Identidad">
      <div className="flex flex-wrap items-start gap-4">
        <FotoLegajo origen={{ legajoId: l.id }} nombre={nombre} tieneFoto={l.tieneFoto} version={versionFoto} className="size-24" />
        {editable ? (
          <SubirArchivo etiqueta={l.tieneFoto ? "Cambiar foto" : "Subir foto"} destino={{ entidad: "legajo-foto", entidadId: l.id }} alSubir={(id) => void nuevaFoto(id)} />
        ) : null}
      </div>
      <Aviso>{errorFoto}</Aviso>
      {e.form ? (
        <Formulario e={e}>
          <Campo etiqueta="DNI" inputMode="numeric" value={e.form.dni} onChange={(ev) => e.cambiar("dni", ev.target.value)} error={e.errores.dni} />
          <Campo
            etiqueta="Fecha de nacimiento"
            type="date"
            value={e.form.fechaNacimiento}
            onChange={(ev) => e.cambiar("fechaNacimiento", ev.target.value)}
            error={e.errores.fechaNacimiento}
          />
          <Campo etiqueta="Teléfono" type="tel" value={e.form.telefono} onChange={(ev) => e.cambiar("telefono", ev.target.value)} error={e.errores.telefono} />
          <Campo
            etiqueta="Nombre de fantasía (opcional)"
            value={e.form.nombreFantasia}
            onChange={(ev) => e.cambiar("nombreFantasia", ev.target.value)}
            error={e.errores.nombreFantasia}
          />
        </Formulario>
      ) : (
        <Datos filas={filas} />
      )}
      {extra}
      <Editar editable={editable} e={e} />
    </Seccion>
  );
}

/** CA-1.1 (fiscal y bancario) y CA-1.1b: el CBU y el alias se validan antes de mandarlos. */
export function SeccionFiscal({ l, editable, alGuardar, extra }: Props & { extra?: ReactNode }) {
  const e = useEdicion(l, alGuardar);
  const filas: Fila[] = [];
  if (esLegajoCompleto(l)) filas.push(["CUIT", o(l.cuit)]);
  filas.push(["Condición frente al IVA", l.condicionIva ? NOMBRE_CONDICION_IVA[l.condicionIva] : "—"], ["Banco", o(l.banco)]);
  if (esLegajoCompleto(l)) filas.push(["CBU", o(l.cbu)], ["Alias", o(l.alias)]);
  return (
    <Seccion titulo="Fiscal y bancario">
      {e.form ? (
        <Formulario e={e}>
          <Campo etiqueta="CUIT" inputMode="numeric" value={e.form.cuit} onChange={(ev) => e.cambiar("cuit", ev.target.value)} error={e.errores.cuit} />
          <Selector
            etiqueta="Condición frente al IVA"
            value={e.form.condicionIva}
            onChange={(ev) => e.cambiar("condicionIva", ev.target.value)}
            opciones={[
              { valor: "", texto: "Sin cargar" },
              { valor: "MONOTRIBUTO", texto: "Monotributo" },
              { valor: "RESPONSABLE_INSCRIPTO", texto: "Responsable inscripto" },
            ]}
          />
          <Campo etiqueta="Banco" value={e.form.banco} onChange={(ev) => e.cambiar("banco", ev.target.value)} error={e.errores.banco} />
          <Campo
            etiqueta="CBU"
            inputMode="numeric"
            autoComplete="off"
            value={e.form.cbu}
            onChange={(ev) => e.cambiar("cbu", ev.target.value)}
            error={e.errores.cbu}
            ayuda="22 dígitos. Se confirma en el acto y queda registrado."
          />
          <Campo etiqueta="Alias" autoComplete="off" value={e.form.alias} onChange={(ev) => e.cambiar("alias", ev.target.value)} error={e.errores.alias} />
        </Formulario>
      ) : (
        <Datos filas={filas} />
      )}
      {extra}
      <Editar editable={editable} e={e} />
    </Seccion>
  );
}

/** CA-1.1 y CA-1.3: gremios (rubros del catálogo, H3), zona y cantidad de ayudantes. Solo contratistas. */
export function SeccionGremios({ l, editable, alGuardar, gremios }: Props & { gremios: { id: string; nombre: string }[] }) {
  const e = useEdicion(l, alGuardar);
  if (l.usuario.perfil !== "CONTRATISTA") return null;
  const opciones = [...new Map([...l.gremios, ...gremios].map((g) => [g.id, g])).values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  return (
    <Seccion titulo="Gremios y zona">
      {e.form ? (
        <Formulario e={e}>
          <fieldset className="flex flex-col gap-1 sm:col-span-2">
            <legend className="etiqueta text-tinta/60">Gremios</legend>
            {opciones.length ? (
              <div className="flex flex-wrap gap-x-6">
                {opciones.map((g) => (
                  <label key={g.id} className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={e.form!.gremioIds.includes(g.id)}
                      onChange={(ev) =>
                        e.cambiar("gremioIds", ev.target.checked ? [...e.form!.gremioIds, g.id] : e.form!.gremioIds.filter((x) => x !== g.id))
                      }
                    />
                    {g.nombre}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-tinta/60">No hay gremios para elegir todavía.</p>
            )}
          </fieldset>
          <Campo etiqueta="Zona de trabajo" value={e.form.zona} onChange={(ev) => e.cambiar("zona", ev.target.value)} error={e.errores.zona} />
          <Campo
            etiqueta="Cantidad de ayudantes"
            inputMode="numeric"
            value={e.form.cantidadAyudantes}
            onChange={(ev) => e.cambiar("cantidadAyudantes", ev.target.value)}
            error={e.errores.cantidadAyudantes}
          />
        </Formulario>
      ) : (
        <Datos
          filas={[
            ["Gremios", l.gremios.length ? l.gremios.map((g) => g.nombre).join(", ") : "—"],
            ["Zona de trabajo", o(l.zona)],
            ["Cantidad de ayudantes", l.cantidadAyudantes == null ? "—" : String(l.cantidadAyudantes)],
          ]}
        />
      )}
      <Editar editable={editable} e={e} />
    </Seccion>
  );
}

/** CA-5.1 y CA-5.2: historial con las definiciones de la 007; la calificación solo llega a la Arquitecta. */
export function SeccionHistorial({ l }: { l: Legajo }) {
  if (!l.historial) return null;
  const h = l.historial;
  const filas: Fila[] = [
    ["Obras", String(h.obras)],
    ["Tareas realizadas", String(h.tareasRealizadas)],
    ["Tareas con correcciones", h.pctCorrecciones == null ? "—" : `${Number(h.pctCorrecciones).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`],
    ["Días de atraso acumulados", String(h.diasAtraso)],
  ];
  if ("calificacion" in l)
    filas.push([
      "Calificación promedio",
      l.calificacion == null ? "Sin calificaciones" : `${Number(l.calificacion).toLocaleString("es-AR", { maximumFractionDigits: 1 })} de 5`,
    ]);
  return (
    <Seccion titulo="Historial" descripcion="Con las mismas cuentas que al elegir contratista para una tarea.">
      <Datos filas={filas} />
      {"calificacion" in l ? <p className="text-xs text-tinta/55">La calificación (calidad, puntualidad y limpieza) solo la ves vos.</p> : null}
    </Seccion>
  );
}
