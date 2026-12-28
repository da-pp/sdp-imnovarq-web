"use client";

// Spec 013 (CA-2.1, MVP §21.2): la ficha de una opción, como en un muestrario.
// Foto, título, medidas, notas y precio según lo que mande la API para el rol:
// la libre con su precio de referencia (orientativo, regla 3), la del catálogo
// con precio de venta, cantidad y total. El Diseñador no recibe precios ni link
// (CA-2.5) y la Arquitecta además ve costo y margen del producto.
import { FotoApi } from "@/components/catalogo-estudio/foto";
import type { OpcionSeleccion } from "@/lib/api/tipos";
import { margenParaMostrar, NOMBRE_ESTADO_PRODUCTO } from "@/lib/catalogo-estudio";
import { cantidadParaMostrar, montoParaMostrar } from "@/lib/presupuestos";
import { useSesion } from "@/lib/sesion/sesion";

export function FotoOpcion({ opcionId, foto, alt, className }: { opcionId: string; foto: { archivoId: string; miniatura: boolean }; alt: string; className?: string }) {
  const { api } = useSesion();
  return (
    <FotoApi
      clave={foto.archivoId}
      miniatura={foto.miniatura}
      alt={alt}
      className={className}
      pedido={(miniatura) =>
        api.GET("/opciones-seleccion/{id}/fotos/{archivoId}", {
          params: { path: { id: opcionId, archivoId: foto.archivoId }, query: miniatura ? { miniatura: "true" } : {} },
          parseAs: "blob",
        })
      }
    />
  );
}

export function FichaOpcion({ opcion: o, elegida, children }: { opcion: OpcionSeleccion; elegida: boolean; children?: React.ReactNode }) {
  return (
    <article
      aria-label={o.titulo}
      data-elegida={elegida || undefined}
      className={`flex flex-col gap-2 border p-3 ${elegida ? "border-tinta border-2" : o.recomendada ? "border-salvia" : ""}`}
    >
      {o.fotos.length ? (
        <FotoOpcion opcionId={o.id} foto={o.fotos[0]} alt={`Foto de ${o.titulo}`} className="aspect-[4/3] w-full" />
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center bg-tinta/5 text-xs text-tinta/50">Sin foto</div>
      )}
      <div className="flex flex-wrap gap-2">
        {elegida ? <span className="etiqueta bg-tinta px-2 py-0.5 text-marfil">Elegida</span> : null}
        {o.recomendada ? <span className="etiqueta bg-salvia/20 px-2 py-0.5">Recomendada</span> : null}
        {o.delCatalogo ? <span className="etiqueta border px-2 py-0.5 text-tinta/70">Del estudio</span> : null}
      </div>
      <h4 className="text-lg">{o.titulo}</h4>
      {o.medidas ? <p className="text-sm text-tinta/70">Medidas: {o.medidas}</p> : null}
      {o.notas ? <p className="text-sm text-tinta/70">{o.notas}</p> : null}
      {o.delCatalogo && o.precioVenta && o.cantidad ? (
        <p className="text-sm">
          {cantidadParaMostrar(o.cantidad)} × {montoParaMostrar(o.precioVenta)}
          {o.total ? (
            <>
              {" "}
              = <strong className="tabular-nums">{montoParaMostrar(o.total)}</strong>
            </>
          ) : null}
        </p>
      ) : o.delCatalogo && o.cantidad ? (
        <p className="text-sm">Cantidad: {cantidadParaMostrar(o.cantidad)}</p>
      ) : null}
      {o.precioOrientativo ? <p className="text-sm">Precio de referencia: {montoParaMostrar(o.precioOrientativo)}</p> : null}
      {o.link ? (
        <a href={o.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">
          Ver el producto en la tienda
        </a>
      ) : null}
      {o.producto ? (
        <p className="text-xs text-tinta/60">
          Costo {montoParaMostrar(o.producto.costo)} · Margen {margenParaMostrar(o.producto.margen)}
          {o.producto.estado === "INACTIVO" ? ` · ${NOMBRE_ESTADO_PRODUCTO.INACTIVO}` : ""}
        </p>
      ) : null}
      {children}
    </article>
  );
}
