"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { PreferenciaNotificacion } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_NOTIFICACION } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Canal = "email" | "push";

/** CA-7.4: las obligatorias aparecen tildadas y deshabilitadas. */
export function Notificaciones() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<PreferenciaNotificacion[]>(api.GET("/yo/notificaciones")), [api]);
  const { datos: guardadas, setDatos, error: errorCarga } = useCarga(cargar);
  const [edicion, setEdicion] = useState<PreferenciaNotificacion[] | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [cargando, setCargando] = useState(false);

  const lista = edicion ?? guardadas;
  const hayCambios = edicion !== null && JSON.stringify(edicion) !== JSON.stringify(guardadas);

  function alternar(tipo: string, canal: Canal) {
    setMensaje(null);
    setEdicion((lista ?? []).map((p) => (p.tipo === tipo ? { ...p, [canal]: !p[canal] } : p)));
  }

  async function guardar() {
    if (!edicion) return;
    setCargando(true);
    try {
      const cuerpo = edicion.filter((p) => !p.obligatoria).map(({ tipo, email, push }) => ({ tipo, email, push }));
      setDatos(await pedir<PreferenciaNotificacion[]>(api.PUT("/yo/notificaciones", { body: cuerpo as never })));
      setEdicion(null);
      setMensaje({ tipo: "exito", texto: "Guardamos tus preferencias." });
    } catch (e) {
      setMensaje({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setCargando(false);
    }
  }

  return (
    <Seccion titulo="Notificaciones" descripcion="Elegí cómo enterarte de cada novedad. Las obligatorias no se pueden desactivar.">
      {errorCarga ? <Aviso>{errorCarga}</Aviso> : null}
      {lista ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="etiqueta text-left text-tinta/55">
              <th className="py-2 font-normal">Tipo</th>
              <th className="w-20 py-2 text-center font-normal">Email</th>
              <th className="w-20 py-2 text-center font-normal">Push</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.tipo} className="border-t">
                <td className="py-3">
                  {NOMBRE_NOTIFICACION[p.tipo] ?? p.tipo}
                  {p.obligatoria ? <span className="etiqueta ml-2 text-salvia">Obligatoria</span> : null}
                </td>
                {(["email", "push"] as const).map((canal) => (
                  <td key={canal} className="py-3 text-center">
                    <input
                      type="checkbox"
                      className="size-4 accent-tinta"
                      aria-label={`${NOMBRE_NOTIFICACION[p.tipo] ?? p.tipo} por ${canal}`}
                      checked={p[canal]}
                      disabled={p.obligatoria}
                      onChange={() => alternar(p.tipo, canal)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
      <Boton onClick={() => void guardar()} cargando={cargando} disabled={!hayCambios} className="self-start">
        Guardar preferencias
      </Boton>
    </Seccion>
  );
}
