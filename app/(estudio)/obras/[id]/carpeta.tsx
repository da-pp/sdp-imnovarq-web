"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { Diseno } from "@/components/diseno/diseno";
import { MaterialesObra } from "@/components/materiales/materiales-obra";
import { HistorialEstados } from "@/components/obras/historial-estados";
import { HitosDeCobro } from "@/components/obras/hitos-cobro";
import { GaleriaObra } from "@/components/obras/galeria";
import { LineaDeTiempoObra } from "@/components/obras/linea-de-tiempo";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { CarpetaObra } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { NOMBRE_ESTADO_OBRA, NOMBRE_PESTANA, type Pestana } from "@/lib/obras";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { PanelEstado } from "./estado/panel-estado";

/** CA-8.1: la carpeta de la obra con las pestañas del perfil. */
export function Carpeta() {
  const { api, usuario } = useSesion();
  const { id } = useParams<{ id: string }>();
  const pedida = useSearchParams().get("pestana") as Pestana | null;
  const cargar = useCallback(
    () => pedir<CarpetaObra>(api.GET("/obras/{id}", { params: { path: { id } } })),
    [api, id],
  );
  const { datos, error, cargando, recargar } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  const { obra, pestanas, resumen } = datos;
  const pestana: Pestana = pedida && pestanas.includes(pedida) ? pedida : "RESUMEN";
  const esArquitecta = usuario?.perfil === "ARQUITECTA";
  // Spec 012 (H15): la cuenta del cliente es una página aparte, enlazada desde el resumen y Pagos.
  const veGastosCliente = esArquitecta || usuario?.perfil === "ADMINISTRACION";
  const enlaceGastos = (
    <Link href={`/obras/${id}/gastos`} className="underline underline-offset-4">
      Gastos del cliente
    </Link>
  );
  // Spec 013 (H19): las terminaciones son una página aparte, enlazada desde el resumen (Arquitecta) y Diseño (Diseñador).
  const enlaceTerminaciones = (
    <Link href={`/obras/${id}/terminaciones`} className="underline underline-offset-4">
      Terminaciones
    </Link>
  );
  // Spec 014 (H17): los encargos a terceros son una página aparte, enlazada desde el resumen (Arquitecta y Administración) y Diseño (Diseñador).
  const enlaceEncargos = (
    <Link href={`/obras/${id}/encargos`} className="underline underline-offset-4">
      Encargos a terceros
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">
          <Link href="/obras" className="hover:underline">
            Obras
          </Link>{" "}
          · {NOMBRE_ESTADO_OBRA[obra.estado]}
        </p>
        <h1 className="font-serif text-4xl">{obra.nombre}</h1>
      </header>

      <nav aria-label="Pestañas de la obra" className="flex flex-wrap gap-x-5 gap-y-2 border-b pb-2 text-sm">
        {pestanas.map((p) => (
          <Link
            key={p}
            href={p === "RESUMEN" ? `/obras/${id}` : `/obras/${id}?pestana=${p}`}
            aria-current={p === pestana ? "page" : undefined}
            className={p === pestana ? "font-medium underline underline-offset-8" : "text-tinta/60 hover:text-tinta"}
          >
            {NOMBRE_PESTANA[p]}
          </Link>
        ))}
      </nav>

      {pestana === "RESUMEN" ? (
        <div className="flex flex-col gap-8">
          <dl className="grid gap-4 sm:grid-cols-3">
            <Dato titulo="Estado" valor={NOMBRE_ESTADO_OBRA[resumen.estado]} />
            <Dato titulo="Avance" valor={resumen.avancePct === null ? "Sin datos todavía" : `${resumen.avancePct}%`} />
            <Dato titulo="Fin estimado" valor={diaParaMostrar(resumen.fechaFinEstimada)} />
          </dl>

          {resumen.pagos?.length ? (
            <section aria-label="Ejecutado contra pagado" className="flex flex-col gap-2">
              <h2 className="text-xl">Ejecutado contra pagado</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {resumen.pagos.map((p) => (
                  <li key={p.moneda} className="grid grid-cols-2 gap-1 border p-4 text-sm">
                    <span>Total del plan</span>
                    <span className="text-right tabular-nums">{montoParaMostrar(p.total, p.moneda)}</span>
                    <span>Pagado</span>
                    <span className="text-right tabular-nums">{montoParaMostrar(p.pagado, p.moneda)}</span>
                    <span>Ejecutado</span>
                    <span className="text-right tabular-nums">{montoParaMostrar(p.ejecutado, p.moneda)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {resumen.proximosHitos.length ? (
            <section aria-label="Próximos hitos" className="flex flex-col gap-2">
              <h2 className="text-xl">Próximos pagos</h2>
              <ul className="divide-y border-y text-sm">
                {resumen.proximosHitos.map((h) => (
                  <li key={`${h.concepto}-${h.fecha}`} className="flex justify-between gap-4 py-2">
                    <span>{h.concepto}</span>
                    <span className="tabular-nums text-tinta/70">
                      {diaParaMostrar(h.fecha)} · {montoParaMostrar(h.monto, h.moneda)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-label="Pendientes" className="flex flex-col gap-2">
            <h2 className="text-xl">Pendientes y datos</h2>
            <ul className="flex flex-wrap gap-4 text-sm">
              <li>
                <Link href={`/obras/${id}/ficha`} className="underline underline-offset-4">
                  Ficha técnica
                </Link>
              </li>
              {veGastosCliente ? <li>{enlaceGastos}</li> : null}
              {esArquitecta ? <li>{enlaceTerminaciones}</li> : null}
              {veGastosCliente ? <li>{enlaceEncargos}</li> : null}
              {resumen.pendientes.checklist !== null ? (
                <li>
                  <Link href={`/obras/${id}/checklist`} className="underline underline-offset-4">
                    Checklist del cliente
                  </Link>{" "}
                  <span className="text-tinta/60">
                    {resumen.pendientes.checklist
                      ? `(${resumen.pendientes.checklist} pendientes)`
                      : "(completo)"}
                  </span>
                </li>
              ) : null}
            </ul>
          </section>

          {esArquitecta || usuario?.perfil === "ADMINISTRACION" ? <PanelEstado obra={obra} alCambiar={recargar} /> : null}
          <HistorialEstados key={obra.version} obraId={obra.id} />
        </div>
      ) : pestana === "CRONOGRAMA" ? (
        <div className="flex flex-col gap-6">
          {esArquitecta ? (
            <p>
              <Link href={`/obras/${id}/cronograma`} className="underline underline-offset-4">
                Abrir el Gantt de la obra
              </Link>
            </p>
          ) : null}
          <LineaDeTiempoObra obraId={obra.id} />
          {esArquitecta || usuario?.perfil === "ADMINISTRACION" ? <HitosDeCobro obraId={obra.id} /> : null}
        </div>
      ) : pestana === "DISENO" && (esArquitecta || usuario?.perfil === "DISENADOR") ? (
        <div className="flex flex-col gap-6">
          <p className="flex flex-wrap gap-4">
            {enlaceTerminaciones}
            {enlaceEncargos}
          </p>
          <Diseno obraId={obra.id} clienteId={obra.clienteId} />
        </div>
      ) : pestana === "FOTOS" && (esArquitecta || usuario?.perfil === "DISENADOR") ? (
        <GaleriaObra obraId={obra.id} />
      ) : pestana === "TAREAS" && esArquitecta ? (
        <p>
          <Link href={`/obras/${id}/tareas`} className="underline underline-offset-4">
            Ver y revisar las tareas de la obra
          </Link>
        </p>
      ) : pestana === "PAGOS" && veGastosCliente ? (
        <ul className="flex flex-col gap-3">
          {obra.presupuestoId && esArquitecta ? (
            <li>
              <Link href={`/presupuestos/${obra.presupuestoId}/pagos`} className="underline underline-offset-4">
                Ver el plan de pagos de la obra
              </Link>
            </li>
          ) : null}
          <li>{enlaceGastos}</li>
        </ul>
      ) : pestana === "INCIDENCIAS" && ["ARQUITECTA", "ADMINISTRACION", "CONTRATISTA"].includes(usuario?.perfil ?? "") ? (
        // Spec 015 (H19): las incidencias son una página aparte, enlazada desde esta pestaña.
        <p>
          <Link href={`/obras/${id}/incidencias`} className="underline underline-offset-4">
            Ver las incidencias de la obra
          </Link>
        </p>
      ) : pestana === "MATERIALES" && ["ARQUITECTA", "ADMINISTRACION", "CONTRATISTA"].includes(usuario?.perfil ?? "") ? (
        <MaterialesObra obraId={obra.id} />
      ) : (
        <EstadoVacio titulo={NOMBRE_PESTANA[pestana]} pista="Esta sección todavía no está disponible." />
      )}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="border p-4">
      <dt className="etiqueta text-tinta/60">{titulo}</dt>
      <dd className="mt-1 text-lg">{valor}</dd>
    </div>
  );
}
