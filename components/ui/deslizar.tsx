"use client";

import { useState } from "react";

/**
 * CA-15.1: "deslizar para confirmar". Es un range nativo: se arrastra con el
 * dedo y con el teclado (flechas, Fin). Confirma al llegar al final; si se
 * suelta antes, vuelve al principio.
 */
export function Deslizar({
  etiqueta,
  disabled,
  cargando,
  alConfirmar,
}: {
  etiqueta: string;
  disabled?: boolean;
  cargando?: boolean;
  alConfirmar: () => void;
}) {
  const [valor, setValor] = useState(0);
  const inactivo = disabled || cargando;

  function cambiar(v: number) {
    if (v >= 100) {
      setValor(0);
      alConfirmar();
    } else setValor(v);
  }

  return (
    <label className={`relative block select-none ${inactivo ? "opacity-40" : ""}`}>
      <span className="etiqueta pointer-events-none absolute inset-0 flex items-center justify-center text-marfil">
        {cargando ? "Enviando…" : etiqueta}
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={valor}
        disabled={inactivo}
        aria-label={etiqueta}
        onChange={(e) => cambiar(Number(e.target.value))}
        onPointerUp={() => valor < 100 && setValor(0)}
        className="deslizar h-14 w-full cursor-pointer appearance-none bg-tinta disabled:cursor-not-allowed"
      />
    </label>
  );
}
