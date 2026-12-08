import type { Metadata } from "next";
import { Clausulas } from "./clausulas";

export const metadata: Metadata = { title: "Cláusulas" };

export default function PaginaClausulas() {
  return <Clausulas />;
}
