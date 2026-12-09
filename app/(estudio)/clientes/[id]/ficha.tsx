"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { Seccion } from "@/components/ui/seccion";
import { claveDia, NOMBRE_MOTIVO } from "@/lib/agenda";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Cliente, EventoLineaDeTiempo, FichaCliente } from "@/lib/api/tipos";
import { accionesDeEstado, NOMBRE_ESTADO_CLIENTE, nombreCliente, telefonoParaMostrar } from "@/lib/clientes";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";
import { vacioLineaDeTiempo } from "@/lib/vacios";
import { FormularioCliente } from "../formulario-cliente";
import { ContactosAdicionales, ContactosExternos } from "./contactos";

const NOMBRE_IVA: Record<string, string> = {
  CONSUMIDOR_FINAL: "Consumidor final",
  MONOTRIBUTO: "Monotributo",
  RESPONSABLE_INSCRIPTO: "Responsable inscripto",
  EXENTO: "Exento",
};

const NOMBRE_EVENTO: Record<EventoLineaDeTiempo["tipo"], string> = {
  CITA: "Cita",
  RELEVAMIENTO: "Relevamiento",
  PRESUPUESTO: "Presupuesto",
  OBRA: "Obra",
};

function enlaceEvento(e: EventoLineaDeTiempo): string | null {
  if (e.tipo === "RELEVAMIENTO") return `/relevamientos/${e.id}`;
  if (e.tipo === "PRESUPUESTO") return `/presupuestos/${e.id}`;
  if (e.tipo === "CITA") return `/agenda?vista=dia&fecha=${claveDia(new Date(e.fecha))}`;
  return null;
}

