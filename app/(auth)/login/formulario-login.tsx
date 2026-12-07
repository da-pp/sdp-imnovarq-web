"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useCallback, useState } from "react";
import { BotonGoogle } from "@/components/boton-google";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { SesionApi } from "@/lib/api/tipos";
import { destinoSeguro, inicioPorPerfil } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";
import { type Desafio, PasoDosFactor } from "../_componentes/dosfa";
import { Encabezado } from "../_componentes/encabezado";

/** RF-3: login con email y contraseña o con Google; sigue al 2FA si corresponde. */
export function FormularioLogin() {
  const { api, iniciar } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const tokenPresupuesto = params.get("presupuesto") ?? undefined;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [desafio, setDesafio] = useState<Desafio | null>(null);

  const completar = useCallback(
    (s: SesionApi) => {
      iniciar(s);
      router.replace(destinoSeguro(params.get("siguiente"), inicioPorPerfil(s.usuario.perfil)));
    },
    [iniciar, router, params],
  );

  const manejarError = useCallback((e: unknown) => {
    if (e instanceof ErrorApi && e.codigo === "DOSFA_REQUERIDO") {
      setDesafio(e.problema as unknown as Desafio);
      return;
    }
    setError(mensajeDeError(e));
  }, []);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setCargando(true);
    try {
      completar(await pedir<SesionApi>(api.POST("/auth/login", { body: { email, password, tokenPresupuesto } })));
    } catch (e) {
      manejarError(e);
    } finally {
      setCargando(false);
    }
  }

  const conGoogle = useCallback(
    async (idToken: string) => {
      setError(null);
      try {
        completar(await pedir<SesionApi>(api.POST("/auth/google", { body: { idToken, tokenPresupuesto } })));
      } catch (e) {
        manejarError(e);
      }
    },
    [api, completar, manejarError, tokenPresupuesto],
  );

  if (desafio) {
    return (
      <PasoDosFactor
        desafio={desafio}
        alCompletar={completar}
        alVolver={() => {
          setDesafio(null);
          setPassword("");
        }}
      />
    );
  }

  return (
    <>
      <Encabezado titulo="Ingresar">
        {tokenPresupuesto ? "Iniciá sesión para vincular el presupuesto aceptado a tu cuenta." : "Accedé a tus obras."}
      </Encabezado>
      <form onSubmit={enviar} className="flex flex-col gap-6" noValidate>
        <Campo etiqueta="Email" type="email" name="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Campo
          etiqueta="Contraseña"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Aviso>{error}</Aviso>
        <Boton type="submit" cargando={cargando} disabled={!email || !password}>
          Ingresar
        </Boton>
      </form>
      <div className="mt-6 flex flex-col items-start gap-4">
        <BotonGoogle alObtenerToken={(t) => void conGoogle(t)} />
        <Link href="/recuperar" className="text-sm text-tinta/70 underline underline-offset-4 hover:text-salvia">
          Olvidé mi contraseña
        </Link>
      </div>
    </>
  );
}
