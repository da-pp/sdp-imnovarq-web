"use client";

// Spec 013 (CA-3.1, CA-3.2, H17): alta y edición de un producto del catálogo
// del estudio, con el margen al lado del costo como pista (el que vale lo
// calcula la API al guardar). Las fotos se suben por tus una vez creado el
// producto (la foto cuelga del producto), hasta 8; quitar una borra el vínculo.
import { useState } from "react";
import { FotoApi } from "@/components/catalogo-estudio/foto";
import { SubirArchivo } from "@/components/legajos/archivo";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { AltaProductoCatalogo, ProductoCatalogoEstudio } from "@/lib/api/tipos";
import {
  armarEdicionProducto,
  armarProducto,
  CATEGORIAS,
  type ErroresProducto,
  type FormularioProducto as Formulario,
  formularioDe,
  margenDeFormulario,
  margenParaMostrar,
  MAX_FOTOS_PRODUCTO,
  NOMBRE_CATEGORIA,
} from "@/lib/catalogo-estudio";
import { nuevoId } from "@/lib/ids";
import { useSesion } from "@/lib/sesion/sesion";

export function FormularioProducto({
  producto,
  alGuardar,
  alCambiarFotos,
  alCancelar,
}: {
  producto: ProductoCatalogoEstudio | null;
  alGuardar: (p: ProductoCatalogoEstudio, texto: string) => Promise<void>;
  alCambiarFotos: () => Promise<void>;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const [id] = useState(nuevoId);
  const [f, setF] = useState<Formulario>(() => formularioDe(producto ?? undefined));
  const [errores, setErrores] = useState<ErroresProducto>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pista = margenDeFormulario(f.precioVenta, f.costo);
  const cambiar = (campo: keyof Formulario) => (e: { target: { value: string } }) => setF({ ...f, [campo]: e.target.value });

  async function guardar() {
    const edicion = producto ? armarEdicionProducto(producto.version, f) : null;
    const alta = producto ? null : armarProducto(id, f);
    const r = edicion ?? alta!;
    if ("errores" in r) return setErrores(r.errores);
    setErrores({});
    setError(null);
    setOcupado(true);
    try {
      const p =
        producto && edicion && "cuerpo" in edicion
          ? await pedir<ProductoCatalogoEstudio>(
              api.PATCH("/catalogo-estudio/productos/{id}", { params: { path: { id: producto.id } }, body: edicion.cuerpo }),
            )
          : await pedir<ProductoCatalogoEstudio>(api.POST("/catalogo-estudio/productos", { body: (alta as { cuerpo: AltaProductoCatalogo }).cuerpo }));
      await alGuardar(p, producto ? "Producto actualizado." : "Producto guardado. Ya podés sumarle fotos.");
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-label={producto ? `Editar ${producto.nombre}` : "Nuevo producto"} className="flex flex-col gap-4 border p-4">
      <h2 className="text-2xl">{producto ? "Editar producto" : "Nuevo producto"}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre" value={f.nombre} maxLength={200} onChange={cambiar("nombre")} error={errores.nombre} />
        <Selector
          etiqueta="Categoría"
          value={f.categoria}
          onChange={(e) => setF({ ...f, categoria: e.target.value as Formulario["categoria"] })}
          opciones={CATEGORIAS.map((c) => ({ valor: c, texto: NOMBRE_CATEGORIA[c] }))}
        />
        <Campo etiqueta="Medidas" value={f.medidas} maxLength={200} onChange={cambiar("medidas")} error={errores.medidas} ayuda="Opcional" />
        <Campo etiqueta="Proveedor" value={f.proveedor} maxLength={200} onChange={cambiar("proveedor")} error={errores.proveedor} />
        <Campo etiqueta="Precio de venta" inputMode="decimal" value={f.precioVenta} onChange={cambiar("precioVenta")} error={errores.precioVenta} />
        <Campo
          etiqueta="Costo (no lo ve el cliente)"
          inputMode="decimal"
          value={f.costo}
          onChange={cambiar("costo")}
          error={errores.costo}
          ayuda={pista ? `Margen: ${margenParaMostrar(pista)}` : undefined}
        />
      </div>
      <AreaTexto etiqueta="Descripción (opcional)" value={f.descripcion} maxLength={1000} onChange={cambiar("descripcion")} error={errores.descripcion} />
      {error ? <Aviso>{error}</Aviso> : null}
      <div className="flex flex-wrap gap-4">
        <Boton cargando={ocupado} onClick={() => void guardar()}>
          {producto ? "Guardar cambios" : "Guardar producto"}
        </Boton>
        <Boton variante="texto" type="button" onClick={alCancelar}>
          {producto ? "Cerrar" : "Cancelar"}
        </Boton>
      </div>
      {producto ? <FotosProducto producto={producto} alCambiar={alCambiarFotos} /> : null}
    </section>
  );
}

function FotosProducto({ producto, alCambiar }: { producto: ProductoCatalogoEstudio; alCambiar: () => Promise<void> }) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const lleno = producto.fotos.length >= MAX_FOTOS_PRODUCTO;

  async function quitar(archivoId: string) {
    setError(null);
    try {
      await pedir(api.DELETE("/catalogo-estudio/productos/{id}/fotos/{archivoId}", { params: { path: { id: producto.id, archivoId } } }));
      await alCambiar();
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-4">
      <h3 className="etiqueta text-tinta/60">
        Fotos ({producto.fotos.length} de {MAX_FOTOS_PRODUCTO})
      </h3>
      {producto.fotos.length ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {producto.fotos.map((foto, i) => (
            <li key={foto.archivoId} className="flex flex-col gap-1">
              <FotoApi
                clave={foto.archivoId}
                miniatura={foto.miniatura}
                alt={`Foto ${i + 1} de ${producto.nombre}`}
                className="aspect-square w-full"
                pedido={(miniatura) =>
                  api.GET("/catalogo-estudio/productos/{id}/fotos/{archivoId}", {
                    params: { path: { id: producto.id, archivoId: foto.archivoId }, query: miniatura ? { miniatura: "true" } : {} },
                    parseAs: "blob",
                  })
                }
              />
              <Boton variante="texto" className="self-start text-xs" onClick={() => void quitar(foto.archivoId)}>
                Quitar foto {i + 1}
              </Boton>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-tinta/60">Todavía no tiene fotos. El cliente ve las fotos en las opciones que le ofrezcas.</p>
      )}
      {!lleno ? (
        <SubirArchivo
          etiqueta="Subir foto del producto"
          destino={{ entidad: "catalogo-producto-foto", entidadId: producto.id }}
          alSubir={() => void alCambiar()}
        />
      ) : null}
      {error ? <Aviso>{error}</Aviso> : null}
    </div>
  );
}
