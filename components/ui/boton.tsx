import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: "principal" | "secundario" | "texto";
  cargando?: boolean;
};

const ESTILOS = {
  principal: "bg-tinta text-marfil hover:bg-salvia",
  secundario: "border border-tinta text-tinta hover:border-salvia hover:text-salvia",
  texto: "text-tinta/70 underline underline-offset-4 hover:text-salvia",
};

/** Constitución X: toda variante ocupa al menos 44 × 44 px para el dedo. */
export function Boton({ variante = "principal", cargando, disabled, className, children, ...resto }: Props) {
  const relleno = variante === "texto" ? "py-1" : "px-6 py-3";
  return (
    <button
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={`etiqueta min-h-11 min-w-11 ${relleno} transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${ESTILOS[variante]} ${className ?? ""}`}
      {...resto}
    >
      {cargando ? "Un momento…" : children}
    </button>
  );
}
