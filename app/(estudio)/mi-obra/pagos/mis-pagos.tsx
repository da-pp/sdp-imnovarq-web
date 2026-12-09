"use client";

import { useCallback, useState } from "react";
import { Selector } from "@/components/ui/campo";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type {
  ClienteDeCuenta,
  CuotaDeCuenta,
  EjecutadoVsPagado,
  EstadoDeCuenta,
  Moneda,
} from "@/lib/api/tipos";
import {
  admiteComprobante,
  diaParaMostrar,
  NOMBRE_ESTADO_COMPROBANTE,
  NOMBRE_ESTADO_CUOTA,
} from "@/lib/cobros";
import { montoParaMostrar, porcentajeParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { PagarCuota } from "./pagar-cuota";

/**
 * RF-11 y RF-10: el plan completo del cliente, con saldos por moneda. Un
 * contacto de varios clientes elige de cuál ver la cuenta (T037).
 */
export function MisPagos() {
  const { api } = useSesion();
  const cargarClientes = useCallback(
    () => pedir<ClienteDeCuenta[]>(api.GET("/estado-de-cuenta/clientes", {})),
    [api],
  );
  const clientes = useCarga(cargarClientes);
  const [elegido, setElegido] = useState<string | null>(null);

  if (clientes.cargando && !clientes.datos)
    return <p role="status">Cargando…</p>;
  if (clientes.error) return <Aviso>{clientes.error}</Aviso>;
  const lista = clientes.datos ?? [];
  if (!lista.length)
    return (
      <EstadoVacio
        titulo="Todavía no hay cuotas"
        pista="Cuando aceptes un presupuesto, acá vas a ver su plan de pagos."
      />
    );
  const clienteId = elegido ?? lista[0].id;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div>
          <p className="etiqueta text-salvia">Mi obra</p>
          <h1 className="font-serif text-4xl">Mis pagos</h1>
        </div>
        {lista.length > 1 ? (
          <Selector
            etiqueta="Cliente"
            value={clienteId}
            onChange={(e) => setElegido(e.target.value)}
            opciones={lista.map((c) => ({ valor: c.id, texto: c.nombre }))}
            className="max-w-sm"
          />
        ) : null}
      </header>
      {/* key: al cambiar de cliente, la cuenta se carga de cero. */}
      <CuentaDelCliente key={clienteId} clienteId={clienteId} />
    </div>
  );
}

