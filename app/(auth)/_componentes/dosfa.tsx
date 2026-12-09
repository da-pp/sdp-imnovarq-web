"use client";

import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { ErrorApi, mensajeDeIngreso, pedir } from "@/lib/api/errores";
import type { ConfiguracionEmail, ConfiguracionTotp, MetodoDosFa, SesionApi } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";
import { CodigoQr } from "./codigo-qr";
import { Encabezado } from "./encabezado";

export type Desafio = { desafio: string; metodo?: MetodoDosFa; configurar?: boolean };

/** Segundo factor (RF-4): elegir método en el primer ingreso y verificar el código. */
export function PasoDosFactor({
  desafio,
  alCompletar,
  alVolver,
}: {
  desafio: Desafio;
  alCompletar: (s: SesionApi) => void;
  alVolver: () => void;
}) {
  const { api } = useSesion();
  const [metodo, setMetodo] = useState<MetodoDosFa | undefined>(desafio.metodo);
  const [totp, setTotp] = useState<ConfiguracionTotp | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function elegir(m: MetodoDosFa) {
    setError(null);
    setCargando(true);
    try {
      const r = await pedir<ConfiguracionTotp | ConfiguracionEmail>(
        api.POST("/auth/2fa/configurar", { body: { desafio: desafio.desafio, metodo: m } }),
      );
      if (r.metodo === "TOTP") setTotp(r);
      setMetodo(m);
    } catch (e) {
      setError(mensajeDeIngreso(e));
    } finally {
      setCargando(false);
    }
  }

  async function verificar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setCargando(true);
    try {
      alCompletar(await pedir<SesionApi>(api.POST("/auth/2fa/verificar", { body: { desafio: desafio.desafio, codigo } })));
    } catch (e) {
      setError(mensajeDeIngreso(e));
      setCodigo("");
      // Con el desafío vencido hay que volver a ingresar la contraseña.
      if (e instanceof ErrorApi && e.codigo === "CODIGO_INVALIDO" && !metodo) alVolver();
    } finally {
      setCargando(false);
    }
  }

  if (!metodo) {
    return (
      <>
        <Encabezado titulo="Configurá el segundo factor">
          Tu perfil requiere un segundo paso para ingresar. Elegí cómo recibir el código.
        </Encabezado>
        <div className="flex flex-col gap-3">
          <Boton onClick={() => void elegir("TOTP")} cargando={cargando}>
            App autenticadora
          </Boton>
          <Boton variante="secundario" onClick={() => void elegir("EMAIL")} disabled={cargando}>
            Código por email
          </Boton>
          <Aviso>{error}</Aviso>
        </div>
      </>
    );
  }

  return (
    <>
      <Encabezado titulo={totp ? "Vinculá tu app" : "Ingresá el código"}>
        {totp
          ? "Escaneá el código con tu app autenticadora (Google Authenticator, 1Password, Authy) o cargá la clave a mano. Después ingresá el código de 6 dígitos."
          : metodo === "EMAIL"
            ? "Te enviamos un código por email. Vence en 5 minutos."
            : "Ingresá el código de 6 dígitos de tu app autenticadora."}
      </Encabezado>
      {totp ? (
        <div className="mb-8 flex flex-col items-start gap-3">
          <CodigoQr texto={totp.otpauthUrl} />
          <span className="etiqueta text-tinta/60">Clave para cargar a mano</span>
          <code data-testid="secreto-totp" className="break-all font-mono text-sm tracking-widest">
            {totp.secreto.replace(/(.{4})/g, "$1 ").trim()}
          </code>
          <a href={totp.otpauthUrl} className="text-sm underline underline-offset-4 md:hidden">
            Abrir en la app del teléfono
          </a>
        </div>
      ) : null}
      <form onSubmit={verificar} className="flex flex-col gap-6" noValidate>
        <Campo
          etiqueta="Código"
          name="codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
          required
          autoFocus
        />
        <Aviso>{error}</Aviso>
        <Boton type="submit" cargando={cargando} disabled={codigo.length < 6}>
          Verificar
        </Boton>
        <Boton type="button" variante="texto" onClick={alVolver}>
          Volver
        </Boton>
      </form>
    </>
  );
}
