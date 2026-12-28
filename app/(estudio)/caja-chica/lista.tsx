"use client";

// Spec 011 RF-1, RF-4 (CA-4.2): fondos de caja chica por obra con su saldo.
// Arquitecta y Administración ven todos; el Diseñador, solo los suyos (lo
// filtra la API). Administración ve además "Por reintegrar" y asigna fondos.
import Link from "next/link";
import { useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EstadoObra, FondoCajaChica, PendientesCajaChica } from "@/lib/api/tipos";
import { nombrePersona, saldoNegativo, sumarMontos } from "@/lib/caja-chica";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { gestionaCajaChica } from "@/lib/perfiles";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";
import { AsignarFondo } from "./asignar";

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function ListaFondos() {
  const { api, usuario } = useSesion();
  const gestiona = gestionaCajaChica(usuario?.perfil ?? "CLIENTE");
  const cargar = useCallback(() => pedir<FondoCajaChica[]>(api.GET("/caja-chica")), [api]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [asignando, setAsignando] = useState(false);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etiqueta text-salvia">Estudio</p>
          <h1 className="font-serif text-4xl">Caja chica</h1>
          <p className="text-sm text-tinta/70">Fondos para gastos menores de cada obra. Se reponen con los gastos aprobados que tienen recibo.</p>
        </div>
        {gestiona && !asignando ? (
          <button
            type="button"
            onClick={() => setAsignando(true)}
            className="etiqueta min-h-11 bg-tinta px-6 py-3 text-marfil hover:bg-salvia"
          >
            Asignar fondo
          </button>
        ) : null}
      </header>

      {gestiona && asignando ? (
        <AsignarFondo conFondo={(datos ?? []).map((f) => f.obra.id)} alCerrar={() => setAsignando(false)} alAsignar={recargar} />
      ) : null}

      {gestiona ? <PorReintegrar /> : null}

      {error ? <Aviso>{error}</Aviso> : null}
      {cargando && !datos ? <p role="status">Cargando…</p> : null}
      {datos && !datos.length ? (
        gestiona ? (
          <EstadoVacio titulo="Todavía no hay fondos" pista="Asigná un fondo a una obra para que su responsable cargue los gastos." />
        ) : (
          <EstadoVacio
            titulo="No sos responsable de ningún fondo"
            pista="Cuando Administración te asigne la caja chica de una obra, la vas a ver acá."
          />
        )
      ) : null}
      {datos?.length ? (
        <section aria-label="Fondos" className="flex flex-col gap-3">
          <h2 className="text-2xl">Fondos</h2>
          <ul className="grid gap-4 lg:grid-cols-2">
            {datos.map((f) => (
              <TarjetaFondo key={f.id} fondo={f} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function TarjetaFondo({ fondo: f }: { fondo: FondoCajaChica }) {
  const negativo = saldoNegativo(f.resumen.saldo);
  const pendientes = [
    f.pendientes.porAprobar ? plural(f.pendientes.porAprobar, "gasto por aprobar", "gastos por aprobar") : null,
    f.pendientes.porReintegrar ? plural(f.pendientes.porReintegrar, "gasto por reintegrar", "gastos por reintegrar") : null,
  ].filter(Boolean);
  return (
    <li aria-label={f.obra.nombre} className="flex flex-col gap-3 border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`/caja-chica/${f.obra.id}`} className="font-serif text-2xl underline underline-offset-4">
          {f.obra.nombre}
        </Link>
        <span className="text-xs text-tinta/60">{NOMBRE_ESTADO_OBRA[f.obra.estado as EstadoObra] ?? f.obra.estado}</span>
      </div>
      <p className="text-sm">
        Responsable: {nombrePersona(f.responsable)} <span className="text-tinta/60">({NOMBRE_PERFIL[f.responsable.perfil]})</span>
      </p>
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="etiqueta text-tinta/60">Asignado</dt>
          <dd className="tabular-nums">{montoParaMostrar(f.resumen.asignado)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Gastado</dt>
          <dd className="tabular-nums">{montoParaMostrar(f.resumen.gastado.total)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Reintegrado</dt>
          <dd className="tabular-nums">{montoParaMostrar(f.resumen.reintegrado)}</dd>
        </div>
        <div>
          <dt className="etiqueta text-tinta/60">Saldo</dt>
          <dd className="font-medium tabular-nums">{montoParaMostrar(f.resumen.saldo)}</dd>
        </div>
      </dl>
      {negativo ? <Aviso>El responsable puso plata propia: el saldo está en {montoParaMostrar(f.resumen.saldo)}.</Aviso> : null}
      {pendientes.length ? <p className="text-sm text-tinta/70">{pendientes.join(" · ")}</p> : null}
    </li>
  );
}

/** CA-4.1: gastos aprobados que esperan el reintegro, por obra (Administración). */
function PorReintegrar() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<PendientesCajaChica[]>(api.GET("/caja-chica/pendientes")), [api]);
  const { datos } = useCarga(cargar);
  if (!datos) return null;
  return (
    <section aria-label="Por reintegrar" className="flex flex-col gap-3">
      <h2 className="text-2xl">Por reintegrar</h2>
      {datos.length ? (
        <ul className="divide-y border-y">
          {datos.map((p) => (
            <li key={p.fondoId} className="flex flex-wrap justify-between gap-4 py-2">
              <Link href={`/caja-chica/${p.obra.id}`} className="underline underline-offset-4">
                {p.obra.nombre}
              </Link>
              <span className="text-sm text-tinta/70">
                {plural(p.gastos.length, "gasto aprobado", "gastos aprobados")} ·{" "}
                <span className="tabular-nums">{montoParaMostrar(sumarMontos(p.gastos.map((g) => g.monto)))}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">No hay gastos aprobados esperando el reintegro.</p>
      )}
    </section>
  );
}
