"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { CarpetaObra, CondicionesInicio, LiquidacionCancelacion } from "@/lib/api/tipos";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { diaParaMostrar } from "@/lib/cobros";
import { accionesDisponibles, enlaceDeCondicion, pendienteDeLiquidacion, textoSaldo } from "@/lib/obras";
import { RegistrarDevolucion } from "./registrar-devolucion";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Obra = CarpetaObra["obra"];

/**
 * RF-5, RF-6, RF-7: la Arquitecta ve las condiciones de inicio, inicia,
 * suspende, reanuda o cancela (deslizar para confirmar). Con la obra
 * cancelada, la Arquitecta y Administración ven el saldo por moneda;
 * Administración lo confirma.
 */
export function PanelEstado({ obra, alCambiar }: { obra: Obra; alCambiar: () => Promise<void> }) {
  const { usuario } = useSesion();
  const esArquitecta = usuario?.perfil === "ARQUITECTA";
  const acciones = esArquitecta ? accionesDisponibles(obra.estado) : [];
  return (
    <section aria-label="Estado de la obra" className="flex flex-col gap-6 border-t pt-6">
      <h2 className="text-xl">Estado de la obra</h2>
      {acciones.includes("iniciar") ? <Inicio obra={obra} alCambiar={alCambiar} /> : null}
      {acciones.includes("suspender") ? <Cambio obra={obra} accion="suspender" alCambiar={alCambiar} /> : null}
      {acciones.includes("reanudar") ? <Cambio obra={obra} accion="reanudar" alCambiar={alCambiar} /> : null}
      {acciones.includes("cancelar") ? <Cambio obra={obra} accion="cancelar" alCambiar={alCambiar} /> : null}
      {obra.estado === "CANCELADA" ? <Liquidacion obraId={obra.id} /> : null}
      {!acciones.length && obra.estado !== "CANCELADA" ? (
        <p className="text-sm text-tinta/60">No hay cambios de estado disponibles.</p>
      ) : null}
    </section>
  );
}

