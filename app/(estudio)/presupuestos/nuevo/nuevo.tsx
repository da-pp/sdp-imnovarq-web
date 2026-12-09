"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { SelectorCliente } from "@/app/(estudio)/agenda/selector-cliente";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { erroresPorCampo, mensajeDeError, pedir } from "@/lib/api/errores";
import type {
  EventoLineaDeTiempo,
  FichaCliente,
  Moneda,
  OrigenPresupuesto,
  Plantilla,
  Presupuesto,
  Relevamiento,
  ResumenPresupuesto,
  TipoPresupuesto,
} from "@/lib/api/tipos";
import { nombreCliente } from "@/lib/clientes";
import { nuevoId } from "@/lib/ids";
import { claveAvisos, NOMBRE_ESTADO_PRESUPUESTO } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

type TipoOrigen = OrigenPresupuesto["tipo"];

/** CA-5.1: cliente, tipo, objeto, dirección y punto de partida. */
export function NuevoPresupuesto() {
  const { api } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const [id] = useState(() => nuevoId());
  const [cliente, setCliente] = useState<{ id: string; nombre: string } | null>(null);
  const [tipo, setTipo] = useState<TipoPresupuesto>("OBRA");
  const [moneda, setMoneda] = useState<Moneda>("ARS");
  const [objeto, setObjeto] = useState("");
  const [direccion, setDireccion] = useState("");
  const [origen, setOrigen] = useState<TipoOrigen>(params.get("relevamiento") ? "RELEVAMIENTO" : "BLANCO");
  const [referencia, setReferencia] = useState(params.get("relevamiento") ?? "");
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [anteriores, setAnteriores] = useState<ResumenPresupuesto[]>([]);
  const [relevamientos, setRelevamientos] = useState<EventoLineaDeTiempo[]>([]);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Cliente que viene de la ficha o del relevamiento.
  useEffect(() => {
    const clienteId = params.get("cliente");
    if (!clienteId) return;
    void pedir<FichaCliente>(api.GET("/clientes/{id}", { params: { path: { id: clienteId } } }))
      .then((f) => setCliente({ id: f.id, nombre: nombreCliente(f) }))
      .catch(() => undefined);
  }, [api, params]);

  useEffect(() => {
    void pedir<Plantilla[]>(api.GET("/plantillas"))
      .then(setPlantillas)
      .catch(() => undefined);
  }, [api]);

  // Lo que depende del cliente: sus presupuestos (duplicar) y sus relevamientos.
  useEffect(() => {
    if (!cliente) return;
    void pedir<ResumenPresupuesto[]>(api.GET("/presupuestos", { params: { query: { clienteId: cliente.id } } }))
      .then(setAnteriores)
      .catch(() => setAnteriores([]));
    void pedir<{ eventos: EventoLineaDeTiempo[] }>(api.GET("/clientes/{id}/linea-de-tiempo", { params: { path: { id: cliente.id } } }))
      .then((l) => setRelevamientos(l.eventos.filter((e) => e.tipo === "RELEVAMIENTO")))
      .catch(() => setRelevamientos([]));
  }, [api, cliente]);

  // Desde un relevamiento, la dirección es la suya.
  useEffect(() => {
    if (origen !== "RELEVAMIENTO" || !referencia) return;
    void pedir<Relevamiento>(api.GET("/relevamientos/{id}", { params: { path: { id: referencia } } }))
      .then((r) => setDireccion((d) => d || r.direccion))
      .catch(() => undefined);
  }, [api, origen, referencia]);

  const opcionesOrigen: { valor: TipoOrigen; texto: string }[] = [
    { valor: "BLANCO", texto: "En blanco" },
    { valor: "PLANTILLA", texto: "Desde una plantilla" },
    { valor: "DUPLICADO", texto: "Duplicar uno anterior" },
    ...(tipo === "OBRA" ? [{ valor: "RELEVAMIENTO" as const, texto: "Desde un relevamiento" }] : []),
  ];

  function origenElegido(): OrigenPresupuesto | null {
    switch (origen) {
      case "BLANCO":
        return { tipo: "BLANCO" };
      case "PLANTILLA":
        return referencia ? { tipo: "PLANTILLA", plantillaId: referencia } : null;
      case "DUPLICADO":
        return referencia ? { tipo: "DUPLICADO", presupuestoId: referencia } : null;
      case "RELEVAMIENTO":
        return referencia ? { tipo: "RELEVAMIENTO", relevamientoId: referencia } : null;
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const o = origenElegido();
    const faltan: Record<string, string> = {};
    if (!cliente) faltan.clienteId = "Elegí el cliente";
    if (!o) faltan.origen = "Elegí desde dónde empezar";
    setErrores(faltan);
    if (!cliente || !o) return;
    setGuardando(true);
    setError(null);
    try {
      const p = await pedir<Presupuesto>(
        api.POST("/presupuestos", {
          body: { id, clienteId: cliente.id, tipo, moneda: tipo === "OBRA" ? "ARS" : moneda, objeto: objeto.trim(), direccion: direccion.trim(), origen: o },
        }),
      );
      if (p.avisos?.length) sessionStorage.setItem(claveAvisos(p.id), JSON.stringify(p.avisos));
      router.push(`/presupuestos/${p.id}`);
    } catch (e) {
      setError(mensajeDeError(e));
      setErrores(erroresPorCampo(e));
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex max-w-2xl flex-col gap-6" aria-label="Nuevo presupuesto">
      <h1 className="text-4xl">Nuevo presupuesto</h1>
      <SelectorCliente
        valor={cliente}
        alElegir={(c) => {
          setCliente(c);
          if (origen === "DUPLICADO" || origen === "RELEVAMIENTO") setReferencia("");
        }}
        error={errores.clienteId}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Selector
          etiqueta="Tipo"
          value={tipo}
          onChange={(e) => {
            const t = e.target.value as TipoPresupuesto;
            setTipo(t);
            if (t === "ENCARGO" && origen === "RELEVAMIENTO") setOrigen("BLANCO");
            setReferencia("");
          }}
          opciones={[
            { valor: "OBRA", texto: "Obra (ambientes e ítems)" },
            { valor: "ENCARGO", texto: "Encargo (partidas)" },
          ]}
        />
        <Selector
          etiqueta="Moneda"
          value={tipo === "OBRA" ? "ARS" : moneda}
          disabled={tipo === "OBRA"}
          onChange={(e) => setMoneda(e.target.value as Moneda)}
          opciones={[
            { valor: "ARS", texto: "Pesos" },
            { valor: "USD", texto: "Dólares" },
          ]}
        />
      </div>
      <Campo
        etiqueta="Objeto"
        placeholder="Reforma integral baño y cocina"
        value={objeto}
        maxLength={300}
        required
        error={errores.objeto}
        onChange={(e) => setObjeto(e.target.value)}
      />
      <Campo
        etiqueta="Dirección de la obra"
        value={direccion}
        maxLength={300}
        required
        error={errores.direccion}
        onChange={(e) => setDireccion(e.target.value)}
      />
      <fieldset className="flex flex-col gap-3">
        <legend className="etiqueta mb-2 text-tinta/60">Punto de partida</legend>
        <div className="flex flex-wrap gap-x-6">
          {opcionesOrigen.map((o) => (
            <label key={o.valor} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="origen"
                className="size-5"
                checked={origen === o.valor}
                onChange={() => {
                  setOrigen(o.valor);
                  setReferencia("");
                }}
              />
              {o.texto}
            </label>
          ))}
        </div>
        {origen === "PLANTILLA" ? (
          <Selector
            etiqueta="Plantilla"
            value={referencia}
            onChange={(e) => setReferencia(e.target.value)}
            opciones={[
              { valor: "", texto: "Elegí una plantilla" },
              ...plantillas.filter((p) => p.tipo === tipo).map((p) => ({ valor: p.id, texto: p.nombre })),
            ]}
          />
        ) : null}
        {origen === "DUPLICADO" ? (
          <Selector
            etiqueta="Presupuesto a duplicar"
            value={referencia}
            onChange={(e) => setReferencia(e.target.value)}
            opciones={[
              { valor: "", texto: cliente ? "Elegí un presupuesto" : "Elegí primero el cliente" },
              ...anteriores
                .filter((p) => p.tipo === tipo)
                .map((p) => ({ valor: p.id, texto: `${p.codigo} · ${p.objeto} (${NOMBRE_ESTADO_PRESUPUESTO[p.estado].toLowerCase()})` })),
            ]}
          />
        ) : null}
        {origen === "RELEVAMIENTO" ? (
          <Selector
            etiqueta="Relevamiento"
            value={referencia}
            onChange={(e) => setReferencia(e.target.value)}
            opciones={[
              { valor: "", texto: cliente ? "Elegí un relevamiento" : "Elegí primero el cliente" },
              ...relevamientos.map((r) => ({ valor: r.id, texto: r.titulo })),
              ...(referencia && !relevamientos.some((r) => r.id === referencia) ? [{ valor: referencia, texto: "El relevamiento elegido" }] : []),
            ]}
          />
        ) : null}
        {errores.origen ? (
          <p role="alert" className="text-xs text-tinta">
            {errores.origen}
          </p>
        ) : null}
      </fieldset>
      <Aviso>{error}</Aviso>
      <div className="flex flex-wrap gap-3">
        <Boton type="submit" cargando={guardando}>
          Crear borrador
        </Boton>
        <Boton type="button" variante="secundario" onClick={() => router.back()}>
          Cancelar
        </Boton>
      </div>
    </form>
  );
}
