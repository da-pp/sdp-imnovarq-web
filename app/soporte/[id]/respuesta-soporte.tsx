"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { PedidoSoporte } from "@/app/perfil/_componentes/solicitudes-pendientes";
import { Aviso } from "@/components/ui/aviso";
import { pedir } from "@/lib/api/errores";
import type { SolicitudSoporte } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora, NOMBRE_ESTADO_SOLICITUD } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

export function RespuestaSoporte() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<SolicitudSoporte>(api.GET("/soporte/solicitudes/{id}", { params: { path: { id } } })),
    [api, id],
  );
  const { datos, error, recargar } = useCarga(cargar);

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status" className="text-sm text-tinta/50">Cargando…</p>;
  if (datos.estado === "PENDIENTE") return <PedidoSoporte solicitud={datos} alResponder={() => void recargar()} />;
  return (
    <div className="flex flex-col gap-4">
      <Aviso tipo="exito">
        {NOMBRE_ESTADO_SOLICITUD[datos.estado]}
        {datos.estado === "ACEPTADA" ? ` hasta las ${fechaHora(datos.fin)}.` : "."}
      </Aviso>
      <Link href="/perfil" className="text-sm underline underline-offset-4">
        Ir a Mi perfil
      </Link>
    </div>
  );
}
