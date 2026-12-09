import type { Metadata } from "next";
import { Suspense } from "react";
import { RequiereSesion } from "@/lib/sesion/requiere-sesion";
import { PaginaCronograma } from "./cronograma";

export const metadata: Metadata = { title: "Cronograma" };

export default function Pagina() {
  return (
    <RequiereSesion perfiles={["ARQUITECTA"]}>
      <Suspense>
        <PaginaCronograma />
      </Suspense>
    </RequiereSesion>
  );
}
