"use client";

import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { ContactoAdicional, ContactoExterno, EstadoCliente, FichaCliente } from "@/lib/api/tipos";
import { NOMBRE_RELACION, RELACIONES } from "@/lib/clientes";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_ESTADO } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Adicional = NonNullable<FichaCliente["contactosAdicionales"]>[number];
const PERMISOS = [
  { valor: "SOLO_LECTURA", texto: "Solo lectura" },
  { valor: "COMPLETO", texto: "Completo" },
];

/**
 * RF-3: personas con cuenta propia que siguen la obra del cliente. Solo se
 * agregan a un cliente Activo (CA-3.4); los existentes se siguen gestionando.
 */
export function ContactosAdicionales({
  clienteId,
  estadoCliente,
  contactos,
  alCambiar,
}: {
  clienteId: string;
  estadoCliente: EstadoCliente;
  contactos: Adicional[];
  alCambiar: () => void;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState({ nombre: "", apellido: "", email: "", relacion: "PAREJA", permiso: "SOLO_LECTURA" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function invitar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrores({});
    setCargando(true);
    try {
      const c = await pedir<ContactoAdicional>(
        api.POST("/clientes/{id}/contactos-adicionales", {
          params: { path: { id: clienteId } },
          body: { ...datos, relacion: datos.relacion as "PAREJA", permiso: datos.permiso as "SOLO_LECTURA" },
        }),
      );
      setAbierto(false);
      setDatos({ nombre: "", apellido: "", email: "", relacion: "PAREJA", permiso: "SOLO_LECTURA" });
      setAviso(`Invitamos a ${c.nombre} ${c.apellido}: le llega un email para activar su cuenta.`);
      alCambiar();
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  async function cambiarPermiso(c: Adicional, permiso: string) {
    setError(null);
    try {
      await pedir(api.PATCH("/contactos-adicionales/{id}", { params: { path: { id: c.id } }, body: { permiso: permiso as "COMPLETO" } }));
      setAviso(`Cambiamos el permiso de ${c.nombre} ${c.apellido}.`);
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  async function revocar(c: Adicional) {
    if (!window.confirm(`Revocar el acceso de ${c.nombre} ${c.apellido}. Se cierran sus sesiones.`)) return;
    setError(null);
    try {
      await pedir(api.DELETE("/contactos-adicionales/{id}", { params: { path: { id: c.id } } }));
      setAviso(`Revocamos el acceso de ${c.nombre} ${c.apellido}.`);
      alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <Seccion titulo="Contactos adicionales" descripcion="Pareja, socios o administración del edificio, con su propia cuenta.">
      <Aviso tipo="exito">{aviso}</Aviso>
      <Aviso>{error}</Aviso>
      {contactos.length === 0 ? (
        <p className="text-sm text-tinta/55">Sin contactos adicionales.</p>
      ) : (
        <ul aria-label="Contactos adicionales" className="divide-y border-y">
          {contactos.map((c) => (
            <li key={c.id} className="flex flex-wrap items-end justify-between gap-4 py-3">
              <div>
                <p>
                  {c.nombre} {c.apellido}
                </p>
                <p className="text-xs text-tinta/55">
                  {c.relacion ? NOMBRE_RELACION[c.relacion] ?? c.relacion : "—"} · {NOMBRE_ESTADO[c.estado]}
                </p>
              </div>
              <div className="flex items-end gap-4">
                <Selector
                  etiqueta={`Permiso de ${c.nombre}`}
                  opciones={PERMISOS}
                  value={c.permiso}
                  onChange={(e) => void cambiarPermiso(c, e.target.value)}
                />
                <Boton variante="texto" onClick={() => void revocar(c)}>
                  Revocar
                </Boton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {estadoCliente !== "ACTIVO" ? (
        <p className="text-sm text-tinta/55">Se pueden agregar cuando el cliente tenga su cuenta activa.</p>
      ) : abierto ? (
        <form aria-label="Invitar contacto adicional" onSubmit={invitar} noValidate className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombre" value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} error={errores.nombre} />
            <Campo etiqueta="Apellido" value={datos.apellido} onChange={(e) => setDatos({ ...datos, apellido: e.target.value })} error={errores.apellido} />
          </div>
          <Campo etiqueta="Email" type="email" value={datos.email} onChange={(e) => setDatos({ ...datos, email: e.target.value })} error={errores.email} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Selector etiqueta="Relación" opciones={[...RELACIONES]} value={datos.relacion} onChange={(e) => setDatos({ ...datos, relacion: e.target.value })} />
            <Selector etiqueta="Permiso" opciones={PERMISOS} value={datos.permiso} onChange={(e) => setDatos({ ...datos, permiso: e.target.value })} />
          </div>
          <div className="flex gap-4">
            <Boton type="submit" cargando={cargando}>
              Invitar
            </Boton>
            <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>
              Cancelar
            </Boton>
          </div>
        </form>
      ) : (
        <Boton variante="secundario" className="self-start" onClick={() => setAbierto(true)}>
          Agregar contacto adicional
        </Boton>
      )}
    </Seccion>
  );
}

/** RF-6: contactos sin usuario (encargado, administración, vecinos, proveedores). */
export function ContactosExternos({ clienteId, inactivo = false }: { clienteId: string; inactivo?: boolean }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<{ items: ContactoExterno[] }>(api.GET("/contactos-externos", { params: { query: { clienteId } } })),
    [api, clienteId],
  );
  const { datos: lista, error: errorCarga, recargar } = useCarga(cargar);
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState({ nombre: "", rol: "", telefono: "", email: "", notas: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrores({});
    setCargando(true);
    const opcional = (v: string) => v.trim() || undefined;
    try {
      await pedir(
        api.POST("/contactos-externos", {
          body: {
            clienteId,
            nombre: datos.nombre.trim(),
            rol: opcional(datos.rol),
            telefono: opcional(datos.telefono),
            email: opcional(datos.email),
            notas: opcional(datos.notas),
          },
        }),
      );
      setAbierto(false);
      setDatos({ nombre: "", rol: "", telefono: "", email: "", notas: "" });
      void recargar();
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Seccion titulo="Contactos externos" descripcion="Sin usuario: encargado, administración del edificio, vecinos o proveedores.">
      <Aviso>{errorCarga ?? error}</Aviso>
      {lista && lista.items.length > 0 ? (
        <ul aria-label="Contactos externos" className="divide-y border-y">
          {lista.items.map((c) => (
            <li key={c.id} className="py-3">
              <p>
                {c.nombre}
                {c.rol ? <span className="text-tinta/55"> · {c.rol}</span> : null}
              </p>
              <p className="text-xs text-tinta/55">{[c.telefono, c.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}</p>
              {c.notas ? <p className="mt-1 text-sm text-tinta/70">{c.notas}</p> : null}
            </li>
          ))}
        </ul>
      ) : lista ? (
        <p className="text-sm text-tinta/55">Sin contactos externos.</p>
      ) : null}
      {abierto ? (
        <form aria-label="Nuevo contacto externo" onSubmit={guardar} noValidate className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo etiqueta="Nombre" value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} error={errores.nombre} />
            <Campo etiqueta="Rol" placeholder="Encargado, vecino…" value={datos.rol} onChange={(e) => setDatos({ ...datos, rol: e.target.value })} />
            <Campo etiqueta="Teléfono" type="tel" value={datos.telefono} onChange={(e) => setDatos({ ...datos, telefono: e.target.value })} error={errores.telefono} />
            <Campo etiqueta="Email" type="email" value={datos.email} onChange={(e) => setDatos({ ...datos, email: e.target.value })} error={errores.email} />
          </div>
          <AreaTexto etiqueta="Notas" value={datos.notas} onChange={(e) => setDatos({ ...datos, notas: e.target.value })} />
          <div className="flex gap-4">
            <Boton type="submit" cargando={cargando}>
              Guardar contacto
            </Boton>
            <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>
              Cancelar
            </Boton>
          </div>
        </form>
      ) : inactivo ? (
        <p className="text-sm text-tinta/55">Reactivá la ficha para agregar contactos externos.</p>
      ) : (
        <Boton variante="secundario" className="self-start" onClick={() => setAbierto(true)}>
          Agregar contacto externo
        </Boton>
      )}
    </Seccion>
  );
}
