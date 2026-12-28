import { Suspense } from "react";
import { VerificarCredencial } from "./vista";

export default function PaginaCredencialPublica() {
  return (
    <Suspense>
      <VerificarCredencial />
    </Suspense>
  );
}
