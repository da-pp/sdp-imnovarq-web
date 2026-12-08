"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import { useSesion } from "@/lib/sesion/sesion";
import { Encabezado } from "./encabezado";

const MINIMO = 10;

/** Elegir contraseña con un link de un solo uso: activación (RF-1) o recuperación (RF-5). */
export function FormularioClave({ modo }: { modo: "activar" | "restablecer" }) {
  const { api } = useSesion();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [cargando, setCargando] = useState(false);

  const noCoinciden = confirmacion.length > 0 && confirmacion !== password;

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrorCampo(undefined);
    setCargando(true);
    try {
      const body = { token, password };
      await pedir(modo === "activar" ? api.POST("/auth/activar", { body }) : api.POST("/auth/restablecer", { body }));
      setListo(true);
    } catch (e) {
      setErrorCampo(erroresPorCampo(e).password);
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  const titulo = modo === "activar" ? "Activá tu cuenta" : "Elegí una contraseña nueva";
  if (!token) {
    return (
      <>
        <Encabezado titulo={titulo} />
        <Aviso>El link está incompleto. Abrilo de nuevo desde el email.</Aviso>
      </>
    );
  }
  if (listo) {
    return (
      <>
        <Encabezado titulo={titulo} />
        <Aviso tipo="exito">
          {modo === "activar" ? "Tu cuenta está activa." : "Cambiaste tu contraseña y cerramos tus otras sesiones."}
        </Aviso>
        <Link href="/login" className="mt-6 inline-block text-sm underline underline-offset-4 hover:text-salvia">
          Ingresar
        </Link>
      </>
    );
  }
  return (
    <>
      <Encabezado titulo={titulo}>Usá al menos {MINIMO} caracteres. Una frase es más fácil de recordar.</Encabezado>
      <form onSubmit={enviar} className="flex flex-col gap-6" noValidate>
        <Campo
          etiqueta="Contraseña"
          type="password"
          autoComplete="new-password"
          minLength={MINIMO}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errorCampo}
          required
        />
        <Campo
          etiqueta="Repetir contraseña"
          type="password"
          autoComplete="new-password"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
          error={noCoinciden ? "Las contraseñas no coinciden" : undefined}
          required
        />
        <Aviso>{error}</Aviso>
        <Boton type="submit" cargando={cargando} disabled={password.length < MINIMO || password !== confirmacion}>
          Guardar contraseña
        </Boton>
      </form>
    </>
  );
}
