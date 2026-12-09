"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto } from "@/components/ui/campo";
import { Deslizar } from "@/components/ui/deslizar";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { PresupuestoAceptado, PresupuestoPublico } from "@/lib/api/tipos";
import { cantidadParaMostrar, montoParaMostrar, porcentajeParaMostrar, previaDeAceptacion, vigenciaEnTexto } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { fechaHora } from "@/lib/textos";
import { useCarga } from "@/lib/use-carga";

type Aceptado = PresupuestoAceptado;

const ESTADO_CERRADO: Partial<Record<PresupuestoPublico["estado"], string>> = {
  ACEPTADO: "Aceptaste este presupuesto.",
  CAMBIOS_SOLICITADOS: "Pediste cambios. Te avisamos cuando esté la versión nueva.",
  VENCIDO: "Este presupuesto venció.",
  ANULADO: "Este presupuesto fue anulado.",
};

/** RF-14, RF-15 y RF-16: lo que ve el cliente con el link, sin costos ni márgenes. */
export function VistaPublica() {
  const { token } = useParams<{ token: string }>();
  const { api, estado: sesion } = useSesion();
  const [elegidas, setElegidas] = useState<string[] | null>(null);
  const [siguiente, setSiguiente] = useState<Aceptado | null>(null);

  // Con sesión, la API sabe si el cliente puede responder (D-024): se espera a saberlo.
  const cargar = useCallback(
    async () =>
      sesion === "cargando"
        ? null
        : pedir<PresupuestoPublico>(api.GET("/publico/presupuestos/{token}", { params: { path: { token } } })),
    [api, token, sesion],
  );
  const { datos: p, error, recargar } = useCarga(cargar);

  if (error) return <Aviso>{error}</Aviso>;
  if (!p)
    return (
      <p role="status" className="text-sm text-tinta/50">
        Cargando…
      </p>
    );

  const pendientes = p.partidas.filter((x) => x.estado === "PENDIENTE");
  const seleccion = elegidas ?? pendientes.map((x) => x.id);
  // CA-19.1: aceptado en parte, las pendientes vigentes se aceptan después (todas vencen con la versión).
  const despues = p.tipo === "ENCARGO" && p.acciones.puedeAceptarPendientes && !siguiente;
  const elige = p.tipo === "ENCARGO" && pendientes.length > 0 && (p.acciones.puedeAceptar || despues);
  const previa = elige ? previaDeAceptacion(p, seleccion) : null;
  const r = p.renglones;

  return (
    <article className="flex flex-col gap-8">
      {p.versionMasNueva ? (
        <Aviso>
          Hay una versión más nueva: {p.versionMasNueva.codigo}.{" "}
          {p.versionMasNueva.link ? (
            <a href={p.versionMasNueva.link} className="underline underline-offset-4">
              Ver la versión nueva
            </a>
          ) : null}
        </Aviso>
      ) : null}

      <header className="flex flex-col gap-2">
        <p className="etiqueta text-tinta/55">
          {p.codigo}
          {p.esAdicional ? " · Adicional" : ""}
        </p>
        <h1 className="text-3xl sm:text-4xl">{p.objeto}</h1>
        <p className="text-sm text-tinta/60">{p.direccion}</p>
        <p className="text-sm text-tinta/60">
          Emitido {fechaHora(p.emitidoEn)}
          {p.venceEn ? ` · vence ${fechaHora(p.venceEn)}` : ""}
          {p.estado === "ENVIADO" || p.estado === "VISTO" ? ` · ${vigenciaEnTexto(p.diasRestantes)}` : ""}
        </p>
      </header>

      {siguiente ? <Despues r={siguiente} token={token} /> : ESTADO_CERRADO[p.estado] ? <Aviso tipo="exito">{ESTADO_CERRADO[p.estado]}</Aviso> : null}

      {p.tipo === "OBRA" ? (
        <section aria-label="Trabajos" className="flex flex-col gap-6">
          {p.ambientes.map((a) => (
            <div key={a.id} className="flex flex-col gap-2">
              <h2 className="flex items-baseline justify-between gap-3 border-b pb-2 text-xl">
                {a.nombre} <span className="text-base tabular-nums">{montoParaMostrar(a.subtotal, p.moneda)}</span>
              </h2>
              <ul className="flex flex-col gap-1 text-sm">
                {a.items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-3">
                    <span>
                      {i.descripcion}
                      {i.matACargoCliente ? <span className="text-tinta/55"> · materiales a tu cargo</span> : null}
                    </span>
                    <span className="whitespace-nowrap text-tinta/60">
                      {cantidadParaMostrar(i.cantidad)} {i.unidad}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ) : (
        <section aria-label="Partidas" className="flex flex-col gap-4">
          {elige ? (
            <p className="text-sm text-tinta/60">
              {despues ? "Todavía podés aceptar las partidas que quedaron pendientes." : "Tildá las partidas que aceptás. Las demás quedan pendientes."}
            </p>
          ) : null}
          {p.partidas.map((x) => (
            <div key={x.id} className="flex flex-col gap-2 border p-4">
              <div className="flex items-start justify-between gap-3">
                {elige && x.estado === "PENDIENTE" ? (
                  <label className="flex min-h-11 items-center gap-3 text-lg">
                    <input
                      type="checkbox"
                      className="size-5 accent-tinta"
                      checked={seleccion.includes(x.id)}
                      onChange={(e) =>
                        setElegidas(e.target.checked ? [...seleccion, x.id] : seleccion.filter((id) => id !== x.id))
                      }
                    />
                    {x.numero}. {x.titulo}
                  </label>
                ) : (
                  <h2 className="text-lg">
                    {x.numero}. {x.titulo}
                    {x.estado === "ACEPTADA" ? <span className="etiqueta ml-2 text-salvia">Aceptada</span> : null}
                  </h2>
                )}
                <span className="whitespace-nowrap tabular-nums">{montoParaMostrar(x.precio, p.moneda)}</span>
              </div>
              <Lista items={x.vinietas} />
              {x.incluye.length ? <Lista titulo="Incluye" items={x.incluye} /> : null}
              {x.noIncluye.length ? <Lista titulo="No incluye" items={x.noIncluye} /> : null}
              {x.estado === "PENDIENTE" && x.venceEn && !elige ? <p className="text-xs text-tinta/55">Vigente hasta {fechaHora(x.venceEn)}</p> : null}
            </div>
          ))}
        </section>
      )}

      <section aria-label="Total" className="flex flex-col gap-1 border-y py-4 text-sm">
        <Renglon texto="Subtotal" valor={montoParaMostrar(r.subtotal, p.moneda)} />
        {r.imprevistos ? (
          <Renglon texto={`Imprevistos (${porcentajeParaMostrar(r.imprevistos.porcentaje)})`} valor={montoParaMostrar(r.imprevistos.monto, p.moneda)} />
        ) : null}
        {r.iva ? <Renglon texto={`IVA (${porcentajeParaMostrar(r.iva.porcentaje)})`} valor={montoParaMostrar(r.iva.monto, p.moneda)} /> : null}
        <Renglon texto="Total" valor={montoParaMostrar(r.total, p.moneda)} grande={!previa && !r.totalAceptado} />
        {r.totalAceptado ? <Renglon texto="Total aceptado" valor={montoParaMostrar(r.totalAceptado, p.moneda)} grande /> : null}
        {previa ? (
          <p className="flex items-baseline justify-between gap-3 text-lg" data-testid="total-elegido">
            <span>Total de lo que elegiste</span>
            <span className="tabular-nums">{montoParaMostrar(previa.total, p.moneda)}</span>
          </p>
        ) : null}
      </section>

      {p.cuotas.length ? (
        <section aria-label="Plan de pagos" className="flex flex-col gap-2">
          <h2 className="text-xl">Plan de pagos</h2>
          <ol className="flex flex-col divide-y border-y text-sm">
            {p.cuotas.map((c, n) => (
              <li key={c.numero} className="flex justify-between gap-3 py-2">
                <span>
                  {c.numero === 1 ? "Seña" : `Cuota ${c.numero}`} <span className="text-tinta/55">· {c.disparador}</span>
                </span>
                <span className="tabular-nums">{montoParaMostrar(previa ? previa.cuotas[n] : c.monto, p.moneda)}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {p.clausulas.length ? (
        <section aria-label="Términos" className="flex flex-col gap-3">
          <h2 className="text-xl">Términos</h2>
          {p.clausulas.map((c, n) => (
            <div key={n} className="text-sm">
              <h3 className="font-normal">{c.titulo}</h3>
              <p className="whitespace-pre-line text-tinta/70">{c.texto}</p>
            </div>
          ))}
        </section>
      ) : null}

      <Pdf token={token} />

      {!siguiente ? (
        <Acciones
          p={p}
          token={token}
          seleccion={elige ? seleccion : undefined}
          despues={despues}
          alAceptar={(x) => {
            setSiguiente(x);
            void recargar();
          }}
          alResponder={() => void recargar()}
        />
      ) : null}
    </article>
  );
}

function Renglon({ texto, valor, grande }: { texto: string; valor: string; grande?: boolean }) {
  return (
    <p className={`flex items-baseline justify-between gap-3 ${grande ? "text-lg" : "text-tinta/70"}`}>
      <span>{texto}</span>
      <span className="tabular-nums">{valor}</span>
    </p>
  );
}

function Lista({ titulo, items }: { titulo?: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="text-sm">
      {titulo ? <p className="etiqueta text-tinta/55">{titulo}</p> : null}
      <ul className="list-disc pl-5 text-tinta/75">
        {items.map((t, n) => (
          <li key={n}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

/** CA-14.4: el PDF, que no exige sesión. */
function Pdf({ token }: { token: string }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  async function abrir() {
    setError(null);
    const ventana = window.open("", "_blank");
    const r = await api.GET("/publico/presupuestos/{token}/pdf", { params: { path: { token } }, parseAs: "blob" });
    if (!r.response.ok || !(r.data instanceof Blob)) {
      ventana?.close();
      return setError(mensajeDeError(new ErrorApi({ status: r.response.status, codigo: r.response.status === 409 ? "PRESUPUESTO_ANULADO" : "NO_ENCONTRADO" })));
    }
    const url = URL.createObjectURL(r.data);
    if (ventana) ventana.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  return (
    <div className="flex flex-col gap-2">
      <Boton variante="secundario" onClick={() => void abrir()}>
        Descargar PDF
      </Boton>
      <Aviso>{error}</Aviso>
    </div>
  );
}

function Acciones({
  p,
  token,
  seleccion,
  despues,
  alAceptar,
  alResponder,
}: {
  p: PresupuestoPublico;
  token: string;
  seleccion?: string[];
  despues: boolean;
  alAceptar: (r: Aceptado) => void;
  alResponder: () => void;
}) {
  const { api, usuario } = useSesion();
  const [terminos, setTerminos] = useState(false);
  const [cambios, setCambios] = useState(false);
  const [comentario, setComentario] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actualizacionPedida, setActualizacionPedida] = useState(false);
  const { puedeAceptar, puedePedirCambios, puedePedirActualizacion } = p.acciones;

  async function intentar(nombre: string, f: () => Promise<void>) {
    setOcupado(nombre);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(null);
    }
  }

  const aceptar = () =>
    intentar("aceptar", async () => {
      const r = await pedir<Aceptado>(
        despues
          ? api.POST("/publico/presupuestos/{token}/partidas/aceptar", {
              params: { path: { token } },
              body: { aceptaTerminos: true, partidas: seleccion ?? [] },
            })
          : api.POST("/publico/presupuestos/{token}/aceptar", {
              params: { path: { token } },
              body: { aceptaTerminos: true, ...(seleccion ? { partidas: seleccion } : {}) },
            }),
      );
      alAceptar(r);
    });

  async function pedirCambios(e: FormEvent) {
    e.preventDefault();
    await intentar("cambios", async () => {
      await pedir(api.POST("/publico/presupuestos/{token}/pedir-cambios", { params: { path: { token } }, body: { comentario: comentario.trim() } }));
      alResponder();
    });
  }

  // Aceptar pendientes siempre exige sesión: la cuenta se creó al aceptar.
  if (!usuario && (despues || (p.requiereSesion && (puedeAceptar || puedePedirCambios)))) {
    const volver = encodeURIComponent(`/p/${token}`);
    return (
      <section aria-label="Responder" className="flex flex-col gap-3">
        <p className="text-sm">Para aceptar o pedir cambios, iniciá sesión con tu cuenta.</p>
        <Link
          href={`/login?presupuesto=${encodeURIComponent(token)}&siguiente=${volver}`}
          className="etiqueta inline-flex min-h-11 items-center justify-center bg-tinta px-6 py-3 text-marfil hover:bg-salvia"
        >
          Iniciar sesión
        </Link>
      </section>
    );
  }

  return (
    <section aria-label="Responder" className="flex flex-col gap-5">
      {puedeAceptar || despues ? (
        <div className="flex flex-col gap-4">
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-tinta" checked={terminos} onChange={(e) => setTerminos(e.target.checked)} />
            Leí y acepto los trabajos, el plan de pagos y los términos de este presupuesto.
          </label>
          {seleccion && seleccion.length === 0 ? <p className="text-sm text-tinta/60">Elegí al menos una partida.</p> : null}
          <Deslizar
            etiqueta="Deslizá para aceptar"
            disabled={!terminos || (seleccion?.length === 0)}
            cargando={ocupado === "aceptar"}
            alConfirmar={() => void aceptar()}
          />
        </div>
      ) : null}

      {puedePedirCambios ? (
        cambios ? (
          <form onSubmit={pedirCambios} aria-label="Pedir cambios" className="flex flex-col gap-3">
            <AreaTexto etiqueta="¿Qué querés cambiar?" value={comentario} maxLength={2000} required onChange={(e) => setComentario(e.target.value)} />
            <div className="flex flex-wrap gap-3">
              <Boton type="submit" cargando={ocupado === "cambios"} disabled={!comentario.trim()}>
                Enviar pedido
              </Boton>
              <Boton type="button" variante="secundario" onClick={() => setCambios(false)}>
                Cancelar
              </Boton>
            </div>
          </form>
        ) : (
          <Boton variante="secundario" onClick={() => setCambios(true)}>
            Pedir cambios
          </Boton>
        )
      ) : null}

      {puedePedirActualizacion ? (
        actualizacionPedida ? (
          <Aviso tipo="exito">Listo, le avisamos a la arquitecta que querés una versión actualizada.</Aviso>
        ) : (
          <Boton
            variante="secundario"
            cargando={ocupado === "actualizacion"}
            onClick={() =>
              void intentar("actualizacion", async () => {
                await pedir(api.POST("/publico/presupuestos/{token}/pedir-actualizacion", { params: { path: { token } } }));
                setActualizacionPedida(true);
              })
            }
          >
            Pedir una versión actualizada
          </Boton>
        )
      ) : null}

      <Aviso>{error}</Aviso>
    </section>
  );
}

/** CA-15.4 y CA-10.4: después de aceptar, la cuenta, la seña o esperar el plan. */
function Despues({ r, token }: { r: Aceptado; token: string }) {
  const clase = "etiqueta inline-flex min-h-11 items-center justify-center bg-tinta px-6 py-3 text-marfil hover:bg-salvia";
  const esperaPlan = "La arquitecta va a confirmar el plan de pagos de lo que aceptaste; te avisamos cuando puedas pagar la seña.";
  return (
    <div role="status" className="flex flex-col gap-3 border-l-2 border-salvia bg-salvia/10 px-4 py-4">
      <p className="text-lg">¡Gracias! Aceptaste el presupuesto.</p>
      {r.siguiente === "CREAR_CUENTA" ? (
        <>
          <p className="text-sm">
            El próximo paso es crear tu cuenta, desde donde vas a pagar la seña y seguir la obra.
            {r.planPendiente ? ` ${esperaPlan}` : ""}
          </p>
          <Link href={`/registro?presupuesto=${encodeURIComponent(token)}`} className={clase}>
            Crear mi cuenta
          </Link>
        </>
      ) : r.siguiente === "ESPERAR_PLAN" ? (
        <p className="text-sm">{esperaPlan}</p>
      ) : (
        <>
          <p className="text-sm">El próximo paso es pagar la seña desde tu cuenta.</p>
          <Link href="/" className={clase}>
            Ir a mi cuenta
          </Link>
        </>
      )}
    </div>
  );
}
