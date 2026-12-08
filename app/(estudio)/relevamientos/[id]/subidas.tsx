"use client";

import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { type DetailedError, Upload } from "tus-js-client";
import { BASE_URL_POR_DEFECTO } from "@/lib/api/cliente";
import { useSesion } from "@/lib/sesion/sesion";
import { ColaSubidas, comprimir, type Destino, metadatosTus, tipoParaSubir } from "@/lib/subidas";

type Pendiente = { archivo: File; destino: Destino; alTerminar: () => void };

type Subidor = {
  cola: ColaSubidas;
  subir: (archivos: FileList | File[], destino: Destino, etiqueta: string, alTerminar: () => void) => void;
  reintentar: (id: string) => void;
};

const Contexto = createContext<Subidor | null>(null);

function textoError(e: Error): string {
  const status = (e as DetailedError).originalResponse?.getStatus();
  if (status === 413) return "Supera los 25 MB.";
  if (status === 415) return "Tipo de archivo no admitido.";
  if (status === 403 || status === 401) return "Sin permiso: volvé a iniciar sesión.";
  if (status === 404) return "Ya no existe el destino.";
  return "Se cortó la conexión. Reintentá cuando tengas señal.";
}

/**
 * CA-5.3: las fotos se comprimen en el celular y suben por tus, que reintenta
 * solo y retoma desde el último byte; la cola muestra el estado de cada una.
 */
export function ProveedorSubidas({ children }: { children: ReactNode }) {
  const { token } = useSesion();
  const cola = useMemo(() => new ColaSubidas(), []);
  const pendientes = useRef(new Map<string, Pendiente>());

  const subidor = useMemo<Subidor>(() => {
    async function enviar(id: string) {
      const p = pendientes.current.get(id);
      if (!p) return;
      cola.actualizar(id, { estado: "subiendo", progreso: 0 });
      const tipo = tipoParaSubir(p.archivo.type);
      if (!tipo) return cola.actualizar(id, { estado: "error", error: "Tipo de archivo no admitido." });
      // Se comprime una vez: el reintento reusa el archivo ya comprimido (y retoma por huella).
      if (tipo.comprimir && (p.archivo.type !== "image/jpeg" || p.archivo.size > 1_500_000))
        p.archivo = await comprimir(p.archivo).catch(() => p.archivo);
      const archivo = p.archivo;
      cola.actualizar(id, { nombre: archivo.name });
      const subida = new Upload(archivo, {
        endpoint: `${BASE_URL_POR_DEFECTO}/archivos/subidas`,
        chunkSize: 5 * 1024 * 1024,
        retryDelays: [0, 2_000, 5_000, 15_000, 30_000, 60_000],
        metadata: metadatosTus({ ...p.destino, nombre: archivo.name, tipo: archivo.type }),
        storeFingerprintForResuming: true,
        removeFingerprintOnSuccess: true,
        onBeforeRequest: (req) => {
          const t = token();
          if (t) req.setHeader("Authorization", `Bearer ${t}`);
        },
        onProgress: (enviados, total) => cola.actualizar(id, { progreso: total ? enviados / total : 0 }),
        onError: (e) => cola.actualizar(id, { estado: "error", error: textoError(e) }),
        onSuccess: () => {
          cola.actualizar(id, { estado: "lista", progreso: 1 });
          pendientes.current.delete(id);
          p.alTerminar();
        },
      });
      const previas = await subida.findPreviousUploads().catch(() => []);
      if (previas.length) subida.resumeFromPreviousUpload(previas[0]);
      subida.start();
    }

    return {
      cola,
      subir(archivos, destino, etiqueta, alTerminar) {
        for (const archivo of Array.from(archivos)) {
          const id = cola.agregar({ nombre: archivo.name, destino: etiqueta });
          pendientes.current.set(id, { archivo, destino, alTerminar });
          void enviar(id);
        }
      },
      reintentar: (id) => void enviar(id),
    };
  }, [cola, token]);

  return <Contexto value={subidor}>{children}</Contexto>;
}

export function useSubidor(): Subidor {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSubidor fuera de ProveedorSubidas");
  return s;
}

/** Cola visible, fija abajo en el celular mientras haya algo pendiente o recién subido. */
export function ColaVisible() {
  const { cola, reintentar } = useSubidor();
  const items = useSyncExternalStore(cola.suscribir, cola.obtener, cola.obtener);
  const pendientes = items.filter((i) => i.estado !== "lista").length;
  // Con todo subido se cierra sola: en el celular no tapa el formulario.
  useEffect(() => {
    if (items.length === 0 || pendientes > 0) return;
    const t = setTimeout(() => cola.limpiarListas(), 4_000);
    return () => clearTimeout(t);
  }, [cola, items.length, pendientes]);
  if (items.length === 0) return null;
  return (
    <aside
      aria-label="Subidas"
      className="fixed inset-x-0 bottom-0 z-20 max-h-[40vh] overflow-y-auto border-t bg-blanco px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.05)] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96 sm:border"
    >
      <div className="mb-2 flex items-center justify-between">
        <p className="etiqueta text-tinta/60" role="status">
          {pendientes ? `Subiendo ${pendientes} ${pendientes === 1 ? "archivo" : "archivos"}` : "Todo subido"}
        </p>
        {pendientes === 0 ? (
          <button type="button" className="min-h-11 min-w-11 shrink-0 text-xs underline underline-offset-4" onClick={() => cola.limpiarListas()}>
            Cerrar
          </button>
        ) : null}
      </div>
      <ul className="flex flex-col gap-2">
        {items.map((i) => (
          <li key={i.id} className="text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">
                {i.nombre} <span className="text-xs text-tinta/55">· {i.destino}</span>
              </span>
              {i.estado === "lista" ? (
                <span className="text-xs text-salvia">Listo</span>
              ) : i.estado === "error" ? (
                <button type="button" className="min-h-11 min-w-11 shrink-0 text-xs underline underline-offset-4" onClick={() => reintentar(i.id)}>
                  Reintentar
                </button>
              ) : (
                <span className="text-xs text-tinta/55">{Math.round(i.progreso * 100)}%</span>
              )}
            </div>
            {i.estado === "error" ? <p className="text-xs text-tinta">{i.error}</p> : null}
            {i.estado === "subiendo" || i.estado === "esperando" ? (
              <div className="mt-1 h-0.5 bg-tinta/10" aria-hidden>
                <div className="h-full bg-tinta transition-[width]" style={{ width: `${Math.round(i.progreso * 100)}%` }} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </aside>
  );
}
