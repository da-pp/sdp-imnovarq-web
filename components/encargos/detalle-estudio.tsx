"use client";

// Spec 014 (RF-2 a RF-5, plan §6.10): el detalle del encargo en el estudio.
// Arquitecta: todo, con costo y margen. Administración: lo mismo sin costo ni
// margen (CA-1.2, CA-5.1); registra pagos al proveedor y marca hitos.
// Diseñador: partidas y documentos, sin montos (CA-4.2). Las acciones salen de
// `puedo` y los montos, de la proyección que arma la API.
import Link from "next/link";
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { DocumentosEncargo } from "@/components/encargos/documentos";
import { EntregaEncargo } from "@/components/encargos/entrega";
import { InstalacionEncargo } from "@/components/encargos/instalacion";
import { PagosProveedor } from "@/components/encargos/pagos-proveedor";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CuotaEncargo, EncargoDisenador, EncargoEstudio, ProveedorEstudio } from "@/lib/api/tipos";
import { diaParaMostrar, NOMBRE_ESTADO_CUOTA } from "@/lib/cobros";
import { hitosParaMarcar, margenNegativo, montosPorMoneda, NOMBRE_ESTADO_ENCARGO, textoEntrega, textoPlazo } from "@/lib/encargos";
import { montoParaMostrar, porcentajeParaMostrar } from "@/lib/presupuestos";
import { cuitParaMostrar, proveedoresElegibles } from "@/lib/proveedores";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-3 border-t pt-5">
      <h3 className="text-xl">{titulo}</h3>
      {children}
    </section>
  );
}

type Partida = { id?: string; numero: number; titulo: string; vinietas: string[]; incluye: string[]; noIncluye: string[]; precio?: string; costo?: string; plano: { archivoId: string; nombre: string } | null };

/** Partidas aceptadas con su plano de referencia; montos solo si la proyección los trae. */
export function PartidasEncargo({ encargoId, partidas, moneda }: { encargoId: string; partidas: Partida[]; moneda?: "ARS" | "USD" }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const ver = (archivoId: string) =>
    void abrirArchivo(() => api.GET("/encargos/{id}/archivos/{archivoId}", { params: { path: { id: encargoId, archivoId } }, parseAs: "blob" })).catch(
      (e) => setError(mensajeDeError(e)),
    );
  if (!partidas.length) return <p className="text-sm text-tinta/60">Sin partidas aceptadas.</p>;
  return (
    <>
      {error ? <Aviso>{error}</Aviso> : null}
      <ol aria-label="Partidas del encargo" className="flex flex-col gap-3">
        {partidas.map((x) => (
          <li key={x.numero} className="flex flex-col gap-1 border p-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-base">
                {x.numero}. {x.titulo}
              </span>
              <span className="flex flex-wrap gap-x-4 tabular-nums">
                {x.costo !== undefined ? <span className="text-tinta/60">Costo {montoParaMostrar(x.costo, moneda)}</span> : null}
                {x.precio !== undefined ? <span>Precio {montoParaMostrar(x.precio, moneda)}</span> : null}
              </span>
            </div>
            {x.vinietas.length ? (
              <ul className="list-disc pl-5">
                {x.vinietas.map((v, n) => (
                  <li key={n}>{v}</li>
                ))}
              </ul>
            ) : null}
            {x.incluye.length ? <p>Incluye: {x.incluye.join(" · ")}</p> : null}
            {x.noIncluye.length ? <p className="text-tinta/60">No incluye: {x.noIncluye.join(" · ")}</p> : null}
            {x.plano ? (
              <Boton variante="texto" className="self-start" onClick={() => ver(x.plano!.archivoId)} aria-label={`Ver el plano de ${x.titulo}`}>
                Ver plano ({x.plano.nombre})
              </Boton>
            ) : null}
          </li>
        ))}
      </ol>
    </>
  );
}

