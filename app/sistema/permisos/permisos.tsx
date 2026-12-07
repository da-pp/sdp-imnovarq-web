"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Accion, FilaPermiso, Perfil } from "@/lib/api/tipos";
import { cambiosPendientes, clavePermiso, recursosDe } from "@/lib/permisos";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_PERFIL, nombreRecurso } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

const ACCIONES: { accion: Accion; texto: string }[] = [
  { accion: "LEER", texto: "Ver" },
  { accion: "EDITAR", texto: "Editar" },
  { accion: "APROBAR", texto: "Aprobar" },
];

/** RF-9: la matriz, por perfil. Las restricciones duras se ven bloqueadas (CA-9.2). */
export function Permisos() {
  const { api, usuario } = useSesion();
  const editable = usuario?.perfil === "SISTEMA";
  const cargar = useCallback(() => pedir<FilaPermiso[]>(api.GET("/permisos")), [api]);
  const { datos: matriz, error: errorCarga, recargar } = useCarga(cargar);
  const [perfil, setPerfil] = useState<Perfil>("ARQUITECTA");
  const [pendientes, setPendientes] = useState(new Map<string, boolean>());
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [cargando, setCargando] = useState(false);

  if (errorCarga) return <Aviso>{errorCarga}</Aviso>;
  if (!matriz) return <p className="text-sm text-tinta/50">Cargando…</p>;

  const filas = new Map(matriz.map((f) => [clavePermiso(f), f]));
  const lote = cambiosPendientes(matriz, pendientes);
  const perfiles = [...new Set(matriz.map((f) => f.perfil))];

  function alternar(fila: FilaPermiso) {
    setMensaje(null);
    const clave = clavePermiso(fila);
    const actual = pendientes.get(clave) ?? fila.permitido;
    setPendientes((p) => new Map(p).set(clave, !actual));
  }

  async function guardar() {
    setCargando(true);
    setMensaje(null);
    try {
      await pedir(api.PUT("/permisos", { body: lote as never }));
      setPendientes(new Map());
      await recargar();
      const n = lote.length;
      setMensaje({ tipo: "exito", texto: `Aplicamos ${n} cambio${n === 1 ? "" : "s"} y avisamos a la Arquitecta.` });
    } catch (e) {
      setMensaje({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl">Permisos</h1>
        <p className="text-sm text-tinta/60">
          {editable
            ? "Los cambios aplican de inmediato y quedan en la auditoría. Las restricciones marcadas como fijas no se pueden cambiar."
            : "Solo el administrador del sistema puede cambiar los permisos. Te avisamos por email cada vez que lo hace."}
        </p>
      </header>

      <Selector
        etiqueta="Perfil"
        value={perfil}
        onChange={(e) => setPerfil(e.target.value as Perfil)}
        opciones={perfiles.map((p) => ({ valor: p, texto: NOMBRE_PERFIL[p] }))}
        className="sm:max-w-xs"
      />

      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <caption className="sr-only">Permisos de {NOMBRE_PERFIL[perfil]}</caption>
          <thead>
            <tr className="etiqueta text-left text-tinta/55">
              <th className="py-2 font-normal">Recurso</th>
              {ACCIONES.map((a) => (
                <th key={a.accion} className="w-24 py-2 text-center font-normal">
                  {a.texto}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recursosDe(matriz).map((recurso) => (
              <tr key={recurso} className="border-t">
                <th scope="row" className="py-3 pr-4 text-left font-light">
                  {nombreRecurso(recurso)}
                </th>
                {ACCIONES.map(({ accion, texto }) => {
                  const fila = filas.get(clavePermiso({ perfil, recurso, accion }));
                  if (!fila) return <td key={accion} />;
                  const valor = pendientes.get(clavePermiso(fila)) ?? fila.permitido;
                  const cambiado = valor !== fila.permitido;
                  return (
                    <td key={accion} className={`py-3 text-center ${cambiado ? "bg-salvia/15" : ""}`}>
                      <input
                        type="checkbox"
                        className="size-4 accent-tinta"
                        checked={valor}
                        disabled={!editable || !fila.editable}
                        onChange={() => alternar(fila)}
                        aria-label={`${texto} ${nombreRecurso(recurso)}${fila.editable ? "" : " (fijo)"}`}
                        title={fila.editable ? undefined : "Restricción fija de la Constitución"}
                      />
                      {!fila.editable ? <span className="etiqueta ml-1 text-tinta/35">fijo</span> : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
      {editable ? (
        <div className="sticky bottom-0 flex flex-wrap items-center gap-4 border-t bg-blanco py-4">
          <Boton onClick={() => void guardar()} cargando={cargando} disabled={lote.length === 0}>
            Guardar cambios{lote.length ? ` (${lote.length})` : ""}
          </Boton>
          <Boton variante="texto" onClick={() => setPendientes(new Map())} disabled={pendientes.size === 0}>
            Descartar
          </Boton>
        </div>
      ) : null}
    </div>
  );
}
