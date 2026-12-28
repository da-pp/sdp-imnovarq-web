"use client";

// Spec 012 (CA-2.4, H1): en la compra de materiales que paga el cliente, la
// solicitud aprobada y sin usar de esa moneda y el umbral como pista. La API
// decide: sin cuenta responde 422 y sobre el umbral sin solicitud, 409.
import Link from "next/link";
import { useCallback } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Selector } from "@/components/ui/campo";
import { pedir } from "@/lib/api/errores";
import type { Moneda, VistaCuentaCliente } from "@/lib/api/tipos";
import { NOMBRE_MONEDA, solicitudesDisponibles } from "@/lib/gastos-cliente";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function SolicitudParaCompra({
  obraId,
  moneda,
  valor,
  alCambiar,
}: {
  obraId: string;
  moneda: Moneda;
  valor: string;
  alCambiar: (solicitudId: string) => void;
}) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<VistaCuentaCliente>(api.GET("/obras/{obraId}/cuenta-cliente", { params: { path: { obraId } } })),
    [api, obraId],
  );
  const { datos, error } = useCarga(cargar);
  const enlace = (
    <Link href={`/obras/${obraId}/gastos`} className="underline underline-offset-4">
      Gastos del cliente
    </Link>
  );

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p className="text-sm text-tinta/60">Buscando la cuenta del cliente…</p>;
  const cuenta = datos.cuentas.find((c) => c.moneda === moneda);
  if (!cuenta)
    return (
      <Aviso>
        La cuenta del cliente en {NOMBRE_MONEDA[moneda].toLowerCase()} no está configurada: configurala en {enlace} antes de registrar la compra.
      </Aviso>
    );
  const disponibles = solicitudesDisponibles(datos.solicitudes, cuenta.id);
  return (
    <div className="flex flex-col gap-2">
      {disponibles.length ? (
        <Selector
          etiqueta="Aprobación del cliente"
          value={valor}
          onChange={(e) => alCambiar(e.target.value)}
          opciones={[
            { valor: "", texto: "Sin solicitud" },
            ...disponibles.map((s) => ({ valor: s.id, texto: `${s.concepto} · ${montoParaMostrar(s.montoEstimado, moneda)}` })),
          ]}
        />
      ) : null}
      <p className="text-xs text-tinta/60">
        Por encima de {montoParaMostrar(cuenta.umbral, moneda)} hace falta una solicitud aprobada por el cliente
        {disponibles.length ? "" : " (no hay ninguna disponible)"}. Pedila en {enlace}.
      </p>
    </div>
  );
}
