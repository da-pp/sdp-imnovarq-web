"use client";

// Spec 013 en el estudio (RF-1, RF-2, H3 a H5, H9): una selección con sus
// fichas, estado, fecha límite y, si está elegida, el estado de compra y la
// venta del catálogo. Las acciones salen de `puedo`, que calcula la API:
// prorrogar, cancelar con motivo, reabrir con motivo, marcar la compra (con la
// vía en una opción libre) y comentar. El Diseñador la ve sin precios ni acciones.
import { useState } from "react";
import { Comentarios } from "@/components/terminaciones/comentarios";
import { FichaOpcion } from "@/components/terminaciones/ficha-opcion";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { EstadoCompraEleccion, SeleccionVista, ViaCompraEleccion } from "@/lib/api/tipos";
import { NOMBRE_ESTADO_PAGO_VENTA, NOMBRE_ESTADO_VENTA } from "@/lib/catalogo-estudio";
import { diaParaMostrar, hoyIso } from "@/lib/cobros";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import {
  armarCompra,
  armarMotivo,
  armarProrroga,
  comprasPosibles,
  fechaLimiteParaEstudio,
  NOMBRE_ESTADO_COMPRA,
  NOMBRE_ESTADO_SELECCION,
  NOMBRE_VIA,
  opcionElegida,
  VIAS_LIBRES,
  viaRequerida,
} from "@/lib/terminaciones";
import { fechaHora } from "@/lib/textos";

type Accion = "prorrogar" | "cancelar" | "reabrir" | "compra" | null;

