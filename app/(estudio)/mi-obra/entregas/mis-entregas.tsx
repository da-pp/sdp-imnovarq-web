"use client";

// Spec 009 (RF-7, CA-4.1): el cliente agenda la entrega de lo que compró y
// recibe lo que le toca. Lenguaje llano y sin montos.
import { useCallback, useState } from "react";
import { Recibir, TarjetaEntrega } from "@/components/materiales/entrega";
import { CamposProgramacion, type Programacion, programacionInicial } from "@/components/materiales/programar";
import { subirArchivoMateriales } from "@/components/materiales/subir";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { ErrorApi, mensajeDeError, pedir } from "@/lib/api/errores";
import type { ContactoEntrega, ObraDeLista } from "@/lib/api/tipos";
import { type Entrega, textoFranja } from "@/lib/materiales";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

type Datos = { entregas: Entrega[]; obras: ObraDeLista[] };

export function MisEntregas() {
  const { api } = useSesion();
  const cargar = useCallback(async (): Promise<Datos> => {
    const [entregas, obras] = await Promise.all([
      pedir<Entrega[]>(api.GET("/mis-entregas")),
      pedir<ObraDeLista[]>(api.GET("/obras", { params: { query: {} } })),
    ]);
    return { entregas, obras: obras.filter((o) => !["CANCELADA", "CERRADA"].includes(o.estado)) };
  }, [api]);
  const { datos, error, cargando, recargar } = useCarga(cargar);

  if (cargando && !datos) return <p role="status">Cargando…</p>;
  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return null;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 pb-24">
      <header>
        <p className="etiqueta text-salvia">Mi obra</p>
        <h1 className="font-serif text-4xl">Entregas</h1>
      </header>
      {datos.obras.length ? <CompraDirecta obras={datos.obras} alCambiar={recargar} /> : null}
      {datos.entregas.length ? (
        <section aria-label="Tus entregas" className="flex flex-col gap-3">
          {datos.entregas.map((e) => (
            <TarjetaEntrega key={e.id} e={e}>
              <Recibir e={e} alCambiar={recargar} />
            </TarjetaEntrega>
          ))}
        </section>
      ) : (
        <EstadoVacio titulo="Sin entregas" pista="Si compraste algo para la obra, avisanos cuándo llega." />
      )}
    </div>
  );
}

/** CA-7.1: dónde, qué, factura y cuándo llega; sin monto. */
function CompraDirecta({ obras, alCambiar }: { obras: ObraDeLista[]; alCambiar: () => Promise<void> }) {
  const { api, token } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [obraId, setObraId] = useState(obras[0].id);
  const [id, setId] = useState(() => crypto.randomUUID());
  const [proveedor, setProveedor] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [factura, setFactura] = useState<{ id: string; nombre: string } | null>(null);
  const [contactos, setContactos] = useState<ContactoEntrega[]>([]);
  const [prog, setProgState] = useState<Programacion>(() => ({ ...programacionInicial(), recibe: "CLIENTE" }));
  const setProg = (c: Partial<Programacion>) => setProgState((p) => ({ ...p, ...c }));
  const [pideMotivo, setPideMotivo] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function abrir() {
    setAbierto(true);
    const cs = await pedir<ContactoEntrega[]>(api.GET("/obras/{id}/contactos-entrega", { params: { path: { id: obraId } } })).catch(() => []);
    setContactos(cs);
  }

  async function adjuntar(archivo: File) {
    setSubiendo(true);
    setError(null);
    try {
      const fid = await subirArchivoMateriales({ archivo, destino: { entidad: "compra-directa-factura", entidadId: obraId }, token });
      setFactura({ id: fid, nombre: archivo.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir");
    } finally {
      setSubiendo(false);
    }
  }

  const falta = !proveedor.trim()
    ? "Contá dónde lo compraste."
    : !descripcion.trim()
      ? "Contá qué compraste."
      : !prog.fecha
        ? "Elegí el día en que llega."
        : !(prog.desde < prog.hasta)
          ? "La franja termina después de empezar."
          : prog.recibe === "ENCARGADO" && !prog.contactoExternoId
            ? "Elegí quién recibe."
            : pideMotivo !== null && prog.motivoFueraReglamento.trim().length < 3
              ? "Contá por qué llega fuera del horario permitido."
              : null;

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      await pedir(
        api.POST("/obras/{id}/compras-directas", {
          params: { path: { id: obraId } },
          body: {
            id,
            proveedor: proveedor.trim(),
            descripcion: descripcion.trim(),
            ...(factura ? { facturaId: factura.id } : {}),
            fecha: prog.fecha,
            desde: prog.desde,
            hasta: prog.hasta,
            ...(prog.motivoFueraReglamento.trim() ? { motivoFueraReglamento: prog.motivoFueraReglamento.trim() } : {}),
            ...(prog.recibe === "ENCARGADO" && prog.contactoExternoId ? { contactoExternoId: prog.contactoExternoId } : {}),
          },
        }),
      );
      setAbierto(false);
      setId(crypto.randomUUID());
      setProveedor("");
      setDescripcion("");
      setFactura(null);
      setPideMotivo(null);
      await alCambiar();
    } catch (e) {
      if (e instanceof ErrorApi && e.codigo === "FRANJA_FUERA_DE_REGLAMENTO") {
        const fr = (e.problema.franjasPermitidas as { desde: string; hasta: string }[] | undefined) ?? [];
        setPideMotivo(fr.length ? `Ese día la obra recibe de ${fr.map((v) => textoFranja(v.desde, v.hasta)).join(" y ")}.` : "Ese día la obra no recibe entregas.");
      } else setError(mensajeDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  if (!abierto)
    return (
      <Boton className="self-start" onClick={() => void abrir()}>
        Registré una compra
      </Boton>
    );
  return (
    <section aria-label="Registré una compra" className="flex flex-col gap-3 border p-4">
      {obras.length > 1 ? (
        <Selector etiqueta="Obra" value={obraId} onChange={(e) => setObraId(e.target.value)} opciones={obras.map((o) => ({ valor: o.id, texto: o.nombre }))} />
      ) : null}
      <Campo etiqueta="Dónde lo compraste" value={proveedor} onChange={(e) => setProveedor(e.target.value)} />
      <Campo etiqueta="Qué compraste" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
      <label className="etiqueta flex min-h-11 cursor-pointer items-center justify-center border border-tinta px-6 py-3">
        {subiendo ? "Subiendo…" : factura ? `Factura: ${factura.nombre}` : "Adjuntar la factura (opcional)"}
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
      <CamposProgramacion
        p={prog}
        setP={(c) => {
          setProg(c);
          if (c.fecha || c.desde || c.hasta) setPideMotivo(null);
        }}
        horarios={null}
        contactos={contactos}
        receptores={["CLIENTE", "ENCARGADO"]}
      />
      {pideMotivo !== null ? (
        <div role="alert" className="flex flex-col gap-2 border-l-2 border-tinta bg-tinta/5 px-3 py-2 text-sm">
          <p>Ese horario queda fuera de lo que permite el edificio. {pideMotivo}</p>
          <Campo etiqueta="Por qué llega en ese horario" value={prog.motivoFueraReglamento} onChange={(e) => setProg({ motivoFueraReglamento: e.target.value })} />
        </div>
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
      {falta ? <p className="text-sm text-tinta/70">{falta}</p> : null}
      <div className="flex gap-2">
        <Boton cargando={enviando} disabled={!!falta || subiendo} onClick={enviar}>
          Avisar la entrega
        </Boton>
        <Boton variante="texto" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
