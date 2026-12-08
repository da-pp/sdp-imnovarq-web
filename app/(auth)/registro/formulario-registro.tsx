"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { BotonGoogle } from "@/components/boton-google";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { erroresPorCampo, esCuentaExistente, mensajeDeIngreso, pedir } from "@/lib/api/errores";
import type { Prellenado, SesionApi } from "@/lib/api/tipos";
import { telefonoParaMostrar } from "@/lib/clientes";
import { armarDatosFiscales, type FormularioFiscal, type TipoDocumento } from "@/lib/fiscales";
import { destinoTrasIngreso } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";
import { Encabezado } from "../_componentes/encabezado";

const TIPOS_DOCUMENTO = [
  { valor: "DNI", texto: "DNI" },
  { valor: "CUIT", texto: "CUIT / CUIL" },
];

const CONDICIONES_IVA = [
  { valor: "", texto: "Elegí una opción" },
  { valor: "CONSUMIDOR_FINAL", texto: "Consumidor final" },
  { valor: "MONOTRIBUTO", texto: "Monotributo" },
  { valor: "RESPONSABLE_INSCRIPTO", texto: "Responsable inscripto" },
  { valor: "EXENTO", texto: "Exento" },
];

/** RF-2: cuenta del cliente desde el link del presupuesto aceptado. */
export function FormularioRegistro() {
  const { api, iniciar } = useSesion();
  const router = useRouter();
  const tokenPresupuesto = useSearchParams().get("presupuesto") ?? "";
  const [datos, setDatos] = useState({ nombre: "", apellido: "", email: "", telefono: "", password: "" });
  const [fiscales, setFiscales] = useState<FormularioFiscal>({
    tipoDocumento: "DNI",
    numero: "",
    condicionIva: "",
    razonSocial: "",
  });
  const [conFiscales, setConFiscales] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [existente, setExistente] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [prellenado, setPrellenado] = useState(false);

  // Spec 002, CA-1.4: si el estudio ya tiene la ficha, el formulario llega completo para confirmar.
  useEffect(() => {
    if (!tokenPresupuesto) return;
    let vigente = true;
    pedir<Prellenado>(api.GET("/auth/registro-cliente/prellenado", { params: { query: { token: tokenPresupuesto } } }))
      .then((p) => {
        if (!vigente || !(p.nombre || p.email)) return;
        setDatos((d) => ({
          ...d,
          nombre: p.nombre ?? d.nombre,
          apellido: p.apellido ?? d.apellido,
          email: p.email ?? d.email,
          telefono: p.telefono ? telefonoParaMostrar(p.telefono) : d.telefono,
        }));
        const f = p.datosFiscales;
        setFiscales((x) => ({
          tipoDocumento: f.tipoDocumento ?? x.tipoDocumento,
          numero: f.numero ?? x.numero,
          condicionIva: f.condicionIva ?? x.condicionIva,
          razonSocial: f.razonSocial ?? x.razonSocial,
        }));
        if (f.condicionIva || f.razonSocial) setConFiscales(true);
        setPrellenado(true);
      })
      // Sin prellenado se completa a mano: el registro valida igual el link.
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [api, tokenPresupuesto]);

  const cambiar = (campo: keyof typeof datos) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDatos((d) => ({ ...d, [campo]: e.target.value }));

  function entrar(s: SesionApi) {
    iniciar(s);
    router.replace(destinoTrasIngreso(s.usuario));
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    setError(null);
    setErrores({});
    setExistente(false);
    setCargando(true);
    const datosFiscales = armarDatosFiscales(fiscales, conFiscales);
    try {
      entrar(await pedir<SesionApi>(api.POST("/auth/registro-cliente", { body: { ...datos, tokenPresupuesto, datosFiscales } })));
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setExistente(esCuentaExistente(e));
      setError(mensajeDeIngreso(e));
    } finally {
      setCargando(false);
    }
  }

  async function conGoogle(idToken: string) {
    setError(null);
    setExistente(false);
    try {
      entrar(await pedir<SesionApi>(api.POST("/auth/google", { body: { idToken, tokenPresupuesto } })));
    } catch (e) {
      setExistente(esCuentaExistente(e));
      setError(mensajeDeIngreso(e));
    }
  }

  if (!tokenPresupuesto) {
    return (
      <>
        <Encabezado titulo="Crear tu cuenta" />
        <Aviso>Para crear tu cuenta usá el link del presupuesto aceptado que te enviamos.</Aviso>
      </>
    );
  }

  return (
    <>
      {prellenado ? (
        <Encabezado titulo="Confirmá tus datos">El estudio ya cargó estos datos: revisalos, corregí lo que haga falta y elegí tu contraseña.</Encabezado>
      ) : (
        <Encabezado titulo="Crear tu cuenta">Con tu cuenta vas a seguir la obra, los pagos y los documentos.</Encabezado>
      )}
      <BotonGoogle texto="signup_with" alObtenerToken={(t) => void conGoogle(t)} />
      <form onSubmit={enviar} className="mt-6 flex flex-col gap-6" noValidate>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <Campo etiqueta="Nombre" autoComplete="given-name" value={datos.nombre} onChange={cambiar("nombre")} error={errores.nombre} required />
          <Campo etiqueta="Apellido" autoComplete="family-name" value={datos.apellido} onChange={cambiar("apellido")} error={errores.apellido} required />
        </div>
        <Campo etiqueta="Email" type="email" autoComplete="email" value={datos.email} onChange={cambiar("email")} error={errores.email} required />
        <Campo etiqueta="Teléfono" type="tel" autoComplete="tel" value={datos.telefono} onChange={cambiar("telefono")} error={errores.telefono} required />
        <Campo
          etiqueta="Contraseña"
          type="password"
          autoComplete="new-password"
          ayuda="Al menos 10 caracteres."
          value={datos.password}
          onChange={cambiar("password")}
          error={errores.password}
          required
        />
        <div className="grid grid-cols-[7rem_1fr] gap-4">
          <Selector
            etiqueta="Documento"
            opciones={TIPOS_DOCUMENTO}
            value={fiscales.tipoDocumento}
            onChange={(e) => setFiscales((f) => ({ ...f, tipoDocumento: e.target.value as TipoDocumento }))}
          />
          <Campo
            etiqueta={fiscales.tipoDocumento === "DNI" ? "Número de DNI" : "Número de CUIT / CUIL"}
            inputMode="numeric"
            ayuda="Opcional. Podés cargarlo después."
            value={fiscales.numero}
            onChange={(e) => setFiscales((f) => ({ ...f, numero: e.target.value }))}
            error={errores["datosFiscales.numero"] ?? errores["datosFiscales.tipoDocumento"]}
          />
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={conFiscales} onChange={(e) => setConFiscales(e.target.checked)} className="size-4 accent-tinta" />
          Cargar ahora los datos para facturar (podés hacerlo después)
        </label>
        {conFiscales ? (
          <fieldset className="flex flex-col gap-6">
            <legend className="sr-only">Datos para facturar</legend>
            <Selector
              etiqueta="Condición frente al IVA"
              opciones={CONDICIONES_IVA}
              value={fiscales.condicionIva}
              onChange={(e) => setFiscales((f) => ({ ...f, condicionIva: e.target.value }))}
            />
            <Campo etiqueta="Razón social" value={fiscales.razonSocial} onChange={(e) => setFiscales((f) => ({ ...f, razonSocial: e.target.value }))} />
          </fieldset>
        ) : null}
        {error ? (
        <Aviso>
          {error}
          {existente ? (
            <>
              {" "}
              <Link href={`/login?presupuesto=${encodeURIComponent(tokenPresupuesto)}`} className="underline">
                Iniciar sesión
              </Link>
            </>
          ) : null}
        </Aviso>
        ) : null}
        <Boton type="submit" cargando={cargando}>
          {prellenado ? "Confirmar y crear cuenta" : "Crear cuenta"}
        </Boton>
      </form>
    </>
  );
}
