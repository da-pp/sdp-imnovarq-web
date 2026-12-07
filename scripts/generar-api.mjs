// Genera lib/api/schema.d.ts desde el contrato OpenAPI del backend.
// Origen: OPENAPI_URL (archivo o URL) o, por defecto, el openapi.json del repo hermano.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const origen = process.env.OPENAPI_URL ?? "../sdp-imnovarq-backend/openapi.json";

if (!/^https?:\/\//.test(origen) && !existsSync(origen)) {
  console.error(
    `No se encontró el contrato OpenAPI en "${origen}".\n` +
      "Generalo en el backend o indicá OPENAPI_URL (por ejemplo http://localhost:3001/api/openapi.json).",
  );
  process.exit(1);
}

// Se invoca el CLI con node, sin shell: los argumentos no se interpretan.
execFileSync(
  process.execPath,
  ["node_modules/openapi-typescript/bin/cli.js", origen, "-o", "lib/api/schema.d.ts"],
  { stdio: "inherit" },
);
