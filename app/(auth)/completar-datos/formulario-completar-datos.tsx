"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import { destinoSeguro, inicioPorPerfil } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";
import { Encabezado } from "../_componentes/encabezado";

/** CA-3.5 (T045): después de crear la cuenta con Google, completa los datos obligatorios que faltan. */
export function FormularioCompletarDatos() {
  const { api, usuario, refrescar } = useSesion();
  const router = useRouter();
  const siguiente = useSearchParams().get("siguiente");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const destino = usuario ? destinoSeguro(siguiente, inicioPorPerfil(usuario.perfil)) : null;
  const pendientes = usuario?.datosPendientes ?? [];

  useEffect(() => {
    if (destino && pendientes.length === 0) router.replace(destino);
  }, [destino, pendientes.length, router]);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setCargando(true);
    try {
      await pedir(api.PATCH("/yo", { body: { telefono: telefono.trim() } }));
      // La sesión nueva trae datosPendientes vacío y el efecto lleva al destino.
      if (!(await refrescar())) router.replace("/login");
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <>
      <Encabezado titulo="Completá tus datos">Necesitamos un teléfono para avisarte sobre tu obra.</Encabezado>
      <form onSubmit={enviar} className="flex flex-col gap-6" noValidate>
        {pendientes.includes("telefono") ? (
          <Campo
            etiqueta="Teléfono"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            required
          />
        ) : null}
        <Aviso>{error}</Aviso>
        <Boton type="submit" cargando={cargando} disabled={!telefono.trim()}>
          Continuar
        </Boton>
      </form>
    </>
  );
}
