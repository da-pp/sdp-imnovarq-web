"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { nuevoId } from "@/lib/ids";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { FichaCliente, Relevamiento, TipoInmueble } from "@/lib/api/tipos";
import { nombreCliente } from "@/lib/clientes";
import { NOMBRE_INMUEBLE } from "@/lib/relevamientos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

const INMUEBLES = [{ valor: "", texto: "Elegí" }, ...Object.entries(NOMBRE_INMUEBLE).map(([valor, texto]) => ({ valor, texto }))];

/** CA-5.1: lo mínimo para empezar en el lugar; el resto se completa después. */
export function NuevoRelevamiento() {
  const { api } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const clienteId = params.get("cliente") ?? "";
  const citaId = params.get("cita") ?? undefined;
  const cargar = useCallback(() => pedir<FichaCliente>(api.GET("/clientes/{id}", { params: { path: { id: clienteId } } })), [api, clienteId]);
  const { datos: cliente, error: errorCliente } = useCarga(cargar);
  const [datos, setDatos] = useState({ direccion: "", tipoInmueble: "", piso: "", ascensor: false });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  // Constitución VI: id generado en el cliente, uno por formulario; los reintentos lo repiten (T033).
  const [id] = useState(nuevoId);

  async function crear(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrores({});
    setCargando(true);
    try {
      const r = await pedir<Relevamiento>(
        api.POST("/relevamientos", {
          body: {
            id,
            clienteId,
            citaId,
            direccion: datos.direccion.trim(),
            tipoInmueble: (datos.tipoInmueble || undefined) as TipoInmueble | undefined,
            piso: datos.piso.trim() || undefined,
            ascensor: datos.tipoInmueble === "DEPARTAMENTO" || datos.tipoInmueble === "OFICINA" ? datos.ascensor : undefined,
          },
        }),
      );
      router.replace(`/relevamientos/${r.id}`);
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setError(mensajeDeError(e));
      setCargando(false);
    }
  }

  if (!clienteId) return <Aviso>Empezá el relevamiento desde la ficha del cliente o desde su cita.</Aviso>;
  if (errorCliente) return <Aviso>{errorCliente}</Aviso>;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <Link href={`/clientes/${clienteId}`} className="etiqueta text-tinta/55 hover:text-tinta">
        ← {cliente ? nombreCliente(cliente) : "Cliente"}
      </Link>
      <h1 className="text-4xl">Nuevo relevamiento</h1>
      <form aria-label="Nuevo relevamiento" onSubmit={crear} noValidate className="flex flex-col gap-5">
        <Campo
          etiqueta="Dirección"
          autoComplete="street-address"
          value={datos.direccion}
          onChange={(e) => setDatos({ ...datos, direccion: e.target.value })}
          error={errores.direccion}
          required
        />
        <div className="grid grid-cols-2 gap-4">
          <Selector etiqueta="Tipo de inmueble" opciones={INMUEBLES} value={datos.tipoInmueble} onChange={(e) => setDatos({ ...datos, tipoInmueble: e.target.value })} />
          <Campo etiqueta="Piso / depto" value={datos.piso} onChange={(e) => setDatos({ ...datos, piso: e.target.value })} />
        </div>
        {datos.tipoInmueble === "DEPARTAMENTO" || datos.tipoInmueble === "OFICINA" ? (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={datos.ascensor} onChange={(e) => setDatos({ ...datos, ascensor: e.target.checked })} className="size-5 accent-tinta" />
            Tiene ascensor
          </label>
        ) : null}
        <Aviso>{error}</Aviso>
        <Boton type="submit" cargando={cargando}>
          Empezar relevamiento
        </Boton>
      </form>
    </div>
  );
}
