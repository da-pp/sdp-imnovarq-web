"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Presupuesto, Rubro } from "@/lib/api/tipos";
import { claveAvisos, esEditable, NOMBRE_ESTADO_PRESUPUESTO, NOMBRE_TIPO_PRESUPUESTO } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { Ambientes } from "./ambientes";
import { Clausulas } from "./clausulas";
import { type ContextoEditor, Editor } from "./contexto";
import { DatosGenerales } from "./datos-generales";
import { Partidas } from "./partidas";
import { Plan } from "./plan";
import { Seguimiento } from "./seguimiento";
import { Totales } from "./totales";

type Datos = { p: Presupuesto; rubros: Rubro[] };

/** RF-5 a RF-10: armado del presupuesto con totales y margen que calcula la API. */
export function EditorPresupuesto() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<Datos> => {
    const [p, rubros] = await Promise.all([
      pedir<Presupuesto>(api.GET("/presupuestos/{id}", { params: { path: { id } } })),
      pedir<Rubro[]>(api.GET("/rubros")),
    ]);
    return { p, rubros };
  }, [api, id]);
  const { datos, setDatos, error } = useCarga(cargar);
  const [avisos, setAvisos] = useState<string[]>([]);

  // Ítems inactivos que la plantilla omitió al crearlo (se muestran una vez).
  useEffect(() => {
    const guardados = sessionStorage.getItem(claveAvisos(id));
    if (!guardados) return;
    sessionStorage.removeItem(claveAvisos(id));
    const lista = JSON.parse(guardados) as { descripcion: string }[];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAvisos(lista.map((a) => a.descripcion));
  }, [id]);

  const recargar = useCallback(async () => {
    setDatos(await cargar());
  }, [cargar, setDatos]);

  const contexto = useMemo<ContextoEditor | null>(() => {
    if (!datos) return null;
    return {
      p: datos.p,
      rubros: datos.rubros,
      editable: esEditable(datos.p.estado),
      recargar,
      ejecutar: async (accion) => {
        try {
          await accion();
          await recargar();
          return null;
        } catch (e) {
          return mensajeDeError(e);
        }
      },
    };
  }, [datos, recargar]);

  if (error) return <Aviso>{error}</Aviso>;
  if (!contexto)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );
  const { p } = contexto;

  return (
    <Editor value={contexto}>
      <div className="flex flex-col gap-2 pb-24">
        <Link href="/presupuestos" className="etiqueta text-tinta/55 hover:text-tinta">
          ← Presupuestos
        </Link>
        <header className="flex flex-col gap-1 pb-4">
          <p className="etiqueta text-tinta/55">
            {p.codigo} · {NOMBRE_TIPO_PRESUPUESTO[p.tipo]}
            {p.esAdicional ? " adicional" : ""} · {p.moneda === "USD" ? "Dólares" : "Pesos"}
          </p>
          <h1 className="text-3xl sm:text-4xl">{p.objeto}</h1>
          <p className="text-sm text-tinta/60">
            <span className="etiqueta mr-2 border px-2 py-0.5 text-tinta">{NOMBRE_ESTADO_PRESUPUESTO[p.estado]}</span>
            {p.direccion} ·{" "}
            <Link href={`/clientes/${p.clienteId}`} className="underline underline-offset-4 hover:text-salvia">
              Ficha del cliente
            </Link>
          </p>
        </header>
        <Seguimiento />
        {avisos.length ? (
          <Aviso tipo="exito">
            La plantilla tenía ítems inactivos que no se agregaron: {avisos.join(", ")}.
          </Aviso>
        ) : null}
        {!contexto.editable ? (
          <p className="text-sm text-tinta/60">
            Este presupuesto ya no se edita. Para cambiarlo, generá una versión nueva.
          </p>
        ) : null}
        <DatosGenerales />
        {p.tipo === "OBRA" ? <Ambientes /> : <Partidas />}
        <Totales />
        <Plan />
        <Clausulas />
      </div>
    </Editor>
  );
}
