"use client";

import { type FormEvent, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type { Usuario } from "@/lib/api/tipos";
import { type CampoPerfil, camposEditables } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";

const ETIQUETAS: Record<CampoPerfil, string> = {
  nombre: "Nombre",
  apellido: "Apellido",
  telefono: "Teléfono",
  matricula: "Matrícula profesional",
};

/** CA-7.1 y CA-7.3: solo los campos que el perfil puede editar; los cambios quedan en el historial. */
export function Datos({ yo, alGuardar }: { yo: Usuario; alGuardar: (u: Usuario) => void }) {
  const { api } = useSesion();
  const editables = camposEditables(yo.perfil);
  const inicial = Object.fromEntries(editables.map((c) => [c, yo[c] ?? ""])) as Record<CampoPerfil, string>;
  const [valores, setValores] = useState(inicial);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "exito"; texto: string } | null>(null);
  const [cargando, setCargando] = useState(false);

  const cambios = Object.fromEntries(
    editables.filter((c) => valores[c].trim() !== (yo[c] ?? "")).map((c) => [c, valores[c].trim() || null]),
  );
  const hayCambios = Object.keys(cambios).length > 0;

  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    setMensaje(null);
    setErrores({});
    setCargando(true);
    try {
      alGuardar(await pedir<Usuario>(api.PATCH("/yo", { body: cambios as never })));
      setMensaje({ tipo: "exito", texto: "Guardamos tus datos." });
    } catch (e) {
      setErrores(erroresPorCampo(e));
      setMensaje({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setCargando(false);
    }
  }

  return (
    <Seccion
      titulo="Datos"
      descripcion={yo.perfil === "CONTRATISTA" ? "Tus datos personales los gestiona el estudio en tu legajo. Acá podés actualizar tu teléfono." : undefined}
    >
      <form onSubmit={guardar} className="flex flex-col gap-6" noValidate>
        {yo.perfil === "CONTRATISTA" ? (
          <p className="text-sm">
            {yo.nombre} {yo.apellido}
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {editables.map((c) => (
            <Campo
              key={c}
              etiqueta={ETIQUETAS[c]}
              type={c === "telefono" ? "tel" : "text"}
              autoComplete={c === "telefono" ? "tel" : c === "nombre" ? "given-name" : c === "apellido" ? "family-name" : "off"}
              value={valores[c]}
              onChange={(e) => setValores((v) => ({ ...v, [c]: e.target.value }))}
              error={errores[c]}
            />
          ))}
        </div>
        {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
        <Boton type="submit" cargando={cargando} disabled={!hayCambios} className="self-start">
          Guardar
        </Boton>
      </form>
    </Seccion>
  );
}
