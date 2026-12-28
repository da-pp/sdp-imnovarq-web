// Genera lib/api/schema.d.ts desde el contrato OpenAPI del backend.
// Origen: OPENAPI_URL (archivo o URL) o, por defecto, el openapi.json del repo hermano.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const origen = process.env.OPENAPI_URL ?? "../sdp-imnovarq-backend/openapi.json";

if (!/^https?:\/\//.test(origen) && !existsSync(origen)) {
  console.error(
    `No se encontró el contrato OpenAPI en "${origen}".\n` +
      "Generalo en el backend o indicá OPENAPI_URL (por ejemplo http://localhost:3001/api/openapi.json).",
  );
  process.exit(1);
}

const contrato = /^https?:\/\//.test(origen)
  ? await (await fetch(origen)).json()
  : JSON.parse(readFileSync(origen, "utf8"));

// Dos controladores con el mismo nombre (GastosController de la 011 y la 012)
// repiten el operationId; openapi-typescript los fusionaría y el segundo path
// quedaría con el tipo del primero. Se desambiguan agregando el path.
const vistos = new Set();
for (const [ruta, metodos] of Object.entries(contrato.paths ?? {})) {
  for (const op of Object.values(metodos)) {
    if (!op || typeof op !== "object" || !op.operationId) continue;
    if (vistos.has(op.operationId)) op.operationId += `_${ruta.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
    vistos.add(op.operationId);
  }
}

const carpeta = mkdtempSync(join(tmpdir(), "innovarq-openapi-"));
const archivo = join(carpeta, "openapi.json");
writeFileSync(archivo, JSON.stringify(contrato));
try {
  // Se invoca el CLI con node, sin shell: los argumentos no se interpretan.
  execFileSync(
    process.execPath,
    ["node_modules/openapi-typescript/bin/cli.js", archivo, "-o", "lib/api/schema.d.ts"],
    { stdio: "inherit" },
  );
} finally {
  rmSync(carpeta, { recursive: true, force: true });
}
