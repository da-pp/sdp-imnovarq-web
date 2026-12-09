"use client";

import Link from "next/link";
import { SelectorCliente } from "@/app/(estudio)/agenda/selector-cliente";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo } from "@/components/ui/campo";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { EnvioPresupuesto, Presupuesto } from "@/lib/api/tipos";
import { admiteVersionNueva, esAnulable, omitidoEnPlantilla, vigenciaEnTexto } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useEditor } from "./contexto";
import { Versiones } from "./versiones";

/** VARIABLES_SIN_VALOR trae cuáles faltan: se nombran. */
function mensajeDeEnvio(e: unknown): string {
  if (e instanceof ErrorApi && e.codigo === "VARIABLES_SIN_VALOR" && Array.isArray(e.problema.variables))
    return `Faltan valores para ${(e.problema.variables as string[]).map((v) => `{${v}}`).join(", ")}: completalos en Datos generales.`;
  return mensajeDeError(e);
}

/** RF-12, RF-13, RF-11, RF-17 y RF-18: envío, seguimiento y acciones según el estado. */
export function Seguimiento() {
  const { api } = useSesion();
  const router = useRouter();
  const { p, recargar } = useEditor();
  const [error, setError] = useState<string | null>(null);
  const [envio, setEnvio] = useState<EnvioPresupuesto | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [panel, setPanel] = useState<"anular" | "plantilla" | "versiones" | "duplicar" | null>(null);

  async function accion(nombre: string, f: () => Promise<void>) {
    setOcupado(nombre);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(nombre === "enviar" ? mensajeDeEnvio(e) : mensajeDeError(e));
    } finally {
      setOcupado(null);
    }
  }

  const enviar = () =>
    accion("enviar", async () => {
      setEnvio(await pedir<EnvioPresupuesto>(api.POST("/presupuestos/{id}/enviar", { params: { path: { id: p.id } } })));
      await recargar();
    });
  const irA = (nombre: string, llamada: () => Promise<Presupuesto>) =>
    accion(nombre, async () => {
      const nuevo = await llamada();
      router.push(`/presupuestos/${nuevo.id}`);
    });

  const pendientesVencidas = p.partidas.some((x) => x.estado === "PENDIENTE" && x.venceEn && new Date(x.venceEn) <= new Date());
  const regenerable = !p.versionSiguienteId && (p.estado === "VENCIDO" || (p.estado === "ACEPTADO" && pendientesVencidas));
  const link = envio?.link ?? p.link;

  return (
    <section aria-label="Seguimiento" className="flex flex-col gap-4 border-y py-5">
      {p.estado !== "BORRADOR" ? (
        <dl className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="etiqueta text-tinta/55">Enviado</dt>
            <dd>{fechaHora(p.enviadoEn)}</dd>
          </div>
          <div>
            <dt className="etiqueta text-tinta/55">Vigencia</dt>
            <dd>
              {p.estado === "ENVIADO" || p.estado === "VISTO" ? `${vigenciaEnTexto(p.diasRestantes)} · ` : ""}vence {fechaHora(p.venceEn)}
            </dd>
          </div>
          <div>
            <dt className="etiqueta text-tinta/55">Aperturas</dt>
            <dd>
              {p.aperturas?.cantidad
                ? `${p.aperturas.cantidad} · primera ${fechaHora(p.aperturas.primera)} · última ${fechaHora(p.aperturas.ultima)}`
                : "Todavía no lo abrió"}
            </dd>
          </div>
          {p.estado === "ANULADO" ? (
            <div>
              <dt className="etiqueta text-tinta/55">Motivo de la anulación</dt>
              <dd>{p.motivoAnulacion}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {envio ? (
        <Aviso tipo="exito">
          Enviado. {envio.emailEnviado ? "El cliente recibió el link por email." : "El cliente no tiene email: mandale el link."}
        </Aviso>
      ) : null}

      {link && p.estado !== "ANULADO" ? (
        <div className="flex flex-wrap items-center gap-3">
          <code className="max-w-full truncate border px-2 py-1 text-xs" data-testid="link-publico">
            {link}
          </code>
          <Boton variante="texto" onClick={() => void navigator.clipboard?.writeText(link)}>
            Copiar link
          </Boton>
          <a
            className="etiqueta inline-flex min-h-11 items-center text-tinta/70 underline underline-offset-4 hover:text-salvia"
            href={`https://wa.me/?text=${encodeURIComponent(`Te paso el presupuesto ${p.codigo}: ${link}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {p.estado === "ACEPTADO" ? (
          <Link href={`/presupuestos/${p.id}/pagos`} className="etiqueta inline-flex min-h-11 items-center border border-tinta px-6 py-3 hover:border-salvia hover:text-salvia">
            Pagos y plan en curso
          </Link>
        ) : null}
        {p.estado === "BORRADOR" ? (
          <Boton cargando={ocupado === "enviar"} onClick={() => void enviar()}>
            Enviar al cliente
          </Boton>
        ) : (
          <Boton
            variante="secundario"
            onClick={() =>
              void accion("pdf", async () => {
                const ventana = window.open("", "_blank");
                const r = await api.GET("/presupuestos/{id}/pdf", { params: { path: { id: p.id } }, parseAs: "blob" });
                if (!r.response.ok || !(r.data instanceof Blob)) {
                  ventana?.close();
                  throw new ErrorApi({ status: r.response.status, codigo: "NO_ENCONTRADO" });
                }
                const url = URL.createObjectURL(r.data);
                if (ventana) ventana.location.href = url;
                setTimeout(() => URL.revokeObjectURL(url), 60_000);
              })
            }
          >
            Ver PDF
          </Boton>
        )}
        {admiteVersionNueva(p.estado) && !p.versionSiguienteId ? (
          <Boton
            variante="secundario"
            cargando={ocupado === "version"}
            onClick={() => void irA("version", () => pedir(api.POST("/presupuestos/{id}/nueva-version", { params: { path: { id: p.id } } })))}
          >
            Nueva versión
          </Boton>
        ) : null}
        {regenerable ? (
          <Boton
            variante="secundario"
            cargando={ocupado === "regenerar"}
            onClick={() => void irA("regenerar", () => pedir(api.POST("/presupuestos/{id}/regenerar", { params: { path: { id: p.id } } })))}
          >
            Regenerar a precios actuales
          </Boton>
        ) : null}
        <Boton variante="secundario" onClick={() => setPanel(panel === "duplicar" ? null : "duplicar")}>
          Duplicar
        </Boton>
        <Boton variante="texto" onClick={() => setPanel(panel === "plantilla" ? null : "plantilla")}>
          Guardar como plantilla
        </Boton>
        <Boton variante="texto" onClick={() => setPanel(panel === "versiones" ? null : "versiones")}>
          Versiones
        </Boton>
        {esAnulable(p.estado) ? (
          <Boton variante="texto" onClick={() => setPanel(panel === "anular" ? null : "anular")}>
            Anular
          </Boton>
        ) : null}
      </div>

      {p.versionSiguienteId ? (
        <p className="text-sm">
          Hay una versión más nueva:{" "}
          <Link href={`/presupuestos/${p.versionSiguienteId}`} className="underline underline-offset-4 hover:text-salvia">
            abrirla
          </Link>
          .
        </p>
      ) : null}
      {p.versionAnteriorId ? (
        <p className="text-sm text-tinta/60">
          <Link href={`/presupuestos/${p.versionAnteriorId}`} className="underline underline-offset-4 hover:text-salvia">
            Versión anterior
          </Link>
        </p>
      ) : null}

      <Aviso>{error}</Aviso>
      {panel === "duplicar" ? (
        <Duplicar
          ocupado={ocupado === "duplicar"}
          alCerrar={() => setPanel(null)}
          alDuplicar={(clienteId) =>
            void irA("duplicar", () =>
              pedir(api.POST("/presupuestos/{id}/duplicar", { params: { path: { id: p.id } }, body: clienteId ? { clienteId } : {} })),
            )
          }
        />
      ) : null}
      {panel === "anular" ? <Anular alCerrar={() => setPanel(null)} /> : null}
      {panel === "plantilla" ? <ComoPlantilla alCerrar={() => setPanel(null)} /> : null}
      {panel === "versiones" ? <Versiones /> : null}
    </section>
  );
}

/** CA-11.1: copia en Borrador para el mismo cliente o para otro. */
function Duplicar({ ocupado, alCerrar, alDuplicar }: { ocupado: boolean; alCerrar: () => void; alDuplicar: (clienteId?: string) => void }) {
  const [cliente, setCliente] = useState<{ id: string; nombre: string } | null>(null);
  return (
    <form
      aria-label="Duplicar el presupuesto"
      className="flex max-w-xl flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        alDuplicar(cliente?.id);
      }}
    >
      <SelectorCliente valor={cliente} alElegir={setCliente} />
      <p className="text-sm text-tinta/60">{cliente ? `La copia queda para ${cliente.nombre}.` : "Sin elegir, la copia queda para el mismo cliente."}</p>
      <div className="flex gap-3">
        <Boton type="submit" cargando={ocupado}>
          Duplicar
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCerrar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

/** CA-18.1: con motivo obligatorio. */
function Anular({ alCerrar }: { alCerrar: () => void }) {
  const { api } = useSesion();
  const { p, ejecutar } = useEditor();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    const r = await ejecutar(() => pedir(api.POST("/presupuestos/{id}/anular", { params: { path: { id: p.id } }, body: { motivo: motivo.trim() } })));
    setOcupado(false);
    setError(r);
    if (!r) alCerrar();
  }

  return (
    <form onSubmit={enviar} className="flex max-w-xl flex-col gap-3" aria-label="Anular el presupuesto">
      <AreaTexto etiqueta="Motivo" value={motivo} maxLength={1000} required onChange={(e) => setMotivo(e.target.value)} />
      <p className="text-sm text-tinta/60">El link deja de permitir aceptar. No se puede deshacer.</p>
      <Aviso>{error}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={ocupado} disabled={!motivo.trim()}>
          Anular
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCerrar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

/** CA-3.1: el presupuesto como base de una plantilla nueva. */
function ComoPlantilla({ alCerrar }: { alCerrar: () => void }) {
  const { api } = useSesion();
  const { p } = useEditor();
  const [nombre, setNombre] = useState(p.objeto);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const omitido = omitidoEnPlantilla(p);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    try {
      await pedir(api.POST("/presupuestos/{id}/guardar-como-plantilla", { params: { path: { id: p.id } }, body: { nombre: nombre.trim() } }));
      setHecho(true);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  if (hecho)
    return (
      <Aviso tipo="exito">
        Plantilla guardada. <Link href="/catalogo/plantillas" className="underline underline-offset-4">Ver plantillas</Link>
      </Aviso>
    );
  return (
    <form onSubmit={enviar} className="flex max-w-xl flex-wrap items-end gap-3" aria-label="Guardar como plantilla">
      <Campo etiqueta="Nombre de la plantilla" value={nombre} maxLength={200} required onChange={(e) => setNombre(e.target.value)} />
      {omitido ? (
        <p role="note" className="w-full text-sm text-tinta/70">
          {omitido}
        </p>
      ) : null}
      <Boton type="submit" cargando={ocupado}>
        Guardar
      </Boton>
      <Boton type="button" variante="secundario" onClick={alCerrar}>
        Cancelar
      </Boton>
      <Aviso>{error}</Aviso>
    </form>
  );
}
