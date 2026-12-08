import type { Metadata } from "next";
import { Catalogo } from "./catalogo";

export const metadata: Metadata = { title: "Catálogo" };

export default function PaginaCatalogo() {
  return <Catalogo />;
}
