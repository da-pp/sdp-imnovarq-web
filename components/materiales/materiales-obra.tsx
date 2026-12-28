"use client";

// Spec 009: pestaña Materiales de la obra. La Arquitecta revisa pedidos,
// registra compras y maneja entregas (RF-2 a RF-5); Administración lee las
// compras (CA-3.5); el contratista ve lo de sus tareas, sin dinero.
import Link from "next/link";
import { useCallback, useState } from "react";
import { abrirArchivo } from "@/components/cobros/abrir-archivo";
import { SolicitudParaCompra } from "@/components/gastos-cliente/solicitud-compra";
import { ListaCompras } from "@/components/terminaciones/lista-compras";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CompraMaterial, ContactoEntrega, FichaTecnica, MaterialesDeObraApi, PedidoMaterial } from "@/lib/api/tipos";
import { diaParaMostrar } from "@/lib/cobros";
import { aprobacionPrevia, cuentaSinConfigurar } from "@/lib/gastos-cliente";
import { compraValida, type Entrega, type HorarioPermitido, NOMBRE_ESTADO_PEDIDO, textoMonto, totalesPorMoneda } from "@/lib/materiales";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { Recibir, TarjetaEntrega } from "./entrega";
import { CamposProgramacion, cuerpoProgramacion, faltaEnProgramacion, type Programacion, programacionInicial } from "./programar";
import { subirArchivoMateriales } from "./subir";

type Datos = {
  pedidos: PedidoMaterial[];
  listaCompras: PedidoMaterial[];
  compras: CompraMaterial[];
  entregas: Entrega[];
  horarios: HorarioPermitido[] | null;
  contactos: ContactoEntrega[];
};

type Ctx = { obraId: string; horarios: HorarioPermitido[] | null; contactos: ContactoEntrega[]; alCambiar: () => Promise<void> };

export function MaterialesObra({ obraId }: { obraId: string }) {
  const { api, usuario } = useSesion();
  const esArq = usuario?.perfil === "ARQUITECTA";
  const cargar = useCallback(async (): Promise<Datos> => {
    const path = { params: { path: { id: obraId } } };
    const m = await pedir<MaterialesDeObraApi>(api.GET("/obras/{id}/materiales", path));
    const [ficha, contactos] = esArq
      ? await Promise.all([
          pedir<FichaTecnica>(api.GET("/obras/{id}/ficha-tecnica", path)).catch(() => null),
          pedir<ContactoEntrega[]>(api.GET("/obras/{id}/contactos-entrega", path)).catch(() => []),
        ])
      : [null, []];
    return {
      pedidos: m.pedidos,
      listaCompras: m.listaCompras,
      compras: m.compras as unknown as CompraMaterial[],
      entregas: m.entregas as unknown as Entrega[],
      horarios: ficha?.horariosPermitidos ?? null,
      contactos,
    };
  }, [api, obraId, esArq]);
  const { datos, error, cargando, recargar } = useCarga(cargar);
  // La lista consolidada (013) se vuelve a pedir cuando cambia algo acá.
  const [vuelta, setVuelta] = useState(0);
  const alCambiar = useCallback(async () => {
    await recargar();
    setVuelta((v) => v + 1);
  }, [recargar]);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;
  const ctx: Ctx = { obraId, horarios: datos.horarios, contactos: datos.contactos, alCambiar };
  const porRevisar = datos.pedidos.filter((p) => p.estado === "PEDIDO");
  const vacio = !datos.pedidos.length && !datos.compras.length && !datos.entregas.length;

  return (
    <div className="flex flex-col gap-8">
      {vacio ? <EstadoVacio titulo="Sin materiales" pista="Cuando un contratista pida materiales, aparecen acá." /> : null}
      {esArq && porRevisar.length ? <PedidosPorRevisar pedidos={porRevisar} ctx={ctx} /> : null}
      {esArq && datos.listaCompras.length ? <ListaDeCompras pedidos={datos.listaCompras} ctx={ctx} /> : null}
      {!esArq && usuario?.perfil === "CONTRATISTA" && datos.pedidos.length ? <PedidosLectura pedidos={datos.pedidos} /> : null}
      {datos.entregas.length ? (
        <section aria-label="Entregas" className="flex flex-col gap-3">
          <h2 className="text-xl">Entregas</h2>
          {datos.entregas
            .filter((e) => e.estado !== "CANCELADA" || esArq)
            .map((e) => (
              <TarjetaEntrega key={e.id} e={e}>
                <Recibir e={e} alCambiar={alCambiar} />
                {esArq ? <AccionesEntrega e={e} ctx={ctx} /> : null}
              </TarjetaEntrega>
            ))}
        </section>
      ) : null}
      {datos.compras.length ? <Compras compras={datos.compras} ctx={ctx} puedeAdjuntar={esArq} /> : null}
      {esArq ? (
        // 013 (regla 5, CA-6.1): la misma lista que en Terminaciones; suma pedidos, elecciones y compras directas.
        <section aria-label="Lista consolidada de la obra" className="flex flex-col gap-3">
          <h2 className="text-xl">Lista consolidada de la obra</h2>
          <p className="text-sm text-tinta/70">Materiales y terminaciones juntos.</p>
          <ListaCompras key={vuelta} obraId={obraId} />
        </section>
      ) : null}
    </div>
  );
}

