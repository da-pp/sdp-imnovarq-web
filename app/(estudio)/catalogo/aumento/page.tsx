import type { Metadata } from "next";
import { Aumento } from "./aumento";

export const metadata: Metadata = { title: "Aumento masivo" };

export default function PaginaAumento() {
  return <Aumento />;
}