function CuentaDelCliente({ clienteId }: { clienteId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () =>
      pedir<EstadoDeCuenta>(
        api.GET("/estado-de-cuenta", { params: { query: { clienteId } } }),
      ),
    [api, clienteId],
  );
  const { datos, error, cargando, recargar } = useCarga(cargar);
  const [falla, setFalla] = useState<string | null>(null);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="flex flex-col gap-8">
      {datos.saldos.length ? (
        <dl aria-label="Saldos" className="grid gap-4 sm:grid-cols-2">
          {datos.saldos.map((s) => (
            <div key={s.moneda} className="border p-4">
              <dt className="etiqueta text-tinta/60">
                {s.moneda === "USD" ? "En dólares" : "En pesos"}
              </dt>
              <dd className="mt-2 grid grid-cols-2 gap-1 text-sm">
                <span>Total</span>
                <span className="text-right tabular-nums">
                  {montoParaMostrar(s.total, s.moneda)}
                </span>
                <span>Pagado</span>
                <span className="text-right tabular-nums">
                  {montoParaMostrar(s.pagado, s.moneda)}
                </span>
                <span className="font-medium">Pendiente</span>
                <span className="text-right font-medium tabular-nums">
                  {montoParaMostrar(s.pendiente, s.moneda)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <EstadoVacio
          titulo="Todavía no hay cuotas"
          pista="Cuando aceptes un presupuesto, acá vas a ver su plan de pagos."
        />
      )}

      {datos.devoluciones.length ? (
        <section
          aria-label="Devoluciones"
          className="flex flex-col gap-2 border p-4"
        >
          <h2 className="etiqueta text-tinta/60">Te devolvimos</h2>
          <ul className="flex flex-col gap-2">
            {datos.devoluciones.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {diaParaMostrar(d.fecha)} ·{" "}
                  <span className="tabular-nums">
                    {montoParaMostrar(d.monto, d.moneda)}
                  </span>{" "}
                  por la cancelación de la obra
                </span>
                <Boton
                  variante="texto"
                  onClick={() =>
                    void abrirArchivo(() =>
                      api.GET("/devoluciones/{id}/pdf", {
                        params: { path: { id: d.id } },
                        parseAs: "blob",
                      }),
                    ).catch((e) => setFalla(mensajeDeError(e)))
                  }
                >
                  Constancia {d.numero}
                </Boton>
              </li>
            ))}
          </ul>
          <Aviso>{falla}</Aviso>
        </section>
      ) : null}

      {datos.presupuestos.map((p) => (
        <section
          key={p.id}
          className="flex flex-col gap-3 border-t pt-6"
          aria-label={p.objeto}
        >
          <div>
            <h2 className="text-2xl">{p.objeto}</h2>
            <p className="text-sm text-tinta/55">
              {p.codigo} · {p.moneda === "USD" ? "en dólares" : "en pesos"}
            </p>
          </div>
          <AvanceDePagos presupuestoId={p.id} />
          <ol className="divide-y border-y">
            {p.cuotas.map((c) => (
              <FilaCuota
                key={c.id}
                c={c}
                moneda={p.moneda}
                alCambiar={recargar}
              />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** CA-9.2: el cliente ve cuánto de la obra está hecho y cuánto lleva pagado. */
function AvanceDePagos({ presupuestoId }: { presupuestoId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () =>
      pedir<EjecutadoVsPagado>(
        api.GET("/presupuestos/{id}/ejecutado-vs-pagado", {
          params: { path: { id: presupuestoId } },
        }),
      ),
    [api, presupuestoId],
  );
  const { datos } = useCarga(cargar);
  if (!datos) return null;
  return (
    <dl aria-label="Ejecutado y pagado" className="flex gap-8 text-sm">
      <div>
        <dt className="etiqueta text-tinta/60">Obra ejecutada</dt>
        <dd className="font-serif text-2xl tabular-nums">
          {datos.ejecutadoPct === null
            ? "Sin certificar aún"
            : porcentajeParaMostrar(datos.ejecutadoPct)}
        </dd>
      </div>
      <div>
        <dt className="etiqueta text-tinta/60">Pagado</dt>
        <dd className="font-serif text-2xl tabular-nums">
          {porcentajeParaMostrar(datos.pagadoPct)}
        </dd>
      </div>
    </dl>
  );
}

function FilaCuota({
  c,
  moneda,
  alCambiar,
}: {
  c: CuotaDeCuenta;
  moneda: Moneda;
  alCambiar: () => Promise<void>;
}) {
  const { api } = useSesion();
  const [abierta, setAbierta] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <li className="flex flex-col gap-3 py-4" aria-label={`Cuota ${c.numero}`}>
      <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 sm:grid-cols-[6rem_1fr_9rem_8rem]">
        <span className="text-tinta/60">
          {c.esSena ? "Seña" : `Cuota ${c.numero}`}
        </span>
        <span className="order-first sm:order-none">{c.concepto}</span>
        <span className="text-right tabular-nums">
          {montoParaMostrar(c.monto, moneda)}
        </span>
        <span className="etiqueta text-right" data-estado={c.estado}>
          {NOMBRE_ESTADO_CUOTA[c.estado]}
        </span>
        {c.fechaPrevista ? (
          <span className="text-xs text-tinta/55 sm:col-start-2">
            Vence el {diaParaMostrar(c.fechaPrevista)}
          </span>
        ) : null}
      </div>

      {c.comprobantes.length ? (
        <ul
          aria-label="Comprobantes"
          className="ml-0 flex flex-col gap-1 text-sm sm:ml-24"
        >
          {c.comprobantes.map((x) => (
            <li key={x.id}>
              Comprobante del {diaParaMostrar(x.fecha)} por{" "}
              {montoParaMostrar(x.montoDeclarado, moneda)}:{" "}
              <span className="font-medium">
                {NOMBRE_ESTADO_COMPROBANTE[x.estado]}
              </span>
              {x.motivoRechazo ? (
                <span className="text-tinta/70"> — {x.motivoRechazo}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {c.recibos.length ? (
        <ul aria-label="Recibos" className="ml-0 flex flex-wrap gap-3 sm:ml-24">
          {c.recibos.map((r) => (
            <li key={r.id}>
              <Boton
                variante="texto"
                onClick={() =>
                  void abrirArchivo(() =>
                    api.GET("/recibos/{id}/pdf", {
                      params: { path: { id: r.id } },
                      parseAs: "blob",
                    }),
                  ).catch((e) => setError(mensajeDeError(e)))
                }
              >
                Recibo {r.numero}
                {r.estado === "ANULADO" ? " (anulado)" : ""}
              </Boton>
            </li>
          ))}
        </ul>
      ) : null}
      <Aviso>{error}</Aviso>

      {admiteComprobante(c.estado) ? (
        abierta ? (
          <PagarCuota
            cuota={c}
            moneda={moneda}
            alCerrar={() => setAbierta(false)}
            alSubir={async () => {
              setAbierta(false);
              await alCambiar();
            }}
          />
        ) : (
          <Boton
            variante="secundario"
            className="self-start sm:ml-24"
            onClick={() => setAbierta(true)}
          >
            {c.estado === "EN_VALIDACION"
              ? "Subir otro comprobante"
              : "Pagar esta cuota"}
          </Boton>
        )
      ) : null}
    </li>
  );
}
