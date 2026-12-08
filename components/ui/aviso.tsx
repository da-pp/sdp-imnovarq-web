import type { ReactNode } from "react";

/** Mensaje de error (role=alert) o de confirmación (role=status). */
export function Aviso({ tipo = "error", children }: { tipo?: "error" | "exito"; children: ReactNode }) {
  if (!children) return null;
  return (
    <div
      role={tipo === "error" ? "alert" : "status"}
      className={`border-l-2 px-4 py-3 text-sm ${tipo === "error" ? "border-tinta bg-tinta/5" : "border-salvia bg-salvia/10"}`}
    >
      {children}
    </div>
  );
}
