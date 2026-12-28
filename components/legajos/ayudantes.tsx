"use client";

// Spec 010 RF-2: ayudantes del contratista, sin cuenta (CA-2.2), con su foto
// y su ART. La Arquitecta no recibe el DNI (H11). La baja revoca su
// credencial (CA-7.2) y no se deshace.
import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Legajo, LegajoCompleto } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { soloDigitos, textoVencimiento } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";
import { SubirArchivo } from "./archivo";
import { CargarDocumento } from "./documentos";
import { FotoLegajo } from "./foto";

type Ayudante = Legajo["ayudantes"][number];

export function SeccionAyudantes({
  l,
  editable,
  alCambiar,
}: {
  l: Legajo;
  editable: boolean;
  alCambiar: (l?: LegajoCompleto) => Promise<void> | void;
}) {
  const [alta, setAlta] = useState(false);
  if (l.usuario.perfil !== "CONTRATISTA") return null;
  const activos = l.ayudantes.filter((a) => a.activo);
  const deBaja = l.ayudantes.filter((a) => !a.activo);
  return (
    <Seccion titulo="Ayudantes" descripcion="No tienen cuenta: se registran acá con su ART propia.">
      {!l.ayudantes.length && !alta ? <EstadoVacio compacto titulo="Sin ayudantes" pista={editable ? "Agregá los ayudantes que trabajan con este contratista." : "Todavía no hay ayudantes cargados."} /> : null}
      <ul className="flex flex-col divide-y border-y empty:hidden">
        {activos.map((a) => (
          <FilaAyudante key={a.id} legajoId={l.id} a={a} editable={editable} alCambiar={alCambiar} />
        ))}
      </ul>
      {editable ? (
        alta ? (
          <AltaAyudante
            legajoId={l.id}
            alListo={async () => {
              setAlta(false);
              await alCambiar();
            }}
            alCancelar={() => setAlta(false)}
          />
        ) : (
          <div>
            <Boton variante="secundario" onClick={() => setAlta(true)}>
              Agregar ayudante
            </Boton>
          </div>
        )
      ) : null}
      {deBaja.length ? (
        <details>
          <summary className="etiqueta flex min-h-11 cursor-pointer items-center text-tinta/60">Dados de baja ({deBaja.length})</summary>
          <ul className="text-sm text-tinta/70">
            {deBaja.map((a) => (
              <li key={a.id} className="py-1">
                {a.nombre}
                {a.bajaEn ? ` · baja el ${diaParaMostrar(a.bajaEn.slice(0, 10))}` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Seccion>
  );
}

function FilaAyudante({
  legajoId,
  a,
  editable,
  alCambiar,
}: {
  legajoId: string;
  a: Ayudante;
  editable: boolean;
  alCambiar: (l?: LegajoCompleto) => Promise<void> | void;
}) {
  const { api } = useSesion();
  const [editando, setEditando] = useState(false);
  const [baja, setBaja] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [versionFoto, setVersionFoto] = useState(0);
  const dni = "dni" in a ? a.dni : null;

  async function accion(hacer: () => Promise<unknown>) {
    setTrabajando(true);
    setError(null);
    try {
      await hacer();
      await alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex items-start gap-3">
        <FotoLegajo origen={{ legajoId, ayudanteId: a.id }} nombre={a.nombre} tieneFoto={a.tieneFoto} version={versionFoto} className="size-14" />
        <div className="flex flex-col gap-0.5">
          <p className="font-medium">{a.nombre}</p>
          {dni ? <p className="text-sm text-tinta/70">DNI {dni}</p> : null}
          <p className={`text-sm ${a.art && !a.art.vigente ? "font-medium" : "text-tinta/70"}`}>{a.art ? `ART: ${textoVencimiento(a.art).toLowerCase()}` : "ART sin cargar"}</p>
        </div>
      </div>
      <Aviso>{error}</Aviso>
      {editable && editando && dni != null ? (
        <EditarAyudante
          legajoId={legajoId}
          a={{ ...a, dni }}
          alListo={async () => {
            setEditando(false);
            await alCambiar();
          }}
          alCancelar={() => setEditando(false)}
        />
      ) : null}
      {editable && !editando ? (
        <div className="flex flex-wrap items-start gap-3">
          <CargarDocumento legajoId={legajoId} tipo="ART" ayudanteId={a.id} alCargar={(l) => void alCambiar(l)} />
          <SubirArchivo
            etiqueta={a.tieneFoto ? "Cambiar foto" : "Subir foto"}
            destino={{ entidad: "legajo-foto", entidadId: legajoId }}
            alSubir={(fotoId) =>
              void accion(async () => {
                await pedir(api.PATCH("/legajos/{id}/ayudantes/{aid}", { params: { path: { id: legajoId, aid: a.id } }, body: { version: a.version, fotoId } }));
                setVersionFoto((v) => v + 1);
              })
            }
          />
          <Boton variante="texto" onClick={() => setEditando(true)}>
            Editar datos
          </Boton>
          {baja ? (
            <span className="flex flex-wrap items-center gap-3">
              <span className="text-sm">Se revoca su credencial y no se deshace.</span>
              <Boton
                variante="secundario"
                cargando={trabajando}
                onClick={() =>
                  void accion(() => pedir(api.POST("/legajos/{id}/ayudantes/{aid}/baja", { params: { path: { id: legajoId, aid: a.id } }, body: { version: a.version } })))
                }
              >
                Confirmar baja
              </Boton>
              <Boton variante="texto" onClick={() => setBaja(false)}>
                No
              </Boton>
            </span>
          ) : (
            <Boton variante="texto" onClick={() => setBaja(true)}>
              Dar de baja
            </Boton>
          )}
        </div>
      ) : null}
    </li>
  );
}

function AltaAyudante({ legajoId, alListo, alCancelar }: { legajoId: string; alListo: () => Promise<void>; alCancelar: () => void }) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [nombre, setNombre] = useState("");
  const [dni, setDni] = useState("");
  const [foto, setFoto] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    if (!nombre.trim() || !soloDigitos(dni)) return setError("Escribí el nombre y el DNI.");
    setGuardando(true);
    setError(null);
    try {
      await pedir(
        api.POST("/legajos/{id}/ayudantes", {
          params: { path: { id: legajoId } },
          body: { id, nombre: nombre.trim(), dni: soloDigitos(dni), ...(foto ? { fotoId: foto } : {}) },
        }),
      );
      await alListo();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={(ev) => void guardar(ev)} className="flex flex-col gap-4 border-l-2 border-salvia pl-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre y apellido" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo etiqueta="DNI" inputMode="numeric" value={dni} onChange={(e) => setDni(e.target.value)} />
      </div>
      {foto ? <p className="text-sm">Foto lista.</p> : <SubirArchivo etiqueta="Subir foto (opcional)" destino={{ entidad: "legajo-foto", entidadId: legajoId }} alSubir={(f) => setFoto(f)} />}
      <p className="text-sm text-tinta/60">La ART del ayudante se carga después de agregarlo.</p>
      <Aviso>{error}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={guardando}>
          Agregar ayudante
        </Boton>
        <Boton type="button" variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

function EditarAyudante({
  legajoId,
  a,
  alListo,
  alCancelar,
}: {
  legajoId: string;
  a: Ayudante & { dni: string };
  alListo: () => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [nombre, setNombre] = useState(a.nombre);
  const [dni, setDni] = useState(a.dni);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    if (!nombre.trim() || !soloDigitos(dni)) return setError("Escribí el nombre y el DNI.");
    setGuardando(true);
    setError(null);
    try {
      await pedir(
        api.PATCH("/legajos/{id}/ayudantes/{aid}", {
          params: { path: { id: legajoId, aid: a.id } },
          body: { version: a.version, nombre: nombre.trim(), dni: soloDigitos(dni) },
        }),
      );
      await alListo();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={(ev) => void guardar(ev)} className="flex flex-col gap-4 border-l-2 border-salvia pl-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre y apellido" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <Campo etiqueta="DNI" inputMode="numeric" value={dni} onChange={(e) => setDni(e.target.value)} />
      </div>
      <Aviso>{error}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={guardando}>
          Guardar
        </Boton>
        <Boton type="button" variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
