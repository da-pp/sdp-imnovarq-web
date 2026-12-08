import type { Metadata } from "next";
import { Plantillas } from "./plantillas";

export const metadata: Metadata = { title: "Plantillas" };

export default function PaginaPlantillas() {
  return <Plantillas />;
}