function Inicio({ obra, alCambiar }: { obra: Obra; alCambiar: () => Promise<void> }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<CondicionesInicio>(api.GET("/obras/{id}/condiciones-inicio", { params: { path: { id: obra.id } } })),
    [api, obra.id],
  );
  const { datos, error, recargar } = useCarga(cargar);
  const [falla, setFalla] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function iniciar() {
    setEnviando(true);
    setFalla(null);
    try {
      await pedir(api.POST("/obras/{id}/iniciar", { params: { path: { id: obra.id } }, body: { version: obra.version } }));
      await alCambiar();
    } catch (e) {
      setFalla(mensajeDeError(e));
      if (e instanceof ErrorApi && e.codigo === "CONDICIONES_INICIO_INCUMPLIDAS") await recargar();
    } finally {
      setEnviando(false);
    }
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status">Revisando condiciones…</p>;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="etiqueta text-tinta/60">Para iniciar la obra</h3>
      <ul aria-label="Condiciones de inicio" className="flex flex-col gap-2">
        {datos.condiciones.map((c) => (
          <li key={c.codigo} className="flex items-center gap-3">
            <span aria-hidden className={c.cumplida ? "text-salvia" : "text-tinta/40"}>
              {c.cumplida ? "✓" : "○"}
            </span>
            <span className={c.cumplida ? "" : "font-medium"}>{c.descripcion}</span>
            <span className="sr-only">{c.cumplida ? "(cumplida)" : "(pendiente)"}</span>
            {!c.cumplida ? (
              <Link href={enlaceDeCondicion(c.enlace)} className="text-sm underline underline-offset-4">
                Resolver
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
      {falla ? <Aviso>{falla}</Aviso> : null}
      <div>
        <Boton disabled={!datos.puedeIniciar} cargando={enviando} onClick={() => void iniciar()}>
          Iniciar la obra
        </Boton>
      </div>
    </div>
  );
}

const TEXTOS = {
  suspender: { titulo: "Suspender", deslizar: "Deslizá para suspender la obra" },
  reanudar: { titulo: "Reanudar", deslizar: "Deslizá para reanudar la obra" },
  cancelar: { titulo: "Cancelar la obra", deslizar: "Deslizá para cancelar la obra" },
} as const;

function Cambio({
  obra,
  accion,
  alCambiar,
}: {
  obra: Obra;
  accion: "suspender" | "reanudar" | "cancelar";
  alCambiar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  // Desmarcada: un motivo interno no le llega al cliente por descuido (Constitución II).
  const [visibleCliente, setVisibleCliente] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const t = TEXTOS[accion];

  async function confirmar() {
    if (!motivo.trim()) return setError("Indicá el motivo.");
    setEnviando(true);
    setError(null);
    const path = { params: { path: { id: obra.id } } };
    const base = { version: obra.version, motivo: motivo.trim() };
    try {
      if (accion === "suspender")
        await pedir(api.POST("/obras/{id}/suspender", { ...path, body: { ...base, visibleCliente } }));
      else if (accion === "reanudar") await pedir(api.POST("/obras/{id}/reanudar", { ...path, body: base }));
      else await pedir(api.POST("/obras/{id}/cancelar", { ...path, body: base }));
      await alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  if (!abierto)
    return (
      <div>
        <Boton variante={accion === "cancelar" ? "texto" : "secundario"} onClick={() => setAbierto(true)}>
          {t.titulo}
        </Boton>
      </div>
    );
  return (
    <div className="flex flex-col gap-3 border p-4" aria-label={t.titulo}>
      <h3 className="text-lg">{t.titulo}</h3>
      {accion === "cancelar" ? (
        <p className="text-sm text-tinta/70">
          Se cierran las tareas abiertas, se avisa a todos y Administración recibe el saldo con el cliente para confirmarlo. No se puede
          deshacer.
        </p>
      ) : null}
      <AreaTexto etiqueta="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} required />
      {accion === "suspender" ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={visibleCliente} onChange={(e) => setVisibleCliente(e.target.checked)} />
          El cliente ve el motivo
        </label>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      <Deslizar etiqueta={t.deslizar} disabled={!motivo.trim()} cargando={enviando} alConfirmar={() => void confirmar()} />
      <div>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Volver
        </Boton>
      </div>
    </div>
  );
}

function Liquidacion({ obraId }: { obraId: string }) {
  const { api, usuario } = useSesion();
  const esAdministracion = usuario?.perfil === "ADMINISTRACION";
  const cargar = useCallback(
    () => pedir<LiquidacionCancelacion[]>(api.GET("/obras/{id}/liquidacion-cancelacion", { params: { path: { id: obraId } } })),
    [api, obraId],
  );
  const { datos, error, recargar } = useCarga(cargar);
  const [falla, setFalla] = useState<string | null>(null);
  const [devolviendo, setDevolviendo] = useState<LiquidacionCancelacion["moneda"] | null>(null);

  async function confirmar(moneda: LiquidacionCancelacion["moneda"]) {
    setFalla(null);
    try {
      await pedir(
        api.POST("/obras/{id}/liquidacion-cancelacion/confirmar", { params: { path: { id: obraId } }, body: { moneda } }),
      );
      await recargar();
    } catch (e) {
      setFalla(mensajeDeError(e));
    }
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status">Cargando el saldo…</p>;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="etiqueta text-tinta/60">Saldo con el cliente</h3>
      {falla ? <Aviso>{falla}</Aviso> : null}
      {datos.map((l) => (
        <div key={l.id} className="flex flex-col gap-2 border p-4" aria-label={`Saldo en ${l.moneda}`}>
          <dl className="grid grid-cols-2 gap-1 text-sm">
            <dt>Cobrado</dt>
            <dd className="text-right tabular-nums">{montoParaMostrar(l.cobrado, l.moneda)}</dd>
            <dt>Ejecutado</dt>
            <dd className="text-right tabular-nums">{montoParaMostrar(l.ejecutado, l.moneda)}</dd>
            <dt>Comprometido</dt>
            <dd className="text-right tabular-nums">{montoParaMostrar(l.comprometido, l.moneda)}</dd>
            <dt>Gastos del cliente</dt>
            <dd className="text-right tabular-nums">{montoParaMostrar(l.gastos, l.moneda)}</dd>
            <dt className="font-medium">{textoSaldo(l.sentido)}</dt>
            <dd className="text-right font-medium tabular-nums">{montoParaMostrar(l.saldo.replace("-", ""), l.moneda)}</dd>
          </dl>
          {l.estado === "SALDADA" ? <p className="text-sm text-salvia">Saldado {fechaHora(l.saldadaEn)}</p> : null}
          {l.devolucion ? (
            <p className="text-sm">
              Devuelto el {diaParaMostrar(l.devolucion.fecha)} ({l.devolucion.medio === "EFECTIVO" ? "efectivo" : "transferencia"}).{" "}
              <Boton
                variante="texto"
                onClick={() => {
                  const id = l.devolucion!.id;
                  void abrirArchivo(() => api.GET("/devoluciones/{id}/pdf", { params: { path: { id } }, parseAs: "blob" })).catch((e) =>
                    setFalla(mensajeDeError(e)),
                  );
                }}
              >
                Constancia {l.devolucion.numero}
              </Boton>
            </p>
          ) : null}
          {l.estado === "CONFIRMADA" ? (
            <>
              <p className="text-sm text-salvia">Confirmado {fechaHora(l.confirmadoEn)}</p>
              <p className="text-sm text-tinta/70">{pendienteDeLiquidacion(l)}</p>
              {esAdministracion && l.sentido === "DEVOLVER" ? (
                devolviendo === l.moneda ? (
                  <RegistrarDevolucion
                    obraId={obraId}
                    liquidacion={l}
                    alCerrar={() => setDevolviendo(null)}
                    alRegistrar={async () => {
                      setDevolviendo(null);
                      await recargar();
                    }}
                  />
                ) : (
                  <Boton variante="secundario" className="self-start" onClick={() => setDevolviendo(l.moneda)}>
                    Registrar la devolución
                  </Boton>
                )
              ) : null}
            </>
          ) : l.estado === "SALDADA" ? null : esAdministracion ? (
            <Deslizar etiqueta={`Deslizá para confirmar el saldo en ${l.moneda}`} alConfirmar={() => void confirmar(l.moneda)} />
          ) : (
            <p className="text-sm text-tinta/60">Pendiente de confirmación de Administración.</p>
          )}
        </div>
      ))}
    </div>
  );
}
