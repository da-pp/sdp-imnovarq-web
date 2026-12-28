"use client";

// Spec 010 (CA-1.2): elegir un archivo y subirlo por tus como las fotos de la
// 007 (comprimido si es imagen, con subida que se retoma).
import { useState } from "react";
import { subirArchivoMateriales } from "@/components/materiales/subir";
import {
  type DestinoCajaChica,
  type DestinoEncargos,
  type DestinoGastosCliente,
  type DestinoIncidencias,
  type DestinoLegajos,
  type DestinoTerminaciones,
  soloImagenes,
} from "@/lib/subidas";
import { useSesion } from "@/lib/sesion/sesion";

const IMAGENES = "image/jpeg,image/png,image/webp";
const CON_PDF = `${IMAGENES},application/pdf`;

/**
 * Botón de archivo que sube al elegir y devuelve el id del archivo ya
 * registrado. Muestra el progreso y el error con su reintento.
 */
export function SubirArchivo({
  etiqueta,
  destino,
  alSubir,
  variante = "secundario",
}: {
  etiqueta: string;
  destino: DestinoLegajos | DestinoCajaChica | DestinoGastosCliente | DestinoTerminaciones | DestinoEncargos | DestinoIncidencias;
  alSubir: (archivoId: string, nombre: string) => void;
  variante?: "principal" | "secundario";
}) {
  const { token } = useSesion();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [progreso, setProgreso] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function subir(a: File) {
    setArchivo(a);
    setError(null);
    setProgreso(0);
    try {
      const id = await subirArchivoMateriales({ archivo: a, destino, token, alProgresar: setProgreso });
      setProgreso(null);
      alSubir(id, a.name);
    } catch (e) {
      setProgreso(null);
      setError(e instanceof Error ? e.message : "No se pudo subir.");
    }
  }

  const estilo = variante === "principal" ? "bg-tinta text-marfil hover:bg-salvia" : "border border-tinta hover:border-salvia hover:text-salvia";
  return (
    <div className="flex flex-col gap-1">
      <label className={`etiqueta flex min-h-11 cursor-pointer items-center justify-center px-6 py-3 ${estilo}`}>
        {progreso != null ? `Subiendo… ${Math.round(progreso * 100)}%` : etiqueta}
        <input
          type="file"
          accept={soloImagenes(destino.entidad) ? IMAGENES : CON_PDF}
          className="sr-only"
          disabled={progreso != null}
          onChange={(ev) => {
            const a = ev.target.files?.[0];
            ev.target.value = "";
            if (a) void subir(a);
          }}
        />
      </label>
      {error && archivo ? (
        <p role="alert" className="text-xs">
          {error}{" "}
          <button type="button" className="min-h-11 underline" onClick={() => void subir(archivo)}>
            Reintentar
          </button>
        </p>
      ) : null}
    </div>
  );
}
