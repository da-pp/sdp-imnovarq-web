"use client";

// Spec 013 (RF-3, plan §6.10): el catálogo del estudio para la Arquitecta.
// Productos por categoría y estado, con buscador; precio de venta, costo y
// margen (el cliente nunca los ve: solo el precio de lo que se le ofrece);
// alta, edición con fotos por tus, y activar o inactivar.
import { useCallback, useMemo, useState } from "react";
import { FotoApi } from "@/components/catalogo-estudio/foto";
import { FormularioProducto } from "@/components/catalogo-estudio/formulario-producto";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { EstadoVacio } from "@/components/ui/estado-vacio";
import { mensajeDeError, pedir } from "@/lib/api/errores";
import type { CategoriaProducto, EstadoProducto, ProductoCatalogoEstudio } from "@/lib/api/tipos";
import { CATEGORIAS, cambioDeEstado, filtrarProductos, margenParaMostrar, NOMBRE_CATEGORIA, NOMBRE_ESTADO_PRODUCTO } from "@/lib/catalogo-estudio";
import { montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";

export function CatalogoEstudio() {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<ProductoCatalogoEstudio[]>(api.GET("/catalogo-estudio/productos", { params: { query: {} } })), [api]);
  const { datos, error, recargar } = useCarga(cargar);
  const [q, setQ] = useState("");
  const [categoria, setCategoria] = useState<CategoriaProducto | "">("");
  const [estado, setEstado] = useState<EstadoProducto | "">("ACTIVO");
  // null: nuevo; id: edición; undefined: cerrado.
  const [editando, setEditando] = useState<string | null | undefined>(undefined);
  const [aviso, setAviso] = useState<string | null>(null);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const visibles = useMemo(
    () => filtrarProductos(datos ?? [], q).filter((p) => (!categoria || p.categoria === categoria) && (!estado || p.estado === estado)),
    [datos, q, categoria, estado],
  );
  const enEdicion = editando ? (datos?.find((p) => p.id === editando) ?? null) : null;

  async function cambiarEstado(p: ProductoCatalogoEstudio) {
    setErrorAccion(null);
    try {
      await pedir(api.PATCH("/catalogo-estudio/productos/{id}", { params: { path: { id: p.id } }, body: cambioDeEstado(p) }));
      setAviso(p.estado === "ACTIVO" ? `${p.nombre} quedó inactivo: ya no se puede ofrecer.` : `${p.nombre} volvió a estar activo.`);
      await recargar();
    } catch (e) {
      setErrorAccion(mensajeDeError(e));
    }
  }

  if (error) return <Aviso>{error}</Aviso>;
  if (!datos) return <p role="status">Cargando…</p>;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etiqueta text-salvia">Estudio</p>
          <h1 className="font-serif text-4xl">Catálogo del estudio</h1>
          <p className="mt-1 max-w-prose text-sm text-tinta/60">
            Productos que el estudio revende. Se ofrecen como opciones en las selecciones de terminaciones: el cliente ve solo el precio de venta.
          </p>
        </div>
        {editando === undefined ? <Boton onClick={() => setEditando(null)}>Nuevo producto</Boton> : null}
      </header>

      {aviso ? <Aviso tipo="exito">{aviso}</Aviso> : null}
      {errorAccion ? <Aviso>{errorAccion}</Aviso> : null}

      {editando !== undefined && (editando === null || enEdicion) ? (
        <FormularioProducto
          key={editando ?? "nuevo"}
          producto={enEdicion}
          alGuardar={async (p, texto) => {
            setAviso(texto);
            await recargar();
            setEditando(p.id);
          }}
          alCambiarFotos={recargar}
          alCancelar={() => setEditando(undefined)}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Campo etiqueta="Buscar" type="search" placeholder="Nombre o proveedor" value={q} onChange={(e) => setQ(e.target.value)} />
        <Selector
          etiqueta="Categoría"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as CategoriaProducto | "")}
          opciones={[{ valor: "", texto: "Todas" }, ...CATEGORIAS.map((c) => ({ valor: c, texto: NOMBRE_CATEGORIA[c] }))]}
        />
        <Selector
          etiqueta="Estado"
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoProducto | "")}
          opciones={[
            { valor: "ACTIVO", texto: "Activos" },
            { valor: "INACTIVO", texto: "Inactivos" },
            { valor: "", texto: "Todos" },
          ]}
        />
      </div>

      {!datos.length ? (
        <EstadoVacio titulo="Todavía no hay productos" pista="Cargá los productos que revende el estudio para ofrecerlos en las selecciones de terminaciones." />
      ) : !visibles.length ? (
        <EstadoVacio compacto titulo="No hay productos con ese filtro" pista="Probá con otra categoría, otro estado u otra búsqueda." />
      ) : (
        <ul aria-label="Productos" className="grid gap-4 sm:grid-cols-2">
          {visibles.map((p) => (
            <li key={p.id} aria-label={p.nombre} className="flex gap-4 border p-4">
              {p.fotos[0] ? (
                <FotoApi
                  clave={p.fotos[0].archivoId}
                  miniatura={p.fotos[0].miniatura}
                  alt={`Foto de ${p.nombre}`}
                  className="h-24 w-24 shrink-0"
                  pedido={(miniatura) =>
                    api.GET("/catalogo-estudio/productos/{id}/fotos/{archivoId}", {
                      params: { path: { id: p.id, archivoId: p.fotos[0].archivoId }, query: miniatura ? { miniatura: "true" } : {} },
                      parseAs: "blob",
                    })
                  }
                />
              ) : (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center bg-tinta/5 text-xs text-tinta/50">Sin foto</div>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2 className="text-lg">{p.nombre}</h2>
                <p className="etiqueta text-tinta/60">
                  {NOMBRE_CATEGORIA[p.categoria]} · {NOMBRE_ESTADO_PRODUCTO[p.estado]}
                </p>
                {p.medidas ? <p className="text-sm text-tinta/70">{p.medidas}</p> : null}
                <dl className="grid grid-cols-2 gap-x-3 text-sm">
                  <dt className="text-tinta/60">Precio de venta</dt>
                  <dd className="text-right tabular-nums">{montoParaMostrar(p.precioVenta)}</dd>
                  <dt className="text-tinta/60">Costo</dt>
                  <dd className="text-right tabular-nums">{montoParaMostrar(p.costo)}</dd>
                  <dt className="text-tinta/60">Margen</dt>
                  <dd className="text-right tabular-nums" data-testid="margen">
                    {margenParaMostrar(p.margen)}
                  </dd>
                </dl>
                <p className="text-xs text-tinta/55">Proveedor: {p.proveedor}</p>
                <div className="flex flex-wrap gap-x-4">
                  <Boton variante="texto" onClick={() => setEditando(p.id)}>
                    Editar
                  </Boton>
                  <Boton variante="texto" onClick={() => void cambiarEstado(p)}>
                    {p.estado === "ACTIVO" ? "Inactivar" : "Activar"}
                  </Boton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
