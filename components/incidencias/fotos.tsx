"use client";

// Spec 015 (regla 1, H3): fotos de una incidencia o un reclamo. Se suben por
// tus antes del alta o de la resolución (comprimidas, sin EXIF ni ubicación,
// como las de la 007) y se referencian por id. Muestra la cola visible con
// progreso, error y reintento.
import { useEffect, useState } from "react";
import { subirArchivoMateriales } from "@/components/materiales/subir";
import { FOTOS_MAX } from "@/lib/incidencias";
import { useSesion } from "@/lib/sesion/sesion";
import type { DestinoIncidencias } from "@/lib/subidas";

type Foto = { clave: string; nombre: string; archivo: File; url: string; progreso: number; id?: string; error?: string };

/** Elegir o sacar fotos (cámara en el celular); avisa los ids ya subidos. */
export function SubirFotos({
  destino,
  alCambiar,
  etiqueta = "Agregar fotos",
  error,
}: {
  destino: DestinoIncidencias;
  alCambiar: (ids: string[], subiendo: boolean) => void;
  etiqueta?: string;
  error?: string;
}) {
  const { token } = useSesion();
  const [fotos, setFotos] = useState<Foto[]>([]);

  useEffect(() => {
    alCambiar(
      fotos.flatMap((f) => (f.id ? [f.id] : [])),
      fotos.some((f) => !f.id && !f.error),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fotos]);

  useEffect(() => () => fotos.forEach((f) => URL.revokeObjectURL(f.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const actualizar = (clave: string, c: Partial<Foto>) => setFotos((fs) => fs.map((f) => (f.clave === clave ? { ...f, ...c } : f)));

  async function subirUna(f: Foto) {
    actualizar(f.clave, { error: undefined, progreso: 0 });
    try {
      const id = await subirArchivoMateriales({ archivo: f.archivo, destino, token, alProgresar: (p) => actualizar(f.clave, { progreso: p }) });
      actualizar(f.clave, { id, progreso: 1 });
    } catch (e) {
      actualizar(f.clave, { error: e instanceof Error ? e.message : "No se pudo subir." });
    }
  }

  async function agregar(archivos: File[]) {
    const lugar = FOTOS_MAX - fotos.length;
    const nuevas = archivos.slice(0, Math.max(0, lugar)).map((archivo) => ({
      clave: crypto.randomUUID(),
      nombre: archivo.name,
      archivo,
      url: URL.createObjectURL(archivo),
      progreso: 0,
    }));
    setFotos((fs) => [...fs, ...nuevas]);
    for (const n of nuevas) await subirUna(n);
  }

  return (
    <div className="flex flex-col gap-2" data-testid="subir-fotos">
      <label
        className={`etiqueta flex min-h-11 cursor-pointer items-center justify-center border border-tinta px-6 py-3 hover:border-salvia hover:text-salvia ${fotos.length >= FOTOS_MAX ? "pointer-events-none opacity-40" : ""}`}
      >
        {etiqueta}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          multiple
          className="sr-only"
          disabled={fotos.length >= FOTOS_MAX}
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (fs.length) void agregar(fs);
          }}
        />
      </label>
      <p className="text-xs text-tinta/60">De 1 a {FOTOS_MAX} fotos.</p>
      {error ? (
        <p role="alert" className="text-xs">
          {error}
        </p>
      ) : null}
      {fotos.length ? (
        <ul aria-label="Fotos" className="grid grid-cols-3 gap-2">
          {fotos.map((f) => (
            <li key={f.clave} className="relative flex flex-col gap-1" data-testid="foto-subida">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt={f.nombre} className={`aspect-square w-full object-cover ${f.id ? "" : "opacity-50"}`} />
              <button
                type="button"
                aria-label={`Quitar ${f.nombre}`}
                className="absolute top-0 right-0 min-h-11 min-w-11 bg-blanco/80 text-xs"
                onClick={() => {
                  URL.revokeObjectURL(f.url);
                  setFotos((fs) => fs.filter((x) => x.clave !== f.clave));
                }}
              >
                ✕
              </button>
              {f.error ? (
                <p className="text-xs">
                  {f.error}{" "}
                  <button type="button" className="min-h-11 underline" onClick={() => void subirUna(f)}>
                    Reintentar
                  </button>
                </p>
              ) : !f.id ? (
                <span className="text-xs text-tinta/60">{Math.round(f.progreso * 100)}%</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Una foto servida por la API con sesión; al tocarla se abre grande. */
export function FotoApi({ cargar, nombre }: { cargar: () => Promise<{ data?: unknown; response: Response }>; nombre: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    let vivo = true;
    void cargar()
      .then((r) => {
        if (!vivo || !r.response.ok || !(r.data instanceof Blob)) return;
        u = URL.createObjectURL(r.data);
        setUrl(u);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      if (u) URL.revokeObjectURL(u);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" data-testid="foto-incidencia">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={nombre} className="aspect-square w-full object-cover" />
    </a>
  ) : (
    <div className="aspect-square w-full bg-tinta/10" aria-label={nombre} data-testid="foto-incidencia" />
  );
}
