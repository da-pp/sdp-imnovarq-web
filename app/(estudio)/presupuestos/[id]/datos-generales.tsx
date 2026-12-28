"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useState } from "react";
import { Aviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Campo, Selector } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/seccion";
import { pedir } from "@/lib/api/errores";
import type { CambiosPresupuesto, ProveedorEstudio } from "@/lib/api/tipos";
import { hoyIso } from "@/lib/cobros";
import { armarPlazo, type FormularioPlazo, plazoDeVariables, type TipoPlazo } from "@/lib/encargos";
import { proveedoresElegibles } from "@/lib/proveedores";
import { useSesion } from "@/lib/sesion/sesion";
import { useCarga } from "@/lib/use-carga";
import { useEditor } from "./contexto";

const entero = (t: string) => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : undefined);

/** CA-5.1, CA-8.2, CA-8.3 y las variables de las cláusulas (plan §6.1); en encargos, proveedor y plazo (014 CA-1.1, H2, H3). */
export function DatosGenerales() {
  const { api } = useSesion();
  const { p, editable, ejecutar } = useEditor();
  const encargo = p.tipo === "ENCARGO";
  const variables = (p.variables ?? {}) as { dias_entrega?: number; meses_garantia?: number };
  const [d, setD] = useState({
    objeto: p.objeto,
    direccion: p.direccion,
    vigenciaDias: String(p.vigenciaDias),
    pctImprevistos: p.pctImprevistos.replace(".", ","),
    discriminaIva: p.discriminaIva,
    diasEntrega: variables.dias_entrega != null ? String(variables.dias_entrega) : "",
    mesesGarantia: variables.meses_garantia != null ? String(variables.meses_garantia) : "",
  });
  const [plazo, setPlazo] = useState<FormularioPlazo>(() => plazoDeVariables(p.variables ?? {}));
  const [proveedorId, setProveedorId] = useState(p.proveedor?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const pct = d.pctImprevistos.trim().replace(",", ".");
    const vigencia = entero(d.vigenciaDias);
    if (!/^\d{1,3}(\.\d{1,4})?$/.test(pct)) return setError("Revisá el porcentaje de imprevistos.");
    if (!vigencia) return setError("La vigencia es una cantidad de días.");
    const plazoArmado = encargo ? armarPlazo(plazo, hoyIso()) : null;
    if (plazoArmado && "error" in plazoArmado) return setError(plazoArmado.error);
    const cambios: CambiosPresupuesto = {
      objeto: d.objeto.trim(),
      direccion: d.direccion.trim(),
      vigenciaDias: vigencia,
      pctImprevistos: pct,
      discriminaIva: d.discriminaIva,
      variables: {
        ...(plazoArmado ? plazoArmado.variables : d.diasEntrega.trim() ? { dias_entrega: entero(d.diasEntrega) } : {}),
        ...(d.mesesGarantia.trim() ? { meses_garantia: entero(d.mesesGarantia) } : {}),
      },
      // Spec 014 (H2): solo si cambió, así un proveedor que quedó inactivo no traba el resto.
      ...(encargo && proveedorId !== (p.proveedor?.id ?? "") ? { proveedorId: proveedorId || null } : {}),
      actualizadoEn: p.actualizadoEn,
    };
    setGuardando(true);
    setOk(false);
    const r = await ejecutar(() => pedir(api.PATCH("/presupuestos/{id}", { params: { path: { id: p.id } }, body: cambios })));
    setGuardando(false);
    setError(r);
    setOk(!r);
  }

  return (
    <Seccion titulo="Datos generales">
      <form onSubmit={enviar} className="flex flex-col gap-4" aria-label="Datos generales">
        <fieldset disabled={!editable} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Objeto" value={d.objeto} maxLength={300} required onChange={(e) => setD({ ...d, objeto: e.target.value })} />
          <Campo etiqueta="Dirección" value={d.direccion} maxLength={300} required onChange={(e) => setD({ ...d, direccion: e.target.value })} />
          <Campo
            etiqueta="Vigencia (días)"
            inputMode="numeric"
            value={d.vigenciaDias}
            onChange={(e) => setD({ ...d, vigenciaDias: e.target.value })}
          />
          <Campo
            etiqueta="Imprevistos (%)"
            inputMode="decimal"
            value={d.pctImprevistos}
            ayuda={encargo ? "Opcional en encargos" : undefined}
            onChange={(e) => setD({ ...d, pctImprevistos: e.target.value })}
          />
          {encargo ? (
            <>
              <ProveedorDelEncargo valor={proveedorId} actual={p.proveedor} alCambiar={setProveedorId} />
              <PlazoDelEncargo plazo={plazo} alCambiar={setPlazo} />
            </>
          ) : (
            <Campo
              etiqueta="Días de entrega {dias_entrega}"
              inputMode="numeric"
              value={d.diasEntrega}
              onChange={(e) => setD({ ...d, diasEntrega: e.target.value })}
            />
          )}
          <Campo
            etiqueta="Meses de garantía {meses_garantia}"
            inputMode="numeric"
            value={d.mesesGarantia}
            onChange={(e) => setD({ ...d, mesesGarantia: e.target.value })}
          />
          <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
            <input
              type="checkbox"
              className="size-5"
              checked={d.discriminaIva}
              onChange={(e) => setD({ ...d, discriminaIva: e.target.checked })}
            />
            Discriminar IVA (21 %)
          </label>
        </fieldset>
        <Aviso>{error}</Aviso>
        {ok ? <Aviso tipo="exito">Guardado.</Aviso> : null}
        {editable ? (
          <Boton type="submit" variante="secundario" className="self-start" cargando={guardando}>
            Guardar datos
          </Boton>
        ) : null}
      </form>
    </Seccion>
  );
}

