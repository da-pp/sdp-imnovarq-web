"use client";

// Spec 011 RF-2 a RF-5: rendición del fondo de una obra, primero para el
// celular. Resumen (CA-5.1), ampliaciones, gastos con su estado y motivo,
// reintegros y el CSV. Las acciones salen de `puedo`, que calcula la API.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { VerArchivo } from "@/components/caja-chica/ver-archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { EstadoObra, RendicionCajaChica } from "@/lib/api/tipos";
import { NOMBRE_MEDIO_REINTEGRO, nombreCsv, nombrePersona, saldoNegativo } from "@/lib/caja-chica";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import { NOMBRE_ESTADO_OBRA } from "@/lib/obras";
import { gestionaCajaChica } from "@/lib/perfiles";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { NOMBRE_PERFIL } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";
import { Ampliar, CambiarResponsable } from "./administrar";
import { CargarGasto } from "./cargar-gasto";
import { ListaGastos } from "./gastos";
import { Reintegrar } from "./reintegrar";

type Accion = "gasto" | "reintegro" | "ampliacion" | "responsable" | null;

export function Rendicion() {
  const { obraId } = useParams<{ obraId: string }>();
  const { api, usuario } = useSesion();
  const [sinFondo, setSinFondo] = useState(false);
  const cargar = useCallback(async () => {
    try {
      return await pedir<RendicionCajaChica>(api.GET("/obras/{obraId}/caja-chica", { params: { path: { obraId } } }));
    } catch (e) {
      setSinFondo(e instanceof ErrorApi && e.status === 404);
      throw e;
    }
  }, [api, obraId]);
  const { datos: r, error, recargar } = useCarga(cargar);
  const [accion, setAccion] = useState<Accion>(null);
  const [aviso, setAviso] = useState<{ tipo: "exito" | "error"; texto: string } | null>(null);
  const [descargando, setDescargando] = useState(false);

  async function descargarCsv() {
    setAviso(null);
    setDescargando(true);
    try {
      const res = await api.GET("/obras/{obraId}/caja-chica/rendicion.csv", { params: { path: { obraId } }, parseAs: "blob" });
      if (!res.response.ok || !(res.data instanceof Blob)) throw new ErrorApi({ status: res.response.status });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombreCsv(res.response.headers.get("content-disposition"), obraId, hoyIso());
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e) });
    } finally {
      setDescargando(false);
    }
  }

  async function hecho(texto: string, tipo: "exito" | "error" = "exito") {
    setAccion(null);
    setAviso({ tipo, texto });
    await recargar();
  }

  const volver = (
    <Link href="/caja-chica" className="etiqueta text-tinta/60 hover:underline">
      ← Caja chica
    </Link>
  );

  if (error && sinFondo)
    return (
      <div className="flex flex-col gap-6">
        {volver}
        <EstadoVacio
          titulo="Esta obra no tiene caja chica"
          pista={
            gestionaCajaChica(usuario?.perfil ?? "CLIENTE")
              ? "Asignale un fondo desde la lista de caja chica."
              : "Si tendrías que ver este fondo, pedile a Administración que te lo asigne."
          }
        />
      </div>
    );
  if (error) return <Aviso>{error}</Aviso>;
  if (!r) return <p role="status">Cargando…</p>;

  const { fondo, resumen, puedo } = r;
  const boton = (a: Exclude<Accion, null>, texto: string, principal = false) => (
    <Boton variante={principal ? "principal" : "secundario"} aria-expanded={accion === a} onClick={() => setAccion(accion === a ? null : a)}>
      {texto}
    </Boton>
  );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        {volver}
        <p className="etiqueta text-salvia">Caja chica</p>
        <h1 className="font-serif text-4xl">{fondo.obra.nombre}</h1>
        <p className="text-sm text-tinta/70">
          {NOMBRE_ESTADO_OBRA[fondo.obra.estado as EstadoObra] ?? fondo.obra.estado} · Responsable: {nombrePersona(fondo.responsable)} (
          {NOMBRE_PERFIL[fondo.responsable.perfil]})
        </p>
      </header>

      {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

      <section aria-label="Resumen" className="flex flex-col gap-3">
        <h2 className="text-2xl">Resumen</h2>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
          <Dato titulo="Fondo inicial" monto={resumen.inicial} />
          <Dato titulo="Ampliado" monto={resumen.ampliado} />
          <Dato titulo="Asignado" monto={resumen.asignado} />
          <Dato titulo="Reintegrado" monto={resumen.reintegrado} />
          <Dato titulo="Gastos cargados" monto={resumen.gastado.CARGADO} />
          <Dato titulo="Gastos aprobados" monto={resumen.gastado.APROBADO} />
          <Dato titulo="Gastos rechazados" monto={resumen.gastado.RECHAZADO} />
          <Dato titulo="Gastos reintegrados" monto={resumen.gastado.REINTEGRADO} />
          <Dato titulo="Total gastado" monto={resumen.gastado.total} />
          <Dato titulo="Por reintegrar" monto={resumen.porReintegrar} />
          <div>
            <dt className="etiqueta text-tinta/60">Saldo</dt>
            <dd className="font-serif text-2xl tabular-nums" data-testid="saldo">
              {montoParaMostrar(resumen.saldo)}
            </dd>
          </div>
        </dl>
        {saldoNegativo(resumen.saldo) ? <Aviso>El responsable puso plata propia: el saldo está en {montoParaMostrar(resumen.saldo)}.</Aviso> : null}
        <Boton variante="texto" className="self-start" cargando={descargando} onClick={() => void descargarCsv()}>
          Descargar CSV
        </Boton>
      </section>

      {puedo.cargarGasto || puedo.reintegrar || puedo.ampliar || puedo.cambiarResponsable ? (
        <div className="flex flex-wrap gap-3">
          {puedo.cargarGasto ? boton("gasto", "Cargar gasto", true) : null}
          {puedo.reintegrar ? boton("reintegro", "Reintegrar", !puedo.cargarGasto) : null}
          {puedo.ampliar ? boton("ampliacion", "Ampliar fondo") : null}
          {puedo.cambiarResponsable ? boton("responsable", "Cambiar responsable") : null}
        </div>
      ) : null}

      {accion === "gasto" ? (
        <CargarGasto
          fondoId={fondo.id}
          obraId={fondo.obra.id}
          saldo={resumen.saldo}
          alCancelar={() => setAccion(null)}
          alCargar={(g) =>
            hecho(
              g.superaSaldo
                ? `Gasto cargado. Supera el saldo del fondo: queda en ${montoParaMostrar(g.saldoTrasCarga)}.`
                : "Gasto cargado. Queda esperando la aprobación de la Arquitecta.",
              g.superaSaldo ? "error" : "exito",
            )
          }
        />
      ) : null}
      {accion === "reintegro" ? (
        <Reintegrar
          fondoId={fondo.id}
          obraId={fondo.obra.id}
          gastos={r.gastos.filter((g) => g.estado === "APROBADO")}
          alCancelar={() => setAccion(null)}
          alRegistrar={(monto) => hecho(`Reintegro registrado por ${montoParaMostrar(monto)}.`)}
        />
      ) : null}
      {accion === "ampliacion" ? (
        <Ampliar
          fondoId={fondo.id}
          obraId={fondo.obra.id}
          alCancelar={() => setAccion(null)}
          alAmpliar={(monto) => hecho(`Fondo ampliado en ${montoParaMostrar(monto)}.`)}
        />
      ) : null}
      {accion === "responsable" ? (
        <CambiarResponsable
          fondo={fondo}
          alCancelar={() => setAccion(null)}
          alCambiar={(nombre) => hecho(`El nuevo responsable es ${nombre}.`)}
        />
      ) : null}

      <ListaGastos gastos={r.gastos} puedeAprobar={puedo.aprobar} alRevisar={(texto) => hecho(texto)} />

      <section aria-label="Asignación y ampliaciones" className="flex flex-col gap-3">
        <h2 className="text-2xl">Asignación y ampliaciones</h2>
        <ul className="divide-y border-y text-sm">
          <li className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              Asignación · {diaParaMostrar(fondo.fecha)} · {nombrePersona(fondo.asignadoPor)}
            </span>
            <span className="flex items-center gap-3">
              <span className="tabular-nums">{montoParaMostrar(fondo.montoInicial)}</span>
              {fondo.tieneComprobante ? (
                <VerArchivo pedido={() => api.GET("/caja-chica/fondos/{id}/comprobante", { params: { path: { id: fondo.id } }, parseAs: "blob" })} />
              ) : null}
            </span>
          </li>
          {r.ampliaciones.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                Ampliación · {diaParaMostrar(a.fecha)} · {nombrePersona(a.registradaPor)}
                {a.nota ? <span className="block text-xs text-tinta/60">{a.nota}</span> : null}
              </span>
              <span className="flex items-center gap-3">
                <span className="tabular-nums">{montoParaMostrar(a.monto)}</span>
                {a.tieneComprobante ? (
                  <VerArchivo pedido={() => api.GET("/caja-chica/ampliaciones/{id}/comprobante", { params: { path: { id: a.id } }, parseAs: "blob" })} />
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Reintegros" className="flex flex-col gap-3">
        <h2 className="text-2xl">Reintegros</h2>
        {r.reintegros.length ? (
          <ul className="divide-y border-y text-sm">
            {r.reintegros.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {diaParaMostrar(x.fecha)} · {NOMBRE_MEDIO_REINTEGRO[x.medio]} · {x.gastoIds.length} {x.gastoIds.length === 1 ? "gasto" : "gastos"}
                  <span className="block text-xs text-tinta/60">{nombrePersona(x.registradoPor)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="tabular-nums">{montoParaMostrar(x.monto)}</span>
                  {x.tieneComprobante ? (
                    <VerArchivo pedido={() => api.GET("/caja-chica/reintegros/{id}/comprobante", { params: { path: { id: x.id } }, parseAs: "blob" })} />
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-tinta/60">Todavía no hubo reintegros.</p>
        )}
      </section>
    </div>
  );
}

function Dato({ titulo, monto }: { titulo: string; monto: string }) {
  return (
    <div>
      <dt className="etiqueta text-tinta/60">{titulo}</dt>
      <dd className="tabular-nums">{montoParaMostrar(monto)}</dd>
    </div>
  );
}
