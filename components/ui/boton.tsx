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

export function Boton({ variante = "principal", cargando, disabled, className, children, ...resto }: Props) {
  const relleno = variante === "texto" ? "py-1" : "px-6 py-3";
  return (
    <button
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={`etiqueta ${relleno} transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${ESTILOS[variante]} ${className ?? ""}`}
      {...resto}
    >
      {cargando ? "Un momento…" : children}
    </button>
  );
}
