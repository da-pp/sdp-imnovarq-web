"use client";

import { type FormEvent, useState } from "react";
import { CodigoQr } from "@/app/(auth)/_componentes/codigo-qr";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ConfiguracionTotp, Usuario } from "@/lib/api/tipos";
import { DOSFA_OBLIGATORIO } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";

/** RF-4: activar o desactivar el 2FA desde Mi perfil (CA-4.2). */
export function SegundoFactor({ yo, alCambiar }: { yo: Usuario; alCambiar: () => void }) {
  const { api } = useSesion();
  const obligatorio = DOSFA_OBLIGATORIO.includes(yo.perfil);
  const [totp, setTotp] = useState<ConfiguracionTotp | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function ejecutar(accion: () => Promise<unknown>) {
    setError(null);
    setCargando(true);
    try {
      await accion();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  }

  const activarEmail = () =>
    ejecutar(async () => {
      await pedir(api.POST("/yo/2fa", { body: { metodo: "EMAIL" } }));
      alCambiar();
    });

  const empezarTotp = () =>
    ejecutar(async () => setTotp(await pedir<ConfiguracionTotp>(api.POST("/yo/2fa", { body: { metodo: "TOTP" } }))));

  const confirmarTotp = (ev: FormEvent) => {
    ev.preventDefault();
    void ejecutar(async () => {
      await pedir(api.POST("/yo/2fa", { body: { metodo: "TOTP", codigo } }));
      setTotp(null);
      setCodigo("");
      alCambiar();
    });
  };

  const desactivar = () =>
    ejecutar(async () => {
      if (!window.confirm("¿Desactivar el segundo factor?")) return;
      await pedir(api.DELETE("/yo/2fa"));
      alCambiar();
    });

  const metodo = yo.dosfaMetodo === "TOTP" ? "app autenticadora" : "código por email";

  return (
    <Seccion
      titulo="Segundo factor"
      descripcion={obligatorio ? "Tu perfil requiere el segundo factor en cada ingreso." : "Agrega un código en cada ingreso para proteger tu cuenta."}
    >
      {yo.dosfaConfigurado && !totp ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm">Activo con {metodo}.</p>
          {obligatorio ? (
            <p className="text-sm text-tinta/55">Para cambiar de método pedí al administrador del sistema que lo resetee.</p>
          ) : (
            <Boton variante="secundario" onClick={() => void desactivar()} cargando={cargando} className="self-start">
              Desactivar
            </Boton>
          )}
        </div>
      ) : totp ? (
        <form onSubmit={confirmarTotp} className="flex flex-col items-start gap-4" noValidate>
          <CodigoQr texto={totp.otpauthUrl} />
          <code className="break-all font-mono text-sm tracking-widest">{totp.secreto.replace(/(.{4})/g, "$1 ").trim()}</code>
          <Campo
            etiqueta="Código de la app"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
            className="w-full"
          />
          <Boton type="submit" cargando={cargando} disabled={codigo.length < 6}>
            Activar
          </Boton>
        </form>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Boton onClick={() => void empezarTotp()} cargando={cargando}>
            Usar app autenticadora
          </Boton>
          <Boton variante="secundario" onClick={() => void activarEmail()} disabled={cargando}>
            Usar código por email
          </Boton>
        </div>
      )}
      <Aviso>{error}</Aviso>
    </Seccion>
  );
}
