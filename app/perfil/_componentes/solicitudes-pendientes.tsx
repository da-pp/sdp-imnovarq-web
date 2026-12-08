"use client";

import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Pagina, SolicitudSoporte } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

/** CA-11.1: el usuario ve el pedido de soporte con su motivo y decide. */
export function SolicitudesPendientes() {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<Pagina<SolicitudSoporte>>(api.GET("/soporte/solicitudes", { params: { query: { limit: 20 } } })),
    [api],
  );
  const { datos, recargar } = useCarga(cargar);
  const pendientes = datos?.items.filter((s) => s.estado === "PENDIENTE") ?? [];
  if (pendientes.length === 0) return null;
  return (
    <section className="mb-6 flex flex-col gap-4" aria-label="Pedidos de soporte">
      {pendientes.map((s) => (
        <PedidoSoporte key={s.id} solicitud={s} alResponder={() => void recargar()} />
      ))}
    </section>
  );
}

export function PedidoSoporte({ solicitud, alResponder }: { solicitud: SolicitudSoporte; alResponder: () => void }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function responder(decision: "aceptar" | "rechazar") {
    setError(null);
    setCargando(true);
    try {
      const params = { path: { id: solicitud.id } };
      await pedir(
        decision === "aceptar"
          ? api.POST("/soporte/solicitudes/{id}/aceptar", { params })
          : api.POST("/soporte/solicitudes/{id}/rechazar", { params }),
      );
      alResponder();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border border-salvia bg-salvia/10 p-5">
      <span className="etiqueta text-salvia">Pedido de soporte</span>
      <p className="text-sm">
        El administrador del sistema pide ver tu cuenta durante 60 minutos, en solo lectura. No puede modificar nada y
        cada acceso queda registrado.
      </p>
      <p className="text-sm">
        <span className="text-tinta/55">Motivo:</span> {solicitud.motivo}
      </p>
      <div className="flex gap-3">
        <Boton onClick={() => void responder("aceptar")} cargando={cargando}>
          Aceptar
        </Boton>
        <Boton variante="secundario" onClick={() => void responder("rechazar")} disabled={cargando}>
          Rechazar
        </Boton>
      </div>
      <Aviso>{error}</Aviso>
    </div>
  );
}
