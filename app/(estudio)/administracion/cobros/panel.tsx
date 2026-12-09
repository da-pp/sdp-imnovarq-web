"use client";

import { useState } from "react";
import { CuentaDeCliente } from "./cuenta-cliente";
import { Morosos } from "./morosos";
import { PorValidar } from "./por-validar";

const VISTAS = [
  { id: "validar", texto: "Por validar" },
  { id: "morosos", texto: "Morosos" },
  { id: "cuentas", texto: "Cuentas de clientes" },
] as const;

/** Spec 004: el panel de cobros de Administración (RF-2, RF-4, RF-5, RF-6, RF-8). */
export function PanelCobros() {
  const [vista, setVista] = useState<(typeof VISTAS)[number]["id"]>("validar");
  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="etiqueta text-salvia">Administración</p>
        <h1 className="font-serif text-4xl">Cobros</h1>
      </header>
      <div role="tablist" aria-label="Vistas de cobros" className="flex flex-wrap gap-x-6 border-b">
        {VISTAS.map((v) => (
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
        {vista === "validar" ? <PorValidar /> : vista === "morosos" ? <Morosos /> : <CuentaDeCliente />}
      </div>
    </div>
  );
}
