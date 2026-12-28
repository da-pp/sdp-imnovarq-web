"use client";

// Spec 010 CA-4.1, CA-4.2 y H9: el contratista pide cambiar su CBU o alias.
// Queda pendiente hasta que Administración lo confirma; mientras tanto se le
// paga a la cuenta actual. Con un pedido pendiente no se puede pedir otro.
import { type FormEvent, useState } from "react";
import { Datos } from "@/components/legajos/datos";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CambioCbu } from "@/lib/api/tipos";
import { nuevoId } from "@/lib/ids";
import { armarCambioCbu } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";

/** Contratista: pedir el cambio (CA-4.1); si hay uno pendiente, lo muestra (H9: no se anula). */
export function CambiarMiCbu({ pendiente, alPedir }: { pendiente: CambioCbu | null; alPedir: () => Promise<void> }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [id, setId] = useState(nuevoId);
  const [cbu, setCbu] = useState("");
  const [alias, setAlias] = useState("");
  const [errores, setErrores] = useState<{ cbu?: string; alias?: string; general?: string }>({});
  const [enviando, setEnviando] = useState(false);

  if (pendiente)
    return (
      <div className="flex flex-col gap-3 border-l-2 border-salvia pl-4">
        <p className="font-medium">Cambio de CBU pendiente de confirmación</p>
        <p className="text-sm text-tinta/70">Lo pediste {fechaHora(pendiente.solicitadoEn)}. Administración lo revisa; hasta entonces te pagamos a la cuenta actual.</p>
        <Datos
          filas={[
            ["CBU nuevo", pendiente.cbuNuevo ?? "Sin cambio"],
            ["Alias nuevo", pendiente.aliasNuevo ?? "Sin cambio"],
          ]}
        />
      </div>
    );

  if (!abierto)
    return (
      <div>
        <Boton variante="secundario" onClick={() => setAbierto(true)}>
          Cambiar CBU
        </Boton>
      </div>
    );

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    const r = armarCambioCbu({ id, cbu, alias });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setEnviando(true);
    try {
      await pedir(api.POST("/mi-legajo/cambios-cbu", { body: r.cuerpo }));
      setAbierto(false);
      setId(nuevoId());
      setCbu("");
      setAlias("");
      await alPedir();
    } catch (e) {
      setErrores({ general: mensajeDeError(e) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={(ev) => void enviar(ev)} className="flex flex-col gap-4 border-l-2 border-salvia pl-4">
      <p className="text-sm text-tinta/70">Administración tiene que confirmarlo. Hasta entonces te pagamos a la cuenta actual.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="CBU nuevo" inputMode="numeric" autoComplete="off" value={cbu} onChange={(e) => setCbu(e.target.value)} error={errores.cbu} ayuda="22 dígitos" />
        <Campo etiqueta="Alias nuevo" autoComplete="off" value={alias} onChange={(e) => setAlias(e.target.value)} error={errores.alias} />
      </div>
      <Aviso>{errores.general}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={enviando}>
          Pedir el cambio
        </Boton>
        <Boton type="button" variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
