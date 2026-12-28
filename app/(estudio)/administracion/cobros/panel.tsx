"use client";

import { useState } from "react";
import { gestionaCobros } from "@/lib/perfiles";
import { useSesion } from "@/lib/sesion/sesion";
import { CuentaDeCliente } from "./cuenta-cliente";
import { GastosDelCliente } from "./gastos-cliente";
import { Morosos } from "./morosos";
import { PorValidar } from "./por-validar";
import { VentasDelCatalogo } from "./ventas-catalogo";

const VISTAS = [
  { id: "validar", texto: "Por validar" },
  { id: "morosos", texto: "Morosos" },
  { id: "cuentas", texto: "Cuentas de clientes" },
  // Spec 012: cobro propio de la cuenta del cliente (regla 5).
  { id: "gastos", texto: "Gastos del cliente" },
  // Spec 013: las ventas del catálogo del estudio se cobran aparte (regla 4).
  { id: "ventas", texto: "Ventas del catálogo" },
] as const;

/**
 * Spec 004: el panel de cobros de Administración (RF-2, RF-4, RF-5, RF-6, RF-8).
 * La Arquitecta lo ve en lectura: morosos y cuentas de clientes, sin acciones.
 */
export function PanelCobros() {
  const { usuario } = useSesion();
  const gestiona = usuario ? gestionaCobros(usuario.perfil) : false;
  const vistas = VISTAS.filter((v) => gestiona || v.id !== "validar");
  const [vista, setVista] = useState<(typeof VISTAS)[number]["id"]>(gestiona ? "validar" : "morosos");
  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">{gestiona ? "Administración" : "Estudio"}</p>
        <h1 className="font-serif text-4xl">Cobros</h1>
      </header>
      <div role="tablist" aria-label="Vistas de cobros" className="flex flex-wrap gap-x-6 border-b">
        {vistas.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={vista === v.id}
            onClick={() => setVista(v.id)}
            className="etiqueta min-h-11 border-b-2 border-transparent text-tinta/60 aria-selected:border-salvia aria-selected:text-tinta"
          >
            {v.texto}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {vista === "validar" ? (
          <PorValidar />
        ) : vista === "morosos" ? (
          <Morosos gestiona={gestiona} />
        ) : vista === "gastos" ? (
          <GastosDelCliente gestiona={gestiona} />
        ) : vista === "ventas" ? (
          <VentasDelCatalogo gestiona={gestiona} />
        ) : (
          <CuentaDeCliente gestiona={gestiona} />
        )}
      </div>
    </div>
  );
}
