"use client";

import { type ChangeEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Seccion } from "@/components/ui/seccion";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { Usuario } from "@/lib/api/tipos";
import { useSesion } from "@/lib/sesion/sesion";

const MAXIMO = 2 * 1024 * 1024;

/** CA-7.3: firma digitalizada de la Arquitecta para los documentos. */
export function Firma({ yo, alGuardar }: { yo: Usuario; alGuardar: (u: Usuario) => void }) {
  const { api } = useSesion();
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [cargando, setCargando] = useState(false);

  async function subir(ev: ChangeEvent<HTMLInputElement>) {
    const archivo = ev.target.files?.[0];
    ev.target.value = "";
    if (!archivo) return;
    if (!["image/png", "image/jpeg"].includes(archivo.type) || archivo.size > MAXIMO) {
      setMensaje({ tipo: "error", texto: "La firma debe ser una imagen PNG o JPG de hasta 2 MB." });
      return;
    }
    const formulario = new FormData();
    formulario.append("archivo", archivo);
    setCargando(true);
    setMensaje(null);
    try {
      const u = await pedir<Usuario>(
        api.PUT("/yo/firma", { body: formulario as never, bodySerializer: (b: unknown) => b as FormData }),
      );
      alGuardar(u);
      setMensaje({ tipo: "exito", texto: "Guardamos tu firma." });
    } catch (e) {
      setMensaje({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setCargando(false);
    }
  }

  return (
    <Seccion titulo="Firma" descripcion="Se usa en presupuestos, actas y certificados. PNG o JPG, fondo blanco o transparente.">
      <p className="text-sm">{yo.firmaCargada ? "Tenés una firma cargada." : "Todavía no cargaste tu firma."}</p>
      <label className="etiqueta inline-flex cursor-pointer self-start border border-tinta px-6 py-3 hover:border-salvia hover:text-salvia">
        {cargando ? "Subiendo…" : yo.firmaCargada ? "Reemplazar firma" : "Subir firma"}
        <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => void subir(e)} disabled={cargando} />
      </label>
      {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
    </Seccion>
  );
}
