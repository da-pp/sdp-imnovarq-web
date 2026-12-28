"use client";

// Spec 010 CA-4.2 y regla 3: el cambio de CBU que pide el contratista queda
// pendiente hasta que Administración lo confirma (Deslizar) o lo rechaza con
// motivo. Mientras tanto los pagos usan el CBU anterior.
import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CambioCbu } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { Datos } from "./datos";

const o = (v: string | null) => v ?? "—";

function Comparacion({ c }: { c: CambioCbu }) {
  return (
    <Datos
      filas={[
        ["CBU actual", o(c.cbuAnterior)],
        ["CBU nuevo", c.cbuNuevo ?? "Sin cambio"],
        ["Alias actual", o(c.aliasAnterior)],
        ["Alias nuevo", c.aliasNuevo ?? "Sin cambio"],
      ]}
    />
  );
}

/** Administración: confirmar o rechazar el pedido pendiente. */
export function SeccionCambioCbu({ c, alResolver }: { c: CambioCbu; alResolver: () => Promise<void> }) {
  const { api } = useSesion();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resolver(llamada: () => Promise<unknown>) {
    setEnviando(true);
    setError(null);
    try {
      await llamada();
      await alResolver();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Seccion titulo="Cambio de CBU pendiente" descripcion={`Lo pidió el contratista ${fechaHora(c.solicitadoEn)}. Hasta que lo confirmes, los pagos van a la cuenta actual.`}>
      <Comparacion c={c} />
      <Aviso>{error}</Aviso>
      {rechazando ? (
        <div className="flex flex-col gap-3">
          <AreaTexto etiqueta="¿Por qué lo rechazás? Se lo contamos al contratista." value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <div className="flex gap-3">
            <Boton
              variante="secundario"
              disabled={motivo.trim().length < 3}
              cargando={enviando}
              onClick={() => void resolver(() => pedir(api.POST("/cambios-cbu/{id}/rechazar", { params: { path: { id: c.id } }, body: { motivo: motivo.trim() } })))}
            >
              Rechazar cambio
            </Boton>
            <Boton variante="texto" onClick={() => setRechazando(false)}>
              Cancelar
            </Boton>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm">Verificá con el contratista que la cuenta nueva es suya antes de confirmar.</p>
          <Deslizar
            etiqueta="Deslizá para confirmar el CBU nuevo"
            cargando={enviando}
            alConfirmar={() => void resolver(() => pedir(api.POST("/cambios-cbu/{id}/confirmar", { params: { path: { id: c.id } } })))}
          />
          <Boton variante="texto" className="self-start" onClick={() => setRechazando(true)}>
            Rechazar
          </Boton>
        </div>
      )}
    </Seccion>
  );
}