export function SeleccionEstudio({ seleccion: s, alCambiar }: { seleccion: SeleccionVista; alCambiar: (texto: string) => Promise<void> }) {
  const { api } = useSesion();
  const [accion, setAccion] = useState<Accion>(null);
  const [fecha, setFecha] = useState(s.fechaLimite);
  const [motivo, setMotivo] = useState("");
  const [estadoCompra, setEstadoCompra] = useState<EstadoCompraEleccion | "">(() => comprasPosibles(s.estadoCompra)[0] ?? "");
  const [via, setVia] = useState<ViaCompraEleccion | "">("");
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const elegida = opcionElegida(s);
  const params = { path: { id: s.id } };
  const vence = fechaLimiteParaEstudio(s, hoyIso());

  function abrir(a: Accion) {
    setAccion(accion === a ? null : a);
    setErrorCampo(undefined);
    setError(null);
    setMotivo("");
  }

  async function hacer(f: () => Promise<string>) {
    setError(null);
    setOcupado(true);
    try {
      const texto = await f();
      setAccion(null);
      await alCambiar(texto);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  function prorrogar() {
    const r = armarProrroga(s.version, fecha, hoyIso());
    if ("error" in r) return setErrorCampo(r.error);
    void hacer(async () => {
      await pedir(api.PATCH("/selecciones/{id}/fecha-limite", { params, body: r.cuerpo }));
      return `Nueva fecha límite: ${diaParaMostrar(r.cuerpo.fechaLimite)}.`;
    });
  }

  function conMotivo(tipo: "cancelar" | "reabrir") {
    const r = armarMotivo(s.version, motivo, tipo === "cancelar" ? "Contá por qué la cancelás." : "Contá por qué la reabrís.");
    if ("error" in r) return setErrorCampo(r.error);
    void hacer(async () => {
      if (tipo === "cancelar") await pedir(api.POST("/selecciones/{id}/cancelar", { params, body: r.cuerpo }));
      else await pedir(api.POST("/selecciones/{id}/reabrir", { params, body: r.cuerpo }));
      return tipo === "cancelar" ? "Selección cancelada." : "Selección reabierta: el cliente puede volver a elegir.";
    });
  }

  function marcarCompra() {
    const r = armarCompra({ version: s.version, estado: estadoCompra, via, estadoActual: s.estadoCompra, delCatalogo: elegida?.delCatalogo ?? false });
    if ("error" in r) return setErrorCampo(r.error);
    void hacer(async () => {
      await pedir(api.POST("/selecciones/{id}/compra", { params, body: r.cuerpo }));
      return `Compra marcada como ${NOMBRE_ESTADO_COMPRA[r.cuerpo.estado].toLowerCase()}.`;
    });
  }

  return (
    <section id={`seleccion-${s.id}`} aria-label={`${s.ubicacion}: ${s.titulo}`} className="flex flex-col gap-4 border p-4">
      <header className="flex flex-col gap-1">
        <p className="etiqueta text-tinta/60">{s.ubicacion}</p>
        <h3 className="text-2xl">{s.titulo}</h3>
        <p className="text-sm" data-estado={s.estado}>
          {NOMBRE_ESTADO_SELECCION[s.estado]}
          {vence ? ` · ${vence}` : ""}
          {s.estado === "ELEGIDA" && s.elegidaEn ? ` el ${fechaHora(s.elegidaEn)}` : ""}
        </p>
        {s.descripcion ? <p className="text-sm text-tinta/70">{s.descripcion}</p> : null}
        {s.estado === "CANCELADA" && s.motivoCancelacion ? <p className="text-sm text-tinta/70">Motivo: {s.motivoCancelacion}</p> : null}
      </header>

      {s.estado === "ELEGIDA" && elegida ? (
        <div className="flex flex-col gap-1 border-l-2 border-tinta bg-tinta/[0.03] px-3 py-2 text-sm">
          <p>
            Eligió: <strong>{elegida.titulo}</strong>
          </p>
          {s.estadoCompra ? (
            <p data-testid="estado-compra">
              {NOMBRE_ESTADO_COMPRA[s.estadoCompra]}
              {s.via ? ` · ${NOMBRE_VIA[s.via]}` : ""}
            </p>
          ) : null}
          {s.venta ? (
            <p>
              Venta {montoParaMostrar(s.venta.total)} · {NOMBRE_ESTADO_VENTA[s.venta.estado]}
              {s.venta.pago ? ` · Pago ${NOMBRE_ESTADO_PAGO_VENTA[s.venta.pago.estado].toLowerCase()}` : ""}
              {s.venta.pago?.recibo ? ` · Recibo ${s.venta.pago.recibo.numero}` : ""}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {s.opciones.map((o) => (
          <FichaOpcion key={o.id} opcion={o} elegida={o.id === s.opcionElegidaId} />
        ))}
      </div>

      {s.puedo.prorrogar || s.puedo.cancelar || s.puedo.reabrir || s.puedo.marcarCompra ? (
        <div className="flex flex-wrap gap-3">
          {s.puedo.marcarCompra ? (
            <Boton aria-expanded={accion === "compra"} onClick={() => abrir("compra")}>
              Marcar compra
            </Boton>
          ) : null}
          {s.puedo.prorrogar ? (
            <Boton variante="secundario" aria-expanded={accion === "prorrogar"} onClick={() => abrir("prorrogar")}>
              Prorrogar
            </Boton>
          ) : null}
          {s.puedo.reabrir ? (
            <Boton variante="secundario" aria-expanded={accion === "reabrir"} onClick={() => abrir("reabrir")}>
              Reabrir
            </Boton>
          ) : null}
          {s.puedo.cancelar ? (
            <Boton variante="texto" aria-expanded={accion === "cancelar"} onClick={() => abrir("cancelar")}>
              Cancelar selección
            </Boton>
          ) : null}
        </div>
      ) : null}

      {accion === "prorrogar" ? (
        <div className="flex flex-col gap-3 border p-3">
          <Campo etiqueta="Nueva fecha límite" type="date" min={hoyIso()} value={fecha} onChange={(e) => setFecha(e.target.value)} error={errorCampo} />
          <Boton className="self-start" cargando={ocupado} onClick={prorrogar}>
            Guardar fecha
          </Boton>
        </div>
      ) : null}
      {accion === "cancelar" || accion === "reabrir" ? (
        <div className="flex flex-col gap-3 border p-3">
          <AreaTexto
            etiqueta={accion === "cancelar" ? "Motivo de la cancelación" : "Motivo para reabrir"}
            value={motivo}
            maxLength={2000}
            onChange={(e) => setMotivo(e.target.value)}
            error={errorCampo}
          />
          {accion === "reabrir" && s.venta ? <p className="text-xs text-tinta/60">Reabrir anula la venta del catálogo de esta elección.</p> : null}
          <Boton variante="secundario" className="self-start" cargando={ocupado} onClick={() => conMotivo(accion)}>
            {accion === "cancelar" ? "Confirmar cancelación" : "Confirmar reapertura"}
          </Boton>
        </div>
      ) : null}
      {accion === "compra" ? (
        <div className="flex flex-col gap-3 border p-3">
          <Selector
            etiqueta="Estado de la compra"
            value={estadoCompra}
            onChange={(e) => setEstadoCompra(e.target.value as EstadoCompraEleccion)}
            opciones={comprasPosibles(s.estadoCompra).map((e) => ({ valor: e, texto: NOMBRE_ESTADO_COMPRA[e] }))}
          />
          {viaRequerida(s.estadoCompra, elegida?.delCatalogo ?? false) ? (
            <Selector
              etiqueta="Vía de compra"
              value={via}
              onChange={(e) => setVia(e.target.value as ViaCompraEleccion | "")}
              opciones={[{ valor: "", texto: "Elegí la vía" }, ...VIAS_LIBRES.map((v) => ({ valor: v, texto: NOMBRE_VIA[v] }))]}
            />
          ) : null}
          <p className="text-xs text-tinta/60">No crea una compra de materiales ni un gasto del cliente: cargalos por sus pantallas si hace falta.</p>
          {errorCampo ? (
            <p role="alert" className="text-xs">
              {errorCampo}
            </p>
          ) : null}
          <Boton className="self-start" cargando={ocupado} onClick={marcarCompra}>
            Guardar compra
          </Boton>
        </div>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}

      {s.comentarios ? <Comentarios seleccionId={s.id} comentarios={s.comentarios} puedeComentar={s.puedo.comentar} alComentar={alCambiar} /> : null}
    </section>
  );
}