function PedidosLectura({ pedidos }: { pedidos: PedidoMaterial[] }) {
  return (
    <section aria-label="Pedidos" className="flex flex-col gap-2">
      <h2 className="text-xl">Pedidos</h2>
      <ul className="divide-y border-y text-sm">
        {pedidos.map((p) => (
          <li key={p.id} className="flex justify-between gap-3 py-2">
            <span>
              {p.material} · {Number(p.cantidad).toLocaleString("es-AR")} {p.unidad ?? ""}
            </span>
            <span className="etiqueta">{NOMBRE_ESTADO_PEDIDO[p.estado]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** CA-2.2 a 2.4: editar cantidad, aprobar o rechazar con motivo. */
function PedidosPorRevisar({ pedidos, ctx }: { pedidos: PedidoMaterial[]; ctx: Ctx }) {
  return (
    <section aria-label="Pedidos por revisar" className="flex flex-col gap-3">
      <h2 className="text-xl">Pedidos por revisar</h2>
      {pedidos.map((p) => (
        <PedidoARevisar key={p.id} p={p} ctx={ctx} />
      ))}
    </section>
  );
}

function PedidoARevisar({ p, ctx }: { p: PedidoMaterial; ctx: Ctx }) {
  const { api } = useSesion();
  const [cantidad, setCantidad] = useState(p.cantidad);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = { params: { path: { pid: p.id } } };

  async function hacer(f: () => Promise<unknown>) {
    setEnviando(true);
    setError(null);
    try {
      await f();
      await ctx.alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
      await ctx.alCambiar();
    } finally {
      setEnviando(false);
    }
  }
  const cambio = cantidad.trim().replace(",", ".") !== p.cantidad;

  return (
    <article aria-label={`Pedido ${p.material}`} className="flex flex-col gap-2 border p-3 text-sm">
      <p className="font-medium">
        {p.material} <span className="text-tinta/60">· para el {diaParaMostrar(p.fechaNecesaria)}</span>
      </p>
      {p.nota ? <p className="text-tinta/70">{p.nota}</p> : null}
      <div className="flex items-end gap-2">
        <Campo etiqueta={`Cantidad (${p.unidad ?? "unidades"})`} inputMode="decimal" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        {cambio ? (
          <Boton
            variante="secundario"
            cargando={enviando}
            onClick={() => hacer(() => pedir(api.PATCH("/materiales/pedidos/{pid}", { ...path, body: { version: p.version, cantidad: cantidad.trim().replace(",", ".") } })))}
          >
            Guardar
          </Boton>
        ) : null}
      </div>
      {motivo === null ? (
        <div className="flex flex-col gap-2">
          <Deslizar etiqueta="Deslizá para aprobar" cargando={enviando} disabled={cambio} alConfirmar={() => hacer(() => pedir(api.POST("/materiales/pedidos/{pid}/aprobar", { ...path, body: { version: p.version } })))} />
          <Boton variante="texto" className="self-start" onClick={() => setMotivo("")}>
            Rechazar
          </Boton>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Campo etiqueta="Motivo del rechazo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <div className="flex gap-2">
            <Boton
              cargando={enviando}
              disabled={motivo.trim().length < 3}
              onClick={() => hacer(() => pedir(api.POST("/materiales/pedidos/{pid}/rechazar", { ...path, body: { version: p.version, motivo: motivo.trim() } })))}
            >
              Rechazar
            </Boton>
            <Boton variante="texto" onClick={() => setMotivo(null)}>
              Cancelar
            </Boton>
          </div>
        </div>
      )}
      {error ? <Aviso>{error}</Aviso> : null}
    </article>
  );
}

/** CA-3.1 a 3.4 y CA-3.6: elegir pedidos aprobados y registrar la compra con su entrega. */
function ListaDeCompras({ pedidos, ctx }: { pedidos: PedidoMaterial[]; ctx: Ctx }) {
  const { api, token } = useSesion();
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [compraId, setCompraId] = useState(() => crypto.randomUUID());
  const [datos, setDatos] = useState({ proveedor: "", monto: "", moneda: "ARS", paga: "ESTUDIO", solicitudId: "" });
  // 012 CA-2.4: los errores de la cuenta del cliente llevan a sus gastos.
  const [errorCuenta, setErrorCuenta] = useState(false);
  const [comprobante, setComprobante] = useState<{ id: string; nombre: string } | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const seleccion = pedidos.filter((p) => elegidos.includes(p.id));
  const [prog, setProgState] = useState<Programacion>(() => programacionInicial());
  const setProg = (c: Partial<Programacion>) => setProgState((p) => ({ ...p, ...c }));
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invalida = compraValida(seleccion);
  const monto = datos.monto.trim().replace(",", ".");
  const falta =
    invalida ??
    (!datos.proveedor.trim() ? "Contá dónde se compró." : !/^\d{1,12}(\.\d{1,2})?$/.test(monto) || Number(monto) <= 0 ? "Revisá el monto." : faltaEnProgramacion(prog, ctx.horarios));

  function alternar(p: PedidoMaterial) {
    const nuevos = elegidos.includes(p.id) ? elegidos.filter((x) => x !== p.id) : [...elegidos, p.id];
    setElegidos(nuevos);
    // Por defecto recibe quien pidió el primero de los elegidos.
    const primero = pedidos.find((x) => nuevos.includes(x.id));
    if (primero && prog.recibe === "CONTRATISTA") setProg({ receptorUsuarioId: primero.cargadoPor });
    if (primero && !prog.receptorUsuarioId) setProg({ recibe: "CONTRATISTA", receptorUsuarioId: primero.cargadoPor });
  }

  async function adjuntar(archivo: File) {
    setSubiendo(true);
    setError(null);
    try {
      const id = await subirArchivoMateriales({ archivo, destino: { entidad: "compra-comprobante", entidadId: ctx.obraId }, token });
      setComprobante({ id, nombre: archivo.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir");
    } finally {
      setSubiendo(false);
    }
  }

  async function registrar() {
    setEnviando(true);
    setError(null);
    setErrorCuenta(false);
    try {
      await pedir(
        api.POST("/obras/{id}/compras", {
          params: { path: { id: ctx.obraId } },
          body: {
            id: compraId,
            pedidoIds: elegidos,
            proveedor: datos.proveedor.trim(),
            monto,
            moneda: datos.moneda as "ARS" | "USD",
            paga: datos.paga as "ESTUDIO" | "CLIENTE",
            ...(datos.paga === "CLIENTE" && datos.solicitudId ? { solicitudId: datos.solicitudId } : {}),
            ...(comprobante ? { comprobanteId: comprobante.id } : {}),
            entrega: cuerpoProgramacion(prog),
          },
        }),
      );
      setAbierto(false);
      setElegidos([]);
      setComprobante(null);
      setDatos((d) => ({ ...d, solicitudId: "" }));
      setCompraId(crypto.randomUUID());
      await ctx.alCambiar();
    } catch (e) {
      const sinCuenta = cuentaSinConfigurar(e);
      setErrorCuenta(sinCuenta || !!aprobacionPrevia(e));
      setError(
        sinCuenta
          ? `La cuenta del cliente en ${datos.moneda === "USD" ? "dólares" : "pesos"} no está configurada: configurala antes de registrar una compra que paga el cliente.`
          : (aprobacionPrevia(e) ?? mensajeDeError(e)),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section aria-label="Lista de compras" className="flex flex-col gap-3">
      <h2 className="text-xl">Lista de compras</h2>
      <ul className="divide-y border-y text-sm">
        {pedidos.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 items-center gap-3 py-2">
              <input type="checkbox" checked={elegidos.includes(p.id)} onChange={() => alternar(p)} />
              <span className="flex-1">
                {p.material} · {Number(p.cantidad).toLocaleString("es-AR")} {p.unidad ?? ""}
              </span>
              <span className="text-tinta/60">para el {diaParaMostrar(p.fechaNecesaria)}</span>
            </label>
          </li>
        ))}
      </ul>
      {!abierto ? (
        <Boton className="self-start" disabled={!!invalida} onClick={() => setAbierto(true)}>
          Registrar compra
        </Boton>
      ) : (
        <div className="flex flex-col gap-3 border p-4">
          <Campo etiqueta="Proveedor" value={datos.proveedor} onChange={(e) => setDatos({ ...datos, proveedor: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Monto" inputMode="decimal" value={datos.monto} onChange={(e) => setDatos({ ...datos, monto: e.target.value })} />
            <Selector
              etiqueta="Moneda"
              value={datos.moneda}
              onChange={(e) => setDatos({ ...datos, moneda: e.target.value, solicitudId: "" })}
              opciones={[
                { valor: "ARS", texto: "Pesos" },
                { valor: "USD", texto: "Dólares" },
              ]}
            />
          </div>
          <Selector
            etiqueta="Paga"
            value={datos.paga}
            onChange={(e) => setDatos({ ...datos, paga: e.target.value, solicitudId: "" })}
            opciones={[
              { valor: "ESTUDIO", texto: "El estudio" },
              { valor: "CLIENTE", texto: "El cliente (va a su cuenta)" },
            ]}
          />
          {datos.paga === "CLIENTE" ? (
            <SolicitudParaCompra
              obraId={ctx.obraId}
              moneda={datos.moneda as "ARS" | "USD"}
              valor={datos.solicitudId}
              alCambiar={(solicitudId) => setDatos({ ...datos, solicitudId })}
            />
          ) : null}
          <label className="etiqueta flex min-h-11 cursor-pointer items-center justify-center border border-tinta px-6 py-3">
            {subiendo ? "Subiendo…" : comprobante ? `Comprobante: ${comprobante.nombre}` : "Adjuntar comprobante (opcional)"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void adjuntar(f);
              }}
            />
          </label>
          <CamposProgramacion p={prog} setP={setProg} horarios={ctx.horarios} contactos={ctx.contactos} />
          {error ? (
            <Aviso>
              {error}
              {errorCuenta ? (
                <>
                  {" "}
                  <Link href={`/obras/${ctx.obraId}/gastos`} className="underline underline-offset-4">
                    Ir a los gastos del cliente
                  </Link>
                </>
              ) : null}
            </Aviso>
          ) : null}
          {falta ? <p className="text-sm text-tinta/70">{falta}</p> : null}
          <div className="flex gap-2">
            <Boton cargando={enviando} disabled={!!falta || subiendo} onClick={registrar}>
              Registrar compra
            </Boton>
            <Boton variante="texto" onClick={() => setAbierto(false)}>
              Cancelar
            </Boton>
          </div>
        </div>
      )}
    </section>
  );
}

/** CA-4.4, CA-5.1, H4, H5: reprogramar o programar la reposición, puede iniciar igual, cancelar. */
function AccionesEntrega({ e, ctx }: { e: Entrega; ctx: Ctx }) {
  const { api } = useSesion();
  const [modo, setModo] = useState<null | "programar" | "cancelar" | "habilitar">(null);
  const [prog, setProgState] = useState<Programacion>(() => ({
    ...programacionInicial(e.receptorUsuarioId ?? undefined),
    fecha: e.fecha ?? "",
    desde: e.desde ?? "09:00",
    hasta: e.hasta ?? "12:00",
    recibe: e.recibe,
    contactoExternoId: e.contactoExterno?.id ?? "",
  }));
  const setProg = (c: Partial<Programacion>) => setProgState((p) => ({ ...p, ...c }));
  const [motivo, setMotivo] = useState("");
  const conFaltante = [...new Set((e.pedidos ?? []).filter((l) => l.faltante).map((l) => l.tareaId))];
  const [tareaId, setTareaId] = useState(conFaltante[0] ?? "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = { params: { path: { eid: e.id } } };

  async function hacer(f: () => Promise<unknown>) {
    setEnviando(true);
    setError(null);
    try {
      await f();
      setModo(null);
      await ctx.alCambiar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  if (modo === null)
    return (
      <div className="flex flex-wrap gap-2">
        {e.estado === "EN_TRANSITO" ? (
          <>
            <Boton variante="secundario" onClick={() => setModo("programar")}>
              {e.fecha ? "Reprogramar" : "Programar"}
            </Boton>
            <Boton variante="texto" onClick={() => setModo("cancelar")}>
              Cancelar entrega
            </Boton>
          </>
        ) : null}
        {e.estado === "CON_FALTANTES" && conFaltante.length ? (
          <Boton variante="secundario" onClick={() => setModo("habilitar")}>
            Puede iniciar igual
          </Boton>
        ) : null}
      </div>
    );

  const falta = modo === "programar" ? faltaEnProgramacion(prog, ctx.horarios) : motivo.trim().length < 3 ? "Contá el motivo." : null;
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      {modo === "programar" ? <CamposProgramacion p={prog} setP={setProg} horarios={ctx.horarios} contactos={ctx.contactos} /> : null}
      {modo === "habilitar" && conFaltante.length > 1 ? (
        <Selector etiqueta="Tarea" value={tareaId} onChange={(ev) => setTareaId(ev.target.value)} opciones={conFaltante.map((t, i) => ({ valor: t, texto: `Tarea ${i + 1}` }))} />
      ) : null}
      {modo !== "programar" ? (
        <Campo etiqueta={modo === "cancelar" ? "Motivo de la cancelación" : "Por qué puede empezar sin lo que falta"} value={motivo} onChange={(ev) => setMotivo(ev.target.value)} />
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      {falta ? <p className="text-sm text-tinta/70">{falta}</p> : null}
      <div className="flex gap-2">
        <Boton
          cargando={enviando}
          disabled={!!falta}
          onClick={() =>
            hacer(() =>
              modo === "programar"
                ? pedir(api.PATCH("/materiales/entregas/{eid}/programacion", { ...path, body: { version: e.version, ...cuerpoProgramacion(prog) } }))
                : modo === "cancelar"
                  ? pedir(api.POST("/materiales/entregas/{eid}/cancelar", { ...path, body: { version: e.version, motivo: motivo.trim() } }))
                  : pedir(api.POST("/materiales/entregas/{eid}/puede-iniciar-igual", { ...path, body: { tareaId, motivo: motivo.trim() } })),
            )
          }
        >
          {modo === "programar" ? "Guardar" : modo === "cancelar" ? "Cancelar entrega" : "Habilitar el inicio"}
        </Boton>
        <Boton variante="texto" onClick={() => setModo(null)}>
          Volver
        </Boton>
      </div>
    </div>
  );
}

/** CA-3.5, CA-3.6: compras con monto por moneda y comprobante. */
function Compras({ compras, ctx, puedeAdjuntar }: { compras: CompraMaterial[]; ctx: Ctx; puedeAdjuntar: boolean }) {
  const { api, token } = useSesion();
  const [error, setError] = useState<string | null>(null);

  async function adjuntar(c: CompraMaterial, archivo: File) {
    setError(null);
    try {
      const id = await subirArchivoMateriales({ archivo, destino: { entidad: "compra-comprobante", entidadId: ctx.obraId }, token });
      await pedir(api.PUT("/materiales/compras/{cid}/comprobante", { params: { path: { cid: c.id } }, body: { version: c.version, comprobanteId: id } }));
      await ctx.alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <section aria-label="Compras" className="flex flex-col gap-2">
      <h2 className="text-xl">Compras</h2>
      <ul className="divide-y border-y text-sm">
        {compras.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <span>
              {c.proveedor} · {diaParaMostrar(c.registradaEn.slice(0, 10))}
              {c.paga === "CLIENTE" ? " · paga el cliente" : ""}
            </span>
            <span className="flex items-center gap-3">
              <span className="tabular-nums">{textoMonto(c.monto, c.moneda)}</span>
              {c.comprobante ? (
                <Boton
                  variante="texto"
                  onClick={() =>
                    void abrirArchivo(() => api.GET("/materiales/compras/{cid}/comprobante", { params: { path: { cid: c.id } }, parseAs: "blob" })).catch((e) =>
                      setError(mensajeDeError(e)),
                    )
                  }
                >
                  Comprobante
                </Boton>
              ) : puedeAdjuntar ? (
                <label className="min-h-11 cursor-pointer content-center text-xs underline">
                  Adjuntar comprobante
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void adjuntar(c, f);
                    }}
                  />
                </label>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-tinta/70">
        Total: {totalesPorMoneda(compras).map((t) => textoMonto(t.total, t.moneda)).join(" · ")}
      </p>
      {error ? <Aviso>{error}</Aviso> : null}
    </section>
  );
}
