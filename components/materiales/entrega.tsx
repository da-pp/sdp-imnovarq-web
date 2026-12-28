"use client";

// Spec 009: tarjeta de una entrega y su recepción (CA-4.1 a 4.3), compartida
// por el contratista, la Arquitecta y el cliente. Lo que se ve depende de lo
// que la API manda para cada perfil (sin montos para contratista y cliente).
import { useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import { diaParaMostrar } from "@/lib/cobros";
import {
  armarRecepcion,
  type Entrega,
  faltaParaRecibir,
  NOMBRE_ESTADO_ENTREGA,
  NOMBRE_RECEPTOR,
  puedeRecibir,
  textoFranja,
} from "@/lib/materiales";
import { useSesion } from "@/lib/sesion/sesion";
import { subirArchivoMateriales } from "./subir";

const TONO: Record<Entrega["estado"], string> = {
  EN_TRANSITO: "bg-tinta text-marfil",
  RECIBIDO: "bg-salvia/40 text-tinta",
  CON_FALTANTES: "bg-salvia text-blanco",
  CANCELADA: "border border-dashed border-tinta/40 text-tinta/60",
};

export function cuandoLlega(e: Pick<Entrega, "fecha" | "desde" | "hasta">): string {
  if (!e.fecha) return "Sin fecha todavía";
  return `${diaParaMostrar(e.fecha)} · ${textoFranja(e.desde, e.hasta)}`;
}

/** Datos de la entrega; `children` agrega las acciones de cada pantalla. */
export function TarjetaEntrega({ e, children }: { e: Entrega; children?: React.ReactNode }) {
  return (
    <article aria-label={`Entrega ${e.descripcion}`} className="flex flex-col gap-2 border p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium">{e.descripcion}</p>
        <span className={`etiqueta shrink-0 px-2 py-0.5 ${TONO[e.estado]}`}>{NOMBRE_ESTADO_ENTREGA[e.estado]}</span>
      </div>
      <p>{cuandoLlega(e)}</p>
      <p className="text-tinta/70">
        Recibe: {e.contactoExterno ? `${e.contactoExterno.nombre}${e.contactoExterno.telefono ? ` (${e.contactoExterno.telefono})` : ""}` : NOMBRE_RECEPTOR[e.recibe]}
        {e.tipo === "REPOSICION" ? " · Reposición" : e.tipo === "DIRECTA" ? " · Compra del cliente" : ""}
      </p>
      {e.fueraReglamento ? <p className="text-tinta/70">Fuera del horario permitido: {e.motivoFueraReglamento}</p> : null}
      {e.motivoCancelacion ? <p className="text-tinta/70">Cancelada: {e.motivoCancelacion}</p> : null}
      {e.faltantesDetalle ? <p className="text-tinta/70">Faltó: {e.faltantesDetalle}</p> : null}
      {e.pedidos?.some((l) => l.faltante) ? (
        <ul className="text-tinta/70">
          {e.pedidos
            .filter((l) => l.faltante)
            .map((l) => (
              <li key={l.pedidoId}>
                Faltó {l.material}: {l.faltante}
                {l.devolver ? " (para devolver)" : ""}
              </li>
            ))}
        </ul>
      ) : null}
      {children}
    </article>
  );
}

type Subida = { clave: string; nombre: string; progreso: number; error?: string; archivo: File };

/** CA-4.1 a 4.3: fotos obligatorias para Recibido; faltantes por pedido. */
export function Recibir({ e, alCambiar }: { e: Entrega; alCambiar: () => Promise<void> }) {
  const { api, token, usuario } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [fotos, setFotos] = useState<string[]>([]);
  const [subidas, setSubidas] = useState<Subida[]>([]);
  const [faltantes, setFaltantes] = useState<Record<string, { detalle: string; devolver?: boolean }>>({});
  const [libre, setLibre] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!usuario || !puedeRecibir(e, usuario)) return null;
  if (!abierto)
    return (
      <Boton variante="secundario" onClick={() => setAbierto(true)}>
        Recibir
      </Boton>
    );

  const actualizar = (clave: string, c: Partial<Subida>) => setSubidas((s) => s.map((x) => (x.clave === clave ? { ...x, ...c } : x)));
  async function subirUna(n: Subida) {
    actualizar(n.clave, { error: undefined, progreso: 0 });
    try {
      const id = await subirArchivoMateriales({
        archivo: n.archivo,
        destino: { entidad: "entrega-foto", entidadId: e.id },
        token,
        alProgresar: (x) => actualizar(n.clave, { progreso: x }),
      });
      setFotos((f) => [...f, id]);
      setSubidas((s) => s.filter((x) => x.clave !== n.clave));
    } catch (err) {
      actualizar(n.clave, { error: err instanceof Error ? err.message : "No se pudo subir" });
    }
  }

  const cuerpo = armarRecepcion({ version: e.version, fotoIds: fotos, faltantes, libre: e.tipo === "DIRECTA" ? libre : undefined });
  const falta = faltaParaRecibir(cuerpo);

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      await pedir(api.POST("/materiales/entregas/{eid}/recibir", { params: { path: { eid: e.id } }, body: cuerpo }));
      setAbierto(false);
      await alCambiar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Recibir" className="flex flex-col gap-3 border-t pt-3">
      <label className="etiqueta flex min-h-11 cursor-pointer items-center justify-center border border-tinta px-6 py-3">
        Sacar fotos de lo que llegó
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          multiple
          className="sr-only"
          onChange={(ev) => {
            const fs = Array.from(ev.target.files ?? []);
            ev.target.value = "";
            const nuevas = fs.map((archivo) => ({ clave: crypto.randomUUID(), nombre: archivo.name, progreso: 0, archivo }));
            setSubidas((s) => [...s, ...nuevas]);
            void (async () => {
              for (const n of nuevas) await subirUna(n);
            })();
          }}
        />
      </label>
      {fotos.length ? <p>{fotos.length === 1 ? "1 foto lista" : `${fotos.length} fotos listas`}</p> : null}
      {subidas.map((s) => (
        <p key={s.clave} className="flex justify-between gap-2">
          <span className="truncate">{s.nombre}</span>
          {s.error ? (
            <button type="button" className="min-h-11 text-xs underline" onClick={() => void subirUna(s)}>
              Reintentar ({s.error})
            </button>
          ) : (
            <span className="text-xs text-tinta/60">{Math.round(s.progreso * 100)}%</span>
          )}
        </p>
      ))}
      {e.pedidos?.length ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="etiqueta text-tinta/60">¿Faltó algo? Contá qué, por material</legend>
          {e.pedidos
            .filter((l) => !l.faltante)
            .map((l) => (
              <div key={l.pedidoId} className="flex flex-col gap-1">
                <Campo
                  etiqueta={`${l.material} (${Number(l.cantidad).toLocaleString("es-AR")} ${l.unidad ?? ""})`}
                  placeholder="Llegó completo"
                  value={faltantes[l.pedidoId]?.detalle ?? ""}
                  onChange={(ev) => setFaltantes((f) => ({ ...f, [l.pedidoId]: { ...f[l.pedidoId], detalle: ev.target.value } }))}
                />
                {faltantes[l.pedidoId]?.detalle?.trim() ? (
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={faltantes[l.pedidoId]?.devolver ?? false}
                      onChange={(ev) => setFaltantes((f) => ({ ...f, [l.pedidoId]: { ...f[l.pedidoId], devolver: ev.target.checked } }))}
                    />
                    Hay que devolver lo que llegó mal
                  </label>
                ) : null}
              </div>
            ))}
        </fieldset>
      ) : null}
      {e.tipo === "DIRECTA" ? (
        <Campo etiqueta="¿Faltó algo o llegó mal?" placeholder="Llegó todo bien" value={libre} onChange={(ev) => setLibre(ev.target.value)} />
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      {falta ? <p className="text-sm text-tinta/70">{falta}</p> : null}
      <div className="flex gap-2">
        <Boton cargando={enviando} disabled={!!falta || subidas.some((s) => !s.error)} onClick={enviar}>
          {cuerpo.resultado === "RECIBIDO" ? "Marcar recibido" : "Recibido con faltantes"}
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
