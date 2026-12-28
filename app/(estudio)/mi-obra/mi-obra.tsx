"use client";

import Link from "next/link";
import { useCallback } from "react";
import { HistorialEstados } from "@/components/obras/historial-estados";
import { Aviso } from "@/components/ui/aviso";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { pedir } from "@/lib/api/errores";
import type { CarpetaObra, EncargosDeObra, ObraDeLista, TerminacionesObra, VistaCuentaCliente } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { paraRevisar } from "@/lib/gastos-cliente";
import { avanceParaCliente, estadoParaCliente } from "@/lib/obras";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { paraElegir } from "@/lib/terminaciones";
import { useCarga } from "@/lib/use-carga";

/** T027 (RF-8): el resumen de la obra contado al cliente, sin jerga. */
export function MiObra() {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<CarpetaObra[]> => {
    const obras = await pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } }));
    return Promise.all(obras.map((o) => pedir<CarpetaObra>(api.GET("/obras/{id}", { params: { path: { id: o.id } } }))));
  }, [api]);
  const { datos, error, cargando } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8">
      <header>
        <p className="etiqueta text-salvia">Mi obra</p>
        <h1 className="font-serif text-4xl">{datos.length === 1 ? datos[0].obra.nombre : "Mis obras"}</h1>
      </header>

      {!datos.length ? (
        <EstadoVacio
          titulo="Todavía no hay una obra en marcha"
          pista="Cuando aceptes un presupuesto y se acredite la seña, acá vas a seguir el avance de tu obra."
        >
          <Link href="/mi-obra/pagos" className="underline underline-offset-4">
            Ver mis pagos
          </Link>
        </EstadoVacio>
      ) : null}

      {datos.map(({ obra, resumen }) => (
        <section key={obra.id} aria-label={obra.nombre} className="flex flex-col gap-4">
          {datos.length > 1 ? <h2 className="font-serif text-2xl">{obra.nombre}</h2> : null}
          <p className="text-2xl">{avanceParaCliente(resumen.avancePct)}</p>
          <p className="text-tinta/70">{estadoParaCliente(resumen.estado)}</p>
          {resumen.fechaFinEstimada ? (
            <p className="text-sm text-tinta/60">Estimamos terminar el {diaParaMostrar(resumen.fechaFinEstimada)}.</p>
          ) : null}
          <Link href="/mi-obra/cronograma" className="text-sm underline underline-offset-4">
            Ver las etapas de la obra
          </Link>
          <Link href="/mi-obra/galeria" className="text-sm underline underline-offset-4">
            Ver las fotos de la obra
          </Link>
          <EnlaceGastos obraId={obra.id} />
          <EnlaceTerminaciones obraId={obra.id} />
          <EnlaceEncargos obraId={obra.id} />
          {/* Spec 015: reclamos del cliente y lo que el estudio le comparte. */}
          <Link href="/mi-obra/reclamos" className="text-sm underline underline-offset-4">
            Reclamos
          </Link>
          {obra.tieneDiseno ? (
            <Link href="/mi-obra/diseno" className="text-sm underline underline-offset-4">
              Ver y comentar el diseño
            </Link>
          ) : null}

          {resumen.pendientes.checklist ? (
            <Aviso tipo="exito">
              Nos faltan {resumen.pendientes.checklist === 1 ? "un dato" : `${resumen.pendientes.checklist} datos`} tuyos para avanzar.{" "}
              <Link href="/mi-obra/checklist" className="underline underline-offset-4">
                Cargarlos ahora
              </Link>
            </Aviso>
          ) : null}

          {resumen.proximosHitos.length ? (
            <div className="flex flex-col gap-2">
              <h3 className="etiqueta text-tinta/60">Tus próximos pagos</h3>
              <ul className="divide-y border-y text-sm">
                {resumen.proximosHitos.map((h) => (
                  <li key={`${h.concepto}-${h.fecha}`} className="flex justify-between gap-4 py-2">
                    <span>{h.concepto}</span>
                    <span className="tabular-nums text-tinta/70">
                      {h.fecha ? `${diaParaMostrar(h.fecha)} · ` : ""}
                      {montoParaMostrar(h.monto, h.moneda)}
                    </span>
                  </li>
                ))}
              </ul>
              <Link href="/mi-obra/pagos" className="text-sm underline underline-offset-4">
                Ver todos mis pagos
              </Link>
            </div>
          ) : (
            <p className="text-sm text-tinta/60">No tenés pagos pendientes.</p>
          )}

          <HistorialEstados obraId={obra.id} titulo="Novedades de tu obra" />
        </section>
      ))}
    </div>
  );
}

/** Spec 012: "Gastos (N para revisar)", solo si la obra tiene cuenta de gastos del cliente. */
function EnlaceGastos({ obraId }: { obraId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<VistaCuentaCliente>(api.GET("/obras/{obraId}/cuenta-cliente", { params: { path: { obraId } } })),
    [api, obraId],
  );
  const { datos } = useCarga(cargar);
  if (!datos?.cuentas.length) return null;
  const n = paraRevisar(datos);
  return (
    <Link href="/mi-obra/gastos" className="text-sm underline underline-offset-4">
      Gastos{n ? ` (${n} para revisar)` : ""}
    </Link>
  );
}

/** Spec 013: "Terminaciones (N para elegir)", solo si la obra tiene selecciones o visitas de compras. */
function EnlaceTerminaciones({ obraId }: { obraId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(
    () => pedir<TerminacionesObra>(api.GET("/obras/{obraId}/terminaciones", { params: { path: { obraId } } })),
    [api, obraId],
  );
  const { datos } = useCarga(cargar);
  if (!datos || (!datos.selecciones.length && !("visitas" in datos && datos.visitas.length))) return null;
  const n = paraElegir(datos.selecciones);
  return (
    <Link href="/mi-obra/terminaciones" className="text-sm underline underline-offset-4">
      Terminaciones{n ? ` (${n} para elegir)` : ""}
    </Link>
  );
}

/** Spec 014: "Encargos", solo si la obra tiene encargos a terceros. */
function EnlaceEncargos({ obraId }: { obraId: string }) {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<EncargosDeObra>(api.GET("/obras/{obraId}/encargos", { params: { path: { obraId } } })), [api, obraId]);
  const { datos } = useCarga(cargar);
  if (!datos?.encargos.length) return null;
  return (
    <Link href="/mi-obra/encargos" className="text-sm underline underline-offset-4">
      Encargos ({datos.encargos.length})
    </Link>
  );
}
