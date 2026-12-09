"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { nuevoId } from "@/lib/ids";
import { ErrorApi, erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { Cliente, Duplicado } from "@/lib/api/tipos";
import { accionDuplicado, avisoDuplicados, telefonoParaMostrar } from "@/lib/clientes";
import type { TipoDocumento } from "@/lib/fiscales";
import { useSesion } from "@/lib/sesion/sesion";

type Datos = {
  tipo: "PERSONA" | "EMPRESA";
  nombre: string;
  apellido: string;
  razonSocial: string;
  tipoDocumento: TipoDocumento;
  documento: string;
  condicionIva: "" | NonNullable<Cliente["condicionIva"]>;
  email: string;
  telefono: string;
  comoConocio: string;
  canalPreferido: string;
  horarioContacto: string;
};

const vacio: Datos = {
  tipo: "PERSONA",
  nombre: "",
  apellido: "",
  razonSocial: "",
  tipoDocumento: "DNI",
  documento: "",
  condicionIva: "",
  email: "",
  telefono: "",
  comoConocio: "",
  canalPreferido: "",
  horarioContacto: "",
};

const desdeCliente = (c: Cliente): Datos => ({
  tipo: c.tipo,
  nombre: c.nombre,
  apellido: c.apellido,
  razonSocial: c.razonSocial ?? "",
  tipoDocumento: c.tipoDocumento ?? "DNI",
  documento: c.documento ?? "",
  condicionIva: c.condicionIva ?? "",
  email: c.email ?? "",
  telefono: c.telefono ? telefonoParaMostrar(c.telefono) : "",
  comoConocio: c.comoConocio ?? "",
  canalPreferido: c.canalPreferido ?? "",
  horarioContacto: c.horarioContacto ?? "",
});

// Los mismos que el registro de la 001 (CA-2.3).
const TIPOS_DOCUMENTO = [
  { valor: "DNI", texto: "DNI" },
  { valor: "CUIT", texto: "CUIT / CUIL" },
];

const CONDICIONES_IVA = [
  { valor: "", texto: "Sin cargar" },
  { valor: "CONSUMIDOR_FINAL", texto: "Consumidor final" },
  { valor: "MONOTRIBUTO", texto: "Monotributo" },
  { valor: "RESPONSABLE_INSCRIPTO", texto: "Responsable inscripto" },
  { valor: "EXENTO", texto: "Exento" },
];

/** Vacío → null: así la edición borra el dato. */
const oNull = (v: string) => (v.trim() ? v.trim() : null);

/**
 * Alta (CA-1.1) y edición (CA-2.2) de la ficha. Avisa duplicados al salir del
 * email o el teléfono (CA-1.2); si igual choca, ofrece abrir la ficha existente.
 * Si la coincidente está inactiva, ofrece reactivarla en lugar de crear otra (H1).
 */
export function FormularioCliente({
  cliente,
  alGuardar,
  alCancelar,
}: {
  cliente?: Cliente;
  alGuardar: (c: Cliente) => void;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [datos, setDatos] = useState<Datos>(cliente ? desdeCliente(cliente) : vacio);
  const [duplicados, setDuplicados] = useState<Duplicado[]>([]);
  const [existente, setExistente] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [reactivando, setReactivando] = useState<string | null>(null);
  // Constitución VI: el id del alta lo genera el cliente, una vez por formulario;
  // los reintentos lo repiten y el backend devuelve la ficha ya creada (T033).
  const [id] = useState(nuevoId);
  const router = useRouter();

  const cambiar = (campo: keyof Datos) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setDatos((d) => ({ ...d, [campo]: e.target.value }));

  async function revisarDuplicados() {
    const email = datos.email.trim() || undefined;
    const telefono = datos.telefono.trim() || undefined;
    if (!email && !telefono) return setDuplicados([]);
    try {
      const r = await pedir<{ duplicados: Duplicado[] }>(api.GET("/clientes/duplicados", { params: { query: { email, telefono } } }));
      setDuplicados(r.duplicados.filter((d) => d.id !== cliente?.id));
    } catch {
      // El aviso es una ayuda: si falla, el alta igual valida en el servidor.
    }
  }

  async function reactivar(d: Duplicado) {
    setError(null);
    setReactivando(d.id);
    try {
      await pedir<Cliente>(api.POST("/clientes/{id}/reactivar", { params: { path: { id: d.id } } }));
      router.push(`/clientes/${d.id}`);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setReactivando(null);
    }
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrores({});
    setExistente(null);
    setCargando(true);
    const cuerpo = {
      tipo: datos.tipo,
      nombre: datos.nombre.trim(),
      apellido: datos.apellido.trim(),
      razonSocial: datos.tipo === "EMPRESA" ? oNull(datos.razonSocial) : null,
      // CA-1.3: el tipo va con el número; el backend valida DNI y CUIT como en la 001.
      tipoDocumento: datos.documento.trim() ? datos.tipoDocumento : null,
      documento: oNull(datos.documento),
      condicionIva: datos.condicionIva || null,
      email: oNull(datos.email),
      telefono: oNull(datos.telefono),
      comoConocio: oNull(datos.comoConocio),
      canalPreferido: oNull(datos.canalPreferido),
      horarioContacto: oNull(datos.horarioContacto),
    };
    try {
      const guardado = cliente
        ? await pedir<Cliente>(api.PATCH("/clientes/{id}", { params: { path: { id: cliente.id } }, body: cuerpo }))
        : await pedir<Cliente>(api.POST("/clientes", { body: { id, ...cuerpo } }));
      alGuardar(guardado);
    } catch (e) {
      setErrores(erroresPorCampo(e));
      if (e instanceof ErrorApi && e.codigo === "CLIENTE_DUPLICADO") setExistente(String(e.problema.clienteId ?? ""));
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  const aviso = avisoDuplicados(duplicados);
  return (
    <form
      aria-label={cliente ? "Editar cliente" : "Nuevo cliente"}
      onSubmit={enviar}
      noValidate
      className="flex flex-col gap-5 border border-tinta/10 p-4 sm:p-6"
    >
      <h2 className="text-2xl">{cliente ? "Editar datos" : "Nuevo cliente"}</h2>
      <Selector
        etiqueta="Tipo"
        opciones={[
          { valor: "PERSONA", texto: "Persona" },
          { valor: "EMPRESA", texto: "Empresa" },
        ]}
        value={datos.tipo}
        onChange={cambiar("tipo")}
      />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Campo etiqueta="Nombre" value={datos.nombre} onChange={cambiar("nombre")} error={errores.nombre} required />
        <Campo etiqueta="Apellido" value={datos.apellido} onChange={cambiar("apellido")} error={errores.apellido} required />
      </div>
      {datos.tipo === "EMPRESA" ? (
        <Campo etiqueta="Razón social" value={datos.razonSocial} onChange={cambiar("razonSocial")} error={errores.razonSocial} />
      ) : null}
      <div className="grid grid-cols-[7rem_1fr] gap-4">
        <Selector etiqueta="Documento" opciones={TIPOS_DOCUMENTO} value={datos.tipoDocumento} onChange={cambiar("tipoDocumento")} />
        <Campo
          etiqueta={datos.tipoDocumento === "DNI" ? "Número de DNI" : "Número de CUIT / CUIL"}
          inputMode="numeric"
          ayuda="Opcional."
          value={datos.documento}
          onChange={cambiar("documento")}
          error={errores.documento ?? errores.tipoDocumento}
        />
      </div>
      <Selector etiqueta="Condición frente al IVA" opciones={CONDICIONES_IVA} value={datos.condicionIva} onChange={cambiar("condicionIva")} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Campo
          etiqueta="Email"
          type="email"
          ayuda="Email o teléfono: al menos uno."
          value={datos.email}
          onChange={cambiar("email")}
          onBlur={() => void revisarDuplicados()}
          error={errores.email}
        />
        <Campo
          etiqueta="Teléfono"
          type="tel"
          ayuda="Ej.: 11 5555-4444"
          value={datos.telefono}
          onChange={cambiar("telefono")}
          onBlur={() => void revisarDuplicados()}
          error={errores.telefono}
        />
      </div>
      {aviso ? (
        <div role="status" className="border-l-2 border-salvia bg-salvia/10 px-4 py-3 text-sm">
          {aviso}{" "}
          {duplicados.map((d) =>
            accionDuplicado(d) === "reactivar" ? (
              <Boton
                key={d.id}
                type="button"
                variante="texto"
                className="mr-3"
                cargando={reactivando === d.id}
                onClick={() => void reactivar(d)}
              >
                Reactivar {d.nombre} {d.apellido}
              </Boton>
            ) : (
              <Link key={d.id} href={`/clientes/${d.id}`} className="mr-3 underline underline-offset-4">
                Abrir {d.nombre} {d.apellido}
              </Link>
            ),
          )}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Campo etiqueta="Cómo nos conoció" value={datos.comoConocio} onChange={cambiar("comoConocio")} />
        <Campo etiqueta="Canal preferido" placeholder="WhatsApp, email…" value={datos.canalPreferido} onChange={cambiar("canalPreferido")} />
        <Campo etiqueta="Horario de contacto" value={datos.horarioContacto} onChange={cambiar("horarioContacto")} />
      </div>
      {error ? (
        <Aviso>
          {error}
          {existente ? (
            <>
              {" "}
              <Link href={`/clientes/${existente}`} className="underline">
                Abrir la ficha existente
              </Link>
            </>
          ) : null}
        </Aviso>
      ) : null}
      <div className="flex flex-wrap gap-4">
        <Boton type="submit" cargando={cargando}>
          {cliente ? "Guardar" : "Crear cliente"}
        </Boton>
        <Boton type="button" variante="secundario" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
