"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { TareaAPagar } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { PagosAContratistas } from "./pagar";

const pesos = (m: string) => `$ ${Number(m).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const nombre = (c: TareaAPagar["contratista"]) => (c ? `${c.nombre} ${c.apellido}`.trim() : "Sin contratista");

/**
 * A pagar: Administración arma y registra el pago (spec 010, RF-8 y RF-9); la
 * Arquitecta sigue con la lista de lectura de la 007.
 */
export function APagar() {
  const { usuario } = useSesion();
  return usuario?.perfil === "ADMINISTRACION" ? <PagosAContratistas /> : <APagarLectura />;
}

/**
 * CA-6.2: las tareas aprobadas que falta pagar, por contratista, sin fotos ni
 * calificación (lectura para la Arquitecta).
 */
function APagarLectura() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<TareaAPagar[]>(api.GET("/tareas/a-pagar", { params: { query: {} } })), [api]);
  const { datos, error, cargando } = useCarga(cargar);
  const [contratista, setContratista] = useState("");

  const contratistas = [...new Map((datos ?? []).filter((t) => t.contratista).map((t) => [t.contratista!.id, nombre(t.contratista)])).entries()];
  const filas = (datos ?? []).filter((t) => !contratista || t.contratista?.id === contratista);
  const grupos = [...new Set(filas.map((t) => t.contratista?.id ?? ""))].map((id) => {
    const ts = filas.filter((t) => (t.contratista?.id ?? "") === id);
    return { id, nombre: nombre(ts[0].contratista), tareas: ts, total: ts.reduce((s, t) => s + Math.round(Number(t.monto) * 100), 0) / 100 };
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">Administración</p>
        <h1 className="font-serif text-4xl">A pagar</h1>
        <p className="text-sm text-tinta/70">Tareas aprobadas por la Arquitecta que todavía no se pagaron al contratista.</p>
      </header>
      {error ? <Aviso>{error}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos && !datos.length ? <EstadoVacio titulo="Nada para pagar" pista="Cuando se apruebe una tarea, aparece acá." /> : null}
      {contratistas.length > 1 ? (
        <Selector
          etiqueta="Contratista"
          value={contratista}
          onChange={(e) => setContratista(e.target.value)}
          opciones={[{ valor: "", texto: "Todos" }, ...contratistas.map(([valor, texto]) => ({ valor, texto }))]}
        />
      ) : null}
      {grupos.map((g) => (
        <section key={g.id || "sin"} aria-label={g.nombre} className="flex flex-col gap-2">
          <h2 className="flex items-baseline justify-between gap-4 border-b pb-1">
            <span className="font-serif text-2xl">{g.nombre}</span>
            <span>{pesos(String(g.total))}</span>
          </h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left">
                <th className="etiqueta py-1 font-normal text-tinta/60">Tarea</th>
                <th className="etiqueta py-1 font-normal text-tinta/60">Obra</th>
                <th className="etiqueta py-1 font-normal text-tinta/60">Aprobada</th>
                <th className="etiqueta py-1 text-right font-normal text-tinta/60">Monto</th>
              </tr>
            </thead>
            <tbody>
              {g.tareas.map((t) => (
                <tr key={t.tareaId} className="border-t">
                  <td className="py-2">{t.titulo}</td>
                  <td className="py-2">{t.obra.nombre}</td>
                  <td className="py-2">{t.aprobadaEn ? diaParaMostrar(t.aprobadaEn.slice(0, 10)) : "—"}</td>
                  <td className="py-2 text-right">{pesos(t.monto)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