export function DetalleEncargoEstudio({ e, obraId, alCambiar }: { e: EncargoEstudio; obraId: string; alCambiar: (texto: string) => Promise<void> }) {
  const { usuario } = useSesion();
  return (
    <article aria-label={`Encargo ${e.titulo}`} className="flex flex-col gap-5 border p-4" data-testid="detalle-encargo">
      <header className="flex flex-col gap-1">
        <p className="etiqueta text-salvia">
          {e.esAdicional ? "Adicional" : "Presupuesto principal"} · {NOMBRE_ESTADO_ENCARGO[e.estado]} · {e.moneda === "USD" ? "Dólares" : "Pesos"}
        </p>
        <h2 className="font-serif text-3xl">{e.titulo}</h2>
        <p className="text-sm text-tinta/60">
          {usuario?.perfil === "ARQUITECTA" ? (
            <Link href={`/presupuestos/${e.presupuesto.id}`} className="underline underline-offset-4">
              Presupuesto {e.presupuesto.codigo}
            </Link>
          ) : (
            <>Presupuesto {e.presupuesto.codigo}</>
          )}{" "}
          · Anticipo acreditado el {diaParaMostrar(e.fechaAnticipo)} · Plazo: {textoPlazo(e.plazo)}
        </p>
      </header>

      <ProveedorEncargo e={e} alCambiar={alCambiar} />

      <Bloque titulo="Entrega">
        <EntregaEncargo e={e} alCambiar={alCambiar} />
      </Bloque>

      <Bloque titulo="Partidas">
        <PartidasEncargo encargoId={e.id} partidas={e.partidas} moneda={e.moneda} />
      </Bloque>

      <Bloque titulo="Plan de cuotas">
        <CuotasEncargo e={e} alCambiar={alCambiar} />
      </Bloque>

      <Bloque titulo="Instalación">
        <InstalacionEncargo e={e} obraId={obraId} alCambiar={alCambiar} />
      </Bloque>

      <Bloque titulo="Planos y especificaciones">
        <DocumentosEncargo encargoId={e.id} documentos={e.documentos} puedoSubir={e.puedo.subirDocumento} alCambiar={alCambiar} />
      </Bloque>

      <Bloque titulo="Pagos al proveedor">
        <PagosProveedor e={e} alCambiar={alCambiar} />
      </Bloque>

      {e.margen ? (
        <Bloque titulo="Margen">
          <div className="flex flex-col gap-3 text-sm" data-testid="margen-encargo">
            <dl className="grid max-w-md grid-cols-2 gap-1">
              <dt className="text-tinta/60">Presupuestado</dt>
              <dd className="text-right tabular-nums">
                {montoParaMostrar(e.margen.presupuestado.monto, e.margen.presupuestado.moneda)}
                {e.margen.presupuestado.porcentaje ? ` (${porcentajeParaMostrar(e.margen.presupuestado.porcentaje)})` : ""}
              </dd>
            </dl>
            {e.margen.real.length ? (
              <table className="max-w-md text-left">
                <caption className="etiqueta pb-1 text-left text-tinta/60">Margen real por moneda</caption>
                <thead className="text-xs text-tinta/60">
                  <tr>
                    <th className="font-normal">Moneda</th>
                    <th className="text-right font-normal">Cobrado</th>
                    <th className="text-right font-normal">Pagado</th>
                    <th className="text-right font-normal">Margen</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {e.margen.real.map((r) => (
                    <tr key={r.moneda} data-testid={`margen-real-${r.moneda}`}>
                      <td>{r.moneda === "USD" ? "Dólares" : "Pesos"}</td>
                      <td className="text-right">{montoParaMostrar(r.cobrado, r.moneda)}</td>
                      <td className="text-right">{montoParaMostrar(r.pagado, r.moneda)}</td>
                      <td className={`text-right ${margenNegativo(r.margen) ? "font-medium" : ""}`}>{montoParaMostrar(r.margen, r.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-tinta/60">Sin cobros ni pagos todavía.</p>
            )}
          </div>
        </Bloque>
      ) : null}

      {e.historial.length ? (
        <Bloque titulo="Historial">
          <ul className="flex flex-col gap-1 text-sm">
            {e.historial.map((h, i) => (
              <li key={i} className="text-tinta/70">
                {fechaHora(h.en)} ·{" "}
                {h.de === null
                  ? `En fabricación${h.fechaNueva ? `, entrega estimada ${diaParaMostrar(h.fechaNueva)}` : ""}`
                  : h.a === "ENTREGADO"
                    ? `Entregado${h.fechaNueva ? ` el ${diaParaMostrar(h.fechaNueva)}` : ""}`
                    : `Entrega del ${diaParaMostrar(h.fechaAnterior)} al ${diaParaMostrar(h.fechaNueva)}`}
                {h.motivo ? ` · ${h.motivo}` : ""}
              </li>
            ))}
          </ul>
        </Bloque>
      ) : null}
    </article>
  );
}

/** H2: el proveedor (solo activos para cambiarlo); el cliente nunca lo ve. */
function ProveedorEncargo({ e, alCambiar }: { e: EncargoEstudio; alCambiar: (texto: string) => Promise<void> }) {
  const [editando, setEditando] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <span>
        Proveedor:{" "}
        {e.proveedor ? (
          <>
            {e.proveedor.nombre}
            {e.proveedor.cuit ? ` · CUIT ${cuitParaMostrar(e.proveedor.cuit)}` : ""}
            {e.proveedor.estado === "INACTIVO" ? " (inactivo)" : ""}
          </>
        ) : (
          "sin elegir"
        )}
      </span>
      {e.puedo.cambiarProveedor && !editando ? (
        <Boton variante="texto" onClick={() => setEditando(true)}>
          {e.proveedor ? "Cambiar proveedor" : "Elegir proveedor"}
        </Boton>
      ) : null}
      {editando ? (
        <CambiarProveedor
          e={e}
          alTerminar={async (t) => {
            setEditando(false);
            await alCambiar(t);
          }}
          alCancelar={() => setEditando(false)}
        />
      ) : null}
    </div>
  );
}

function CambiarProveedor({
  e,
  alTerminar,
  alCancelar,
}: {
  e: EncargoEstudio;
  alTerminar: (texto: string) => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<ProveedorEstudio[]>(api.GET("/proveedores", { params: { query: { estado: "ACTIVO" } } })), [api]);
  const { datos, error: errorCarga } = useCarga(cargar);
  const activos = proveedoresElegibles(datos ?? []);
  const [id, setId] = useState(e.proveedor?.estado === "ACTIVO" ? e.proveedor.id : "");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function guardar() {
    if (!id) return setError("Elegí un proveedor activo.");
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.PATCH("/encargos/{id}/proveedor", { params: { path: { id: e.id } }, body: { version: e.version, proveedorId: id } }));
      await alTerminar("Proveedor del encargo actualizado.");
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-2 border p-3">
      <Selector
        etiqueta="Proveedor"
        value={id}
        onChange={(ev) => setId(ev.target.value)}
        opciones={[{ valor: "", texto: datos ? "Elegí uno" : "Cargando…" }, ...activos.map((p) => ({ valor: p.id, texto: p.nombre }))]}
      />
      {errorCarga ? <Aviso>{errorCarga}</Aviso> : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-3">
        <Boton cargando={ocupado} onClick={() => void guardar()}>
          Guardar proveedor
        </Boton>
        <Boton variante="texto" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </div>
  );
}

/** CA-2.3, CA-3.1: el plan sobre lo aceptado; los hitos de evento se marcan con la ruta de la 004. */
function CuotasEncargo({ e, alCambiar }: { e: EncargoEstudio; alCambiar: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const marcables = new Set(hitosParaMarcar(e.cuotas).map((c) => c.id));

  async function marcar(c: CuotaEncargo) {
    setError(null);
    setOcupado(c.id);
    try {
      await pedir(api.POST("/cuotas/{id}/hito-cumplido", { params: { path: { id: c.id } } }));
      await alCambiar(`Hito "${c.hito ?? c.concepto}" cumplido: la cuota quedó para pagar y se avisó al cliente.`);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid max-w-md grid-cols-2 gap-1 text-sm">
        <dt className="text-tinta/60">Precio aceptado</dt>
        <dd className="text-right tabular-nums">{montoParaMostrar(e.totales.precio, e.moneda)}</dd>
        <dt className="text-tinta/60">Cobrado</dt>
        <dd className="text-right tabular-nums" data-testid="cobrado-encargo">
          {montosPorMoneda(e.totales.cobrado, e.moneda)}
        </dd>
        <dt className="text-tinta/60">Saldo</dt>
        <dd className="text-right tabular-nums" data-testid="saldo-encargo">
          {montosPorMoneda(e.totales.saldo, e.moneda)}
        </dd>
      </dl>
      {error ? <Aviso>{error}</Aviso> : null}
      {e.cuotas.length ? (
        <ol aria-label="Cuotas del encargo" className="divide-y border-y">
          {e.cuotas.map((c) => (
            <li key={c.id} aria-label={`Cuota ${c.numero}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                {c.numero}. {c.concepto}
                <span className="block text-xs text-tinta/55">
                  {c.disparador}
                  {c.fechaPrevista ? ` · vence ${diaParaMostrar(c.fechaPrevista)}` : ""}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-x-4">
                <span className="tabular-nums">{montoParaMostrar(c.monto, c.moneda)}</span>
                <span className="etiqueta border px-2 py-0.5">{NOMBRE_ESTADO_CUOTA[c.estado]}</span>
                {marcables.has(c.id) ? (
                  <Boton variante="secundario" cargando={ocupado === c.id} onClick={() => void marcar(c)}>
                    Marcar hito cumplido
                  </Boton>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-tinta/60">Sin cuotas.</p>
      )}
    </div>
  );
}

/** CA-4.2, H16: el Diseñador de la obra ve partidas y documentos, sin montos. */
export function DetalleEncargoDisenador({ e }: { e: EncargoDisenador }) {
  return (
    <article aria-label={`Encargo ${e.titulo}`} className="flex flex-col gap-5 border p-4" data-testid="detalle-encargo">
      <header className="flex flex-col gap-1">
        <p className="etiqueta text-salvia">{NOMBRE_ESTADO_ENCARGO[e.estado]}</p>
        <h2 className="font-serif text-3xl">{e.titulo}</h2>
        <p className="text-sm text-tinta/60">{textoEntrega({ estado: e.estado, entrega: e.entrega })}</p>
      </header>
      <Bloque titulo="Partidas">
        <PartidasEncargo encargoId={e.id} partidas={e.partidas} />
      </Bloque>
      <Bloque titulo="Planos y especificaciones">
        <DocumentosEncargo encargoId={e.id} documentos={e.documentos} puedoSubir={false} alCambiar={async () => {}} />
      </Bloque>
    </article>
  );
}
