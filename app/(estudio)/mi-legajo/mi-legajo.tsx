"use client";

// Spec 010 RF-4 y CA-1.4: mi legajo en lectura (lo completa Administración).
// El contratista edita teléfono (con PATCH /yo, H2), nombre de fantasía y
// pide el cambio de CBU (CA-4.1). El diseñador solo lo lee.
import Link from "next/link";
import { type FormEvent, useCallback, useState } from "react";
import { SeccionAyudantes } from "@/components/legajos/ayudantes";
import { SeccionFiscal, SeccionGremios, SeccionHistorial, SeccionIdentidad } from "@/components/legajos/datos";
import { SeccionDocumentos } from "@/components/legajos/documentos";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { LegajoCompleto } from "@/lib/api/tipos";
import { textoFaltantes, textoHabilitacion } from "@/lib/legajos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { CambiarMiCbu } from "./cambiar-cbu";

export function MiLegajo() {
  const { api, usuario } = useSesion();
  const cargar = useCallback(() => pedir<LegajoCompleto>(api.GET("/mi-legajo")), [api]);
  const { datos: l, setDatos, error, recargar } = useCarga(cargar);
  const contratista = usuario?.perfil === "CONTRATISTA";

  if (error) return <Aviso>{error}</Aviso>;
  if (!l)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  const habilitacion = textoHabilitacion(l);
  const faltan = textoFaltantes(l.faltantes);
  const nada = () => undefined;

  return (
    <div className="flex flex-col gap-2">
      <header className="flex flex-col gap-2 pb-4">
        <h1 className="font-serif text-4xl">Mi legajo</h1>
        {habilitacion ? <p className={l.habilitado ? "text-salvia" : "font-medium"}>{habilitacion}</p> : null}
        {faltan ? <p className="text-sm text-tinta/70">{faltan} Lo completa Administración: escribiles si te falta algo.</p> : null}
        {contratista ? (
          <Link href="/mi-credencial" className="etiqueta inline-flex min-h-11 items-center self-start bg-tinta px-6 py-3 text-marfil hover:bg-salvia">
            Ver mi credencial
          </Link>
        ) : null}
      </header>
      <SeccionIdentidad l={l} editable={false} alGuardar={nada} extra={contratista ? <MisDatos l={l} alGuardar={recargar} /> : null} />
      <SeccionFiscal
        l={l}
        editable={false}
        alGuardar={nada}
        extra={contratista ? <CambiarMiCbu pendiente={l.cambioCbuPendiente} alPedir={recargar} /> : null}
      />
      {l.usuario.perfil === "CONTRATISTA" ? (
        <>
          <SeccionGremios l={l} editable={false} alGuardar={nada} gremios={[]} />
          <SeccionDocumentos l={l} editable={false} alCargar={setDatos} />
          <SeccionAyudantes l={l} editable={false} alCambiar={nada} />
          <SeccionHistorial l={l} />
        </>
      ) : null}
    </div>
  );
}

/** CA-4.1: teléfono y nombre de fantasía (el CBU va por un pedido de cambio). */
function MisDatos({ l, alGuardar }: { l: LegajoCompleto; alGuardar: () => Promise<void> }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [telefono, setTelefono] = useState(l.usuario.telefono ?? "");
  const [fantasia, setFantasia] = useState(l.nombreFantasia ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!abierto)
    return (
      <div>
        <Boton
          variante="secundario"
          onClick={() => {
            setTelefono(l.usuario.telefono ?? "");
            setFantasia(l.nombreFantasia ?? "");
            setError(null);
            setAbierto(true);
          }}
        >
          Editar teléfono o nombre de fantasía
        </Boton>
      </div>
    );

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    const tel = telefono.trim();
    const fan = fantasia.trim();
    if (tel && tel.length < 5) return setError("El teléfono es muy corto.");
    setGuardando(true);
    setError(null);
    try {
      if (tel !== (l.usuario.telefono ?? "")) await pedir(api.PATCH("/yo", { body: { telefono: tel || null } }));
      if (fan !== (l.nombreFantasia ?? "")) await pedir(api.PATCH("/mi-legajo", { body: { version: l.version, nombreFantasia: fan || null } }));
      setAbierto(false);
      await alGuardar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={(ev) => void guardar(ev)} className="flex flex-col gap-4 border-l-2 border-salvia pl-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Teléfono" type="tel" autoComplete="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        <Campo etiqueta="Nombre de fantasía (opcional)" value={fantasia} onChange={(e) => setFantasia(e.target.value)} />
      </div>
      <Aviso>{error}</Aviso>
      <div className="flex gap-3">
        <Boton type="submit" cargando={guardando}>
          Guardar
        </Boton>
        <Boton type="button" variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