/** 014 H2, H14: el proveedor del encargo, solo entre los activos; el cliente no lo ve. */
function ProveedorDelEncargo({
  valor,
  actual,
  alCambiar,
}: {
  valor: string;
  actual: { id: string; nombre: string } | null;
  alCambiar: (id: string) => void;
}) {
  const { api } = useSesion();
  const cargar = useCallback(() => pedir<ProveedorEstudio[]>(api.GET("/proveedores", { params: { query: { estado: "ACTIVO" } } })), [api]);
  const { datos, error } = useCarga(cargar);
  const activos = proveedoresElegibles(datos ?? []);
  // El elegido puede haber quedado inactivo: se sigue mostrando, pero no se ofrece a otros.
  const opciones = [
    { valor: "", texto: datos ? "Sin proveedor" : "Cargando…" },
    ...(actual && !activos.some((x) => x.id === actual.id) ? [{ valor: actual.id, texto: `${actual.nombre} (inactivo)` }] : []),
    ...activos.map((x) => ({ valor: x.id, texto: x.nombre })),
  ];
  return (
    <div className="flex flex-col gap-1.5">
      <Selector etiqueta="Proveedor (no lo ve el cliente)" value={valor} onChange={(e) => alCambiar(e.target.value)} opciones={opciones} />
      {error ? <p className="text-xs">{error}</p> : null}
      <Link href="/proveedores" className="text-xs text-tinta/60 underline underline-offset-4 hover:text-salvia">
        {activos.length ? "Gestionar proveedores" : "Todavía no hay proveedores activos: cargá uno"}
      </Link>
    </div>
  );
}

/** 014 CA-1.1, regla 4, H3: plazo fijo o a N días corridos del anticipo, nunca los dos; opcional. */
function PlazoDelEncargo({ plazo, alCambiar }: { plazo: FormularioPlazo; alCambiar: (p: FormularioPlazo) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <Selector
        etiqueta="Plazo de entrega"
        value={plazo.tipo}
        onChange={(e) => alCambiar({ ...plazo, tipo: e.target.value as TipoPlazo })}
        opciones={[
          { valor: "NINGUNO", texto: "A confirmar" },
          { valor: "DIAS", texto: "A N días corridos del anticipo" },
          { valor: "FIJO", texto: "Fijo (fecha)" },
        ]}
      />
      {plazo.tipo === "DIAS" ? (
        <Campo
          etiqueta="Días corridos {dias_entrega}"
          inputMode="numeric"
          value={plazo.dias}
          ayuda="Se cuentan desde la acreditación del anticipo"
          onChange={(e) => alCambiar({ ...plazo, dias: e.target.value })}
        />
      ) : plazo.tipo === "FIJO" ? (
        <Campo etiqueta="Fecha de entrega" type="date" value={plazo.fecha} onChange={(e) => alCambiar({ ...plazo, fecha: e.target.value })} />
      ) : null}
    </div>
  );
}
