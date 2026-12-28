"use client";

// Spec 013 (CA-1.1, CA-4.1, H2, H3, H6): la Arquitecta crea una selección con
// fecha límite y de 2 a 4 opciones. Cada opción es libre (foto por tus o link,
// precio de referencia, medidas y notas) o un producto ACTIVO del catálogo del
// estudio con su cantidad (el precio se congela al ofrecerlo). A lo sumo una
// recomendada. Una vez enviada, las opciones no cambian: se cancela y se crea otra.
import { useCallback, useState } from "react";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { ProductoCatalogoEstudio } from "@/lib/api/tipos";
import { hoyIso } from "@/lib/cobros";
import { nuevoId } from "@/lib/ids";
import { aDecimalApi, montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { armarSeleccion, type BorradorOpcion, type ErroresSeleccion, marcarRecomendada, opcionVacia, totalOpcion } from "@/lib/terminaciones";
import { useCarga } from "@/lib/use-carga";

export function NuevaSeleccion({ obraId, alCrear, alCancelar }: { obraId: string; alCrear: (texto: string) => Promise<void>; alCancelar: () => void }) {
  const { api } = useSesion();
  const cargarProductos = useCallback(
    () => pedir<ProductoCatalogoEstudio[]>(api.GET("/catalogo-estudio/productos", { params: { query: { estado: "ACTIVO" } } })),
    [api],
  );
  const { datos: productos, error: errorProductos } = useCarga(cargarProductos);
  const [id] = useState(nuevoId);
  const [ubicacion, setUbicacion] = useState("");
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fechaLimite, setFechaLimite] = useState("");
  const [opciones, setOpciones] = useState<BorradorOpcion[]>(() => [opcionVacia(nuevoId()), opcionVacia(nuevoId())]);
  const [fotos, setFotos] = useState<Record<string, string>>({});
  const [errores, setErrores] = useState<ErroresSeleccion>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cambiar = (oid: string, cambios: Partial<BorradorOpcion>) => setOpciones((os) => os.map((o) => (o.id === oid ? { ...o, ...cambios } : o)));

  async function crear() {
    const r = armarSeleccion({ id, ubicacion, titulo, descripcion, fechaLimite, opciones, hoy: hoyIso() });
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      await pedir(api.POST("/obras/{obraId}/selecciones", { params: { path: { obraId } }, body: r.cuerpo }));
      await alCrear(`Selección "${r.cuerpo.titulo}" enviada: avisamos al cliente por email.`);
    } catch (e) {
      setError(mensajeDeError(e));
      setOcupado(false);
    }
  }

  return (
    <section aria-label="Nueva selección" className="flex flex-col gap-5 border p-4">
      <h2 className="text-2xl">Nueva selección</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          etiqueta="Ítem o ambiente"
          placeholder="Baño principal"
          value={ubicacion}
          maxLength={120}
          onChange={(e) => setUbicacion(e.target.value)}
          error={errores.ubicacion}
        />
        <Campo etiqueta="Qué hay que elegir" placeholder="Grifería" value={titulo} maxLength={200} onChange={(e) => setTitulo(e.target.value)} error={errores.titulo} />
        <Campo
          etiqueta="Fecha límite"
          type="date"
          min={hoyIso()}
          value={fechaLimite}
          onChange={(e) => setFechaLimite(e.target.value)}
          error={errores.fechaLimite}
        />
      </div>
      <AreaTexto etiqueta="Descripción (opcional)" value={descripcion} maxLength={1000} onChange={(e) => setDescripcion(e.target.value)} error={errores.descripcion} />

      <div className="flex flex-col gap-4">
        <h3 className="etiqueta text-tinta/60">Opciones (de 2 a 4)</h3>
        {errorProductos ? <Aviso>No pudimos traer el catálogo del estudio: {errorProductos}</Aviso> : null}
        {opciones.map((o, i) => {
          const producto = productos?.find((p) => p.id === o.productoId);
          const cantidad = aDecimalApi(o.cantidad);
          return (
            <fieldset key={o.id} className="flex flex-col gap-3 border p-3">
              <legend className="px-1">Opción {i + 1}</legend>
              <Selector
                etiqueta="Tipo de opción"
                value={o.tipo}
                onChange={(e) => cambiar(o.id, { ...opcionVacia(o.id, e.target.value as BorradorOpcion["tipo"]), recomendada: o.recomendada })}
                opciones={[
                  { valor: "LIBRE", texto: "Libre (foto o link)" },
                  { valor: "CATALOGO", texto: "Del catálogo del estudio" },
                ]}
              />
              {o.tipo === "CATALOGO" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Selector
                    etiqueta="Producto"
                    value={o.productoId ?? ""}
                    onChange={(e) => cambiar(o.id, { productoId: e.target.value || null })}
                    opciones={[
                      { valor: "", texto: productos?.length ? "Elegí un producto" : "No hay productos activos" },
                      ...(productos ?? []).map((p) => ({ valor: p.id, texto: `${p.nombre} · ${montoParaMostrar(p.precioVenta)}` })),
                    ]}
                  />
                  <Campo etiqueta="Cantidad" inputMode="decimal" value={o.cantidad} onChange={(e) => cambiar(o.id, { cantidad: e.target.value })} />
                  {producto && cantidad ? (
                    <p className="text-sm text-tinta/70 sm:col-span-2">
                      Total para el cliente: {montoParaMostrar(totalOpcion(cantidad, producto.precioVenta))}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo etiqueta="Título" value={o.titulo} maxLength={200} onChange={(e) => cambiar(o.id, { titulo: e.target.value })} />
                  <Campo etiqueta="Link" type="url" placeholder="https://" value={o.link} maxLength={500} onChange={(e) => cambiar(o.id, { link: e.target.value })} />
                  <Campo
                    etiqueta="Precio de referencia (opcional)"
                    inputMode="decimal"
                    value={o.precioOrientativo}
                    onChange={(e) => cambiar(o.id, { precioOrientativo: e.target.value })}
                    ayuda="Orientativo: no cambia el presupuesto."
                  />
                  <Campo etiqueta="Medidas (opcional)" value={o.medidas} maxLength={200} onChange={(e) => cambiar(o.id, { medidas: e.target.value })} />
                  <AreaTexto
                    etiqueta="Notas (opcional)"
                    className="sm:col-span-2"
                    value={o.notas}
                    maxLength={1000}
                    onChange={(e) => cambiar(o.id, { notas: e.target.value })}
                  />
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    {o.fotoId ? <p className="text-sm">Foto: {fotos[o.id]}</p> : null}
                    <SubirArchivo
                      etiqueta={o.fotoId ? "Cambiar foto" : "Subir foto"}
                      destino={{ entidad: "terminaciones-opcion-foto", entidadId: obraId }}
                      alSubir={(archivoId, nombre) => {
                        cambiar(o.id, { fotoId: archivoId });
                        setFotos((f) => ({ ...f, [o.id]: nombre }));
                      }}
                    />
                  </div>
                </div>
              )}
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={o.recomendada} onChange={() => setOpciones((os) => marcarRecomendada(os, o.id))} className="h-5 w-5" />
                Recomendada
              </label>
              {errores.porOpcion?.[o.id] ? (
                <p role="alert" className="text-xs">
                  {errores.porOpcion[o.id]}
                </p>
              ) : null}
              {opciones.length > 2 ? (
                <Boton variante="texto" className="self-start" onClick={() => setOpciones((os) => os.filter((x) => x.id !== o.id))}>
                  Quitar opción {i + 1}
                </Boton>
              ) : null}
            </fieldset>
          );
        })}
        {opciones.length < 4 ? (
          <Boton variante="secundario" className="self-start" onClick={() => setOpciones((os) => [...os, opcionVacia(nuevoId())])}>
            Agregar opción
          </Boton>
        ) : null}
        {errores.opciones ? <p role="alert" className="text-sm">{errores.opciones}</p> : null}
      </div>

      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={ocupado} onClick={() => void crear()}>
          Enviar al cliente
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
    </section>
  );
}
