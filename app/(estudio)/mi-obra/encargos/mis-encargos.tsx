"use client";

// Spec 014 en el portal (CA-2.3, CA-4.2; plan §6.10): los encargos a terceros
// de la obra, primero para el celular y en lenguaje llano. Por encargo: cuándo
// llega, lo pagado y el saldo en su moneda, el plan con el estado de cada
// cuota (con "Pagar" a Mis pagos), las partidas aceptadas con su precio y los
// planos y especificaciones. Sin proveedor, costos ni pagos al proveedor: la
// proyección del cliente no los trae.
import Link from "next/link";
import { useCallback } from "react";
import { DocumentosEncargo } from "@/components/encargos/documentos";
import { PartidasEncargo } from "@/components/encargos/partidas";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { EncargoCliente, EncargosDeObra, ObraDeLista } from "@/lib/api/tipos";
import { admiteComprobante, diaParaMostrar, NOMBRE_ESTADO_CUOTA } from "@/lib/cobros";
import { esVistaCliente, montosPorMoneda, saldoCubierto, textoEntrega } from "@/lib/encargos";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type ObraConEncargos = { obra: EncargosDeObra["obra"]; encargos: EncargoCliente[] };

export function MisEncargos() {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<ObraConEncargos[]> => {
    const obras = await pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } }));
    const vistas = await Promise.all(
      obras.map((o) => pedir<EncargosDeObra>(api.GET("/obras/{obraId}/encargos", { params: { path: { obraId: o.id } } })).catch(() => null)),
    );
    return vistas
      .filter((v): v is EncargosDeObra => !!v)
      .map((v) => ({ obra: v.obra, encargos: v.encargos.filter(esVistaCliente) }))
      .filter((v) => v.encargos.length > 0);
  }, [api]);
  const { datos, error, cargando } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8 pb-24">
      <header className="flex flex-col gap-2">
        <Link href="/mi-obra" className="etiqueta text-tinta/60 hover:underline">
          ← Mi obra
        </Link>
        <p className="etiqueta text-salvia">Mi obra</p>
        <h1 className="font-serif text-4xl">Encargos</h1>
        <p className="text-sm text-tinta/60">Muebles, mesadas y otros trabajos que se fabrican aparte: cuándo llegan, lo que pagaste y lo que falta.</p>
      </header>

      {!datos.length ? (
        <EstadoVacio titulo="Todavía no tenés encargos" pista="Cuando pagues el anticipo de un encargo, acá vas a ver cuándo llega y lo que falta pagar." />
      ) : null}

      {datos.map(({ obra, encargos }) => (
        <section key={obra.id} aria-label={obra.nombre} className="flex flex-col gap-6">
          {datos.length > 1 ? <h2 className="font-serif text-2xl">{obra.nombre}</h2> : null}
          {encargos.map((e) => (
            <TarjetaEncargo key={e.id} e={e} />
          ))}
        </section>
      ))}
    </div>
  );
}

function TarjetaEncargo({ e }: { e: EncargoCliente }) {
  const paraPagar = e.cuotas.some((c) => admiteComprobante(c.estado));
  return (
    <article aria-label={e.titulo} data-testid="mi-encargo" className="flex flex-col gap-5 border p-4">
      <header className="flex flex-col gap-1">
        <h3 className="font-serif text-2xl">{e.titulo}</h3>
        <p className="text-lg" data-testid="entrega-mi-encargo">
          {textoEntrega({ estado: e.estado, entrega: e.entrega })}
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-1">
        <dt className="text-tinta/60">Pagado</dt>
        <dd className="text-right tabular-nums" data-testid="pagado-mi-encargo">
          {montosPorMoneda(e.pagado, e.moneda)}
        </dd>
        <dt className="text-tinta/60">Saldo</dt>
        <dd className="text-right tabular-nums" data-testid="saldo-mi-encargo">
          {saldoCubierto(e.saldo) ? "Estás al día" : montosPorMoneda(e.saldo, e.moneda)}
        </dd>
      </dl>

      <section aria-label="Plan de pagos" className="flex flex-col gap-2">
        <h4 className="etiqueta text-tinta/60">Plan de pagos</h4>
        <ol className="divide-y border-y text-sm">
          {e.cuotas.map((c) => (
            <li key={c.numero} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <span>
                {c.concepto}
                <span className="block text-xs text-tinta/55">
                  {c.disparador}
                  {c.fechaPrevista ? ` · vence ${diaParaMostrar(c.fechaPrevista)}` : ""}
                </span>
              </span>
              <span className="flex items-baseline gap-3">
                <span className="tabular-nums">{montoParaMostrar(c.monto, e.moneda)}</span>
                <span className="etiqueta border px-2 py-0.5">{NOMBRE_ESTADO_CUOTA[c.estado]}</span>
              </span>
            </li>
          ))}
        </ol>
        {paraPagar ? (
          <Link href="/mi-obra/pagos" className="etiqueta flex min-h-11 items-center justify-center bg-tinta px-6 py-3 text-marfil hover:bg-salvia">
            Pagar
          </Link>
        ) : null}
      </section>

      <section aria-label="Lo que incluye" className="flex flex-col gap-2">
        <h4 className="etiqueta text-tinta/60">Lo que incluye</h4>
        <PartidasEncargo encargoId={e.id} partidas={e.partidas} moneda={e.moneda} />
      </section>

      <section aria-label="Planos y especificaciones" className="flex flex-col gap-2">
        <h4 className="etiqueta text-tinta/60">Planos y especificaciones</h4>
        <DocumentosEncargo encargoId={e.id} documentos={e.documentos} puedoSubir={false} alCambiar={async () => {}} />
      </section>
    </article>
  );
}