/** RF-2: ficha con datos, estado, línea de tiempo y contactos. Administración ve solo los datos. */
export function FichaDeCliente() {
  const { id } = useParams<{ id: string }>();
  const { api, usuario } = useSesion();
  const esArquitecta = usuario?.perfil === "ARQUITECTA";
  const cargar = useCallback(() => pedir<FichaCliente>(api.GET("/clientes/{id}", { params: { path: { id } } })), [api, id]);
  const { datos: ficha, setDatos, error, recargar } = useCarga(cargar);
  const [editando, setEditando] = useState(false);
  const [inactivando, setInactivando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  if (error) return <Aviso>{error}</Aviso>;
  if (!ficha)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  async function reactivar() {
    setErrorAccion(null);
    try {
      const c = await pedir<Cliente>(api.POST("/clientes/{id}/reactivar", { params: { path: { id } } }));
      setDatos((f) => (f ? { ...f, ...c } : f));
      setAviso(`Reactivamos la ficha: queda ${NOMBRE_ESTADO_CLIENTE[c.estado]}.`);
    } catch (e) {
      setErrorAccion(mensajeDeError(e));
    }
  }

  const datosFicha: [string, string][] = [
    ["Email", ficha.email ?? "—"],
    ["Teléfono", telefonoParaMostrar(ficha.telefono)],
    ["Documento", ficha.documento ? `${ficha.tipoDocumento ?? ""} ${ficha.documento}`.trim() : "—"],
    ["Condición frente al IVA", ficha.condicionIva ? NOMBRE_IVA[ficha.condicionIva] : "—"],
    ["Cómo nos conoció", ficha.comoConocio ?? "—"],
    ["Canal preferido", ficha.canalPreferido ?? "—"],
    ["Horario de contacto", ficha.horarioContacto ?? "—"],
    ["Cuenta en Innovarq", ficha.tieneCuenta ? "Sí" : "Todavía no"],
  ];

  return (
    <div className="flex flex-col gap-2">
      <Link href="/clientes" className="etiqueta text-tinta/55 hover:text-tinta">
        ← Clientes
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4 pb-4">
        <div>
          <h1 className="text-4xl">{nombreCliente(ficha)}</h1>
          <p data-testid="estado-cliente" className="etiqueta mt-2 text-tinta/55">
            {NOMBRE_ESTADO_CLIENTE[ficha.estado]}
            {ficha.estado === "INACTIVO" && ficha.motivoInactivacion ? ` · ${ficha.motivoInactivacion}` : ""}
          </p>
        </div>
        {esArquitecta ? (
          <div className="flex flex-wrap gap-3">
            {ficha.estado !== "INACTIVO" ? (
              <>
                <Link href={`/agenda?cliente=${ficha.id}`} className="etiqueta inline-flex min-h-11 items-center bg-tinta px-5 py-3 text-marfil hover:bg-salvia">
                  Agendar cita
                </Link>
                <Link href={`/relevamientos/nuevo?cliente=${ficha.id}`} className="etiqueta inline-flex min-h-11 items-center border border-tinta px-5 py-3 hover:border-salvia hover:text-salvia">
                  Nuevo relevamiento
                </Link>
                <Link href={`/presupuestos/nuevo?cliente=${ficha.id}`} className="etiqueta inline-flex min-h-11 items-center border border-tinta px-5 py-3 hover:border-salvia hover:text-salvia">
                  Nuevo presupuesto
                </Link>
              </>
            ) : null}
            <Boton variante="texto" onClick={() => setEditando(true)}>
              Editar
            </Boton>
            {accionesDeEstado(ficha.estado).includes("inactivar") ? (
              <Boton variante="texto" onClick={() => setInactivando(true)}>
                Inactivar
              </Boton>
            ) : (
              <Boton variante="texto" onClick={() => void reactivar()}>
                Reactivar
              </Boton>
            )}
          </div>
        ) : null}
      </header>

      <Aviso tipo="exito">{aviso}</Aviso>
      <Aviso>{errorAccion}</Aviso>

      {inactivando ? (
        <Inactivar
          clienteId={ficha.id}
          alListo={(c) => {
            setInactivando(false);
            setDatos((f) => (f ? { ...f, ...c } : f));
            setAviso("La ficha quedó inactiva. Podés reactivarla cuando quieras.");
          }}
          alCancelar={() => setInactivando(false)}
        />
      ) : null}

      {editando ? (
        <FormularioCliente
          cliente={ficha}
          alGuardar={(c) => {
            setEditando(false);
            setDatos((f) => (f ? { ...f, ...c } : f));
            setAviso("Guardamos los cambios.");
          }}
          alCancelar={() => setEditando(false)}
        />
      ) : (
        <Seccion titulo="Datos">
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
            {datosFicha.map(([k, v]) => (
              <div key={k}>
                <dt className="etiqueta text-tinta/55">{k}</dt>
                <dd className="mt-1">{v}</dd>
              </div>
            ))}
          </dl>
        </Seccion>
      )}

      {esArquitecta ? <LineaDeTiempo clienteId={ficha.id} /> : null}
      {ficha.contactosAdicionales ? (
        esArquitecta ? (
          <ContactosAdicionales clienteId={ficha.id} estadoCliente={ficha.estado} contactos={ficha.contactosAdicionales} alCambiar={() => void recargar()} />
        ) : null
      ) : null}
      {esArquitecta ? <ContactosExternos clienteId={ficha.id} inactivo={ficha.estado === "INACTIVO"} /> : null}
    </div>
  );
}

function Inactivar({ clienteId, alListo, alCancelar }: { clienteId: string; alListo: (c: Cliente) => void; alCancelar: () => void }) {
  const { api } = useSesion();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setCargando(true);
    try {
      alListo(
        await pedir<Cliente>(
          api.POST("/clientes/{id}/inactivar", { params: { path: { id: clienteId } }, body: { motivo: motivo.trim() || undefined } }),
        ),
      );
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }
  return (
    <form aria-label="Inactivar cliente" onSubmit={enviar} className="flex flex-col gap-4 border border-tinta/10 p-4">
      <Campo etiqueta="Motivo (opcional)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      <Aviso>{error}</Aviso>
      <div className="flex gap-4">
        <Boton type="submit" cargando={cargando}>
          Inactivar
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}

/** CA-2.3: citas, relevamientos, presupuestos y obras, del más nuevo al más viejo. */
function LineaDeTiempo({ clienteId }: { clienteId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<{ eventos: EventoLineaDeTiempo[] }>(api.GET("/clientes/{id}/linea-de-tiempo", { params: { path: { id: clienteId } } })),
    [api, clienteId],
  );
  const { datos, error } = useCarga(cargar);
  return (
    <Seccion titulo="Línea de tiempo">
      <Aviso>{error}</Aviso>
      {datos && datos.eventos.length === 0 ? (
        <EstadoVacio compacto titulo={vacioLineaDeTiempo().titulo} pista={vacioLineaDeTiempo().pista} />
      ) : null}
      {datos && datos.eventos.length > 0 ? (
        <ol aria-label="Línea de tiempo" className="flex flex-col gap-3 border-l border-tinta/15 pl-5">
          {datos.eventos.map((e) => {
            const href = enlaceEvento(e);
            const titulo = e.tipo === "CITA" && e.titulo in NOMBRE_MOTIVO ? NOMBRE_MOTIVO[e.titulo as keyof typeof NOMBRE_MOTIVO] : e.titulo;
            const contenido = (
              <>
                <span className="etiqueta text-tinta/55">
                  {NOMBRE_EVENTO[e.tipo]} · {fechaHora(e.fecha)}
                  {e.estado ? ` · ${e.estado.toLowerCase()}` : ""}
                </span>
                <span className="block">{titulo}</span>
              </>
            );
            return (
              <li key={`${e.tipo}-${e.id}`}>
                {href ? (
                  <Link href={href} className="block hover:text-salvia">
                    {contenido}
                  </Link>
                ) : (
                  contenido
                )}
              </li>
            );
          })}
        </ol>
      ) : null}
    </Seccion>
  );
}
