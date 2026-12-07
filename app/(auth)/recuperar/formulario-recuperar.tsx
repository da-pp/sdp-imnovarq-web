"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import { useSesion } from "@/lib/sesion/sesion";
import { Encabezado } from "../_componentes/encabezado";

/** RF-5: el mensaje es el mismo exista o no la cuenta (CA-5.1). */
export function FormularioRecuperar() {
  const { api } = useSesion();
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setCargando(true);
    try {
      await pedir(api.POST("/auth/recuperar", { body: { email } }));
      setEnviado(true);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <>
      <Encabezado titulo="Recuperar contraseña">Te enviamos un link para elegir una contraseña nueva.</Encabezado>
      {enviado ? (
        <Aviso tipo="exito">
          Si hay una cuenta con ese email, te llegará un link en unos minutos. Vence en 1 hora.
        </Aviso>
      ) : (
        <form onSubmit={enviar} className="flex flex-col gap-6" noValidate>
          <Campo etiqueta="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Aviso>{error}</Aviso>
          <Boton type="submit" cargando={cargando} disabled={!email}>
            Enviar link
          </Boton>
        </form>
      )}
      <Link href="/login" className="mt-6 inline-block text-sm underline underline-offset-4 hover:text-salvia">
        Volver a ingresar
      </Link>
    </>
  );
}
