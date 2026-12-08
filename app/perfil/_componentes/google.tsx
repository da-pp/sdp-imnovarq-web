"use client";

import { useState } from "react";
import { BotonGoogle } from "@/components/boton-google";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Usuario } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";

/** CA-3.6: vincular o desvincular Google sin quedarse sin método de ingreso. */
export function Google({ yo, alCambiar }: { yo: Usuario; alCambiar: (u: Usuario) => void }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function vincular(idToken: string) {
    setError(null);
    try {
      alCambiar(await pedir<Usuario>(api.POST("/yo/vincular-google", { body: { idToken } })));
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  async function desvincular() {
    setError(null);
    setCargando(true);
    try {
      await pedir(api.DELETE("/yo/vincular-google"));
      alCambiar({ ...yo, googleVinculado: false });
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Seccion titulo="Cuenta de Google" descripcion="Ingresá con tu cuenta de Google sin escribir la contraseña.">
      {yo.googleVinculado ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm">Tu cuenta de Google está vinculada.</p>
          <Boton variante="secundario" onClick={() => void desvincular()} cargando={cargando} className="self-start">
            Desvincular
          </Boton>
        </div>
      ) : (
        <BotonGoogle texto="continue_with" alObtenerToken={(t) => void vincular(t)} />
      )}
      <Aviso>{error}</Aviso>
    </Seccion>
  );
}
