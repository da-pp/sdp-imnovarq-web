import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

/**
 * Crea una cuenta de Sis nueva en cada corrida con la semilla del backend
 * (`prisma/seed.ts`): la semilla nunca reusa ni cambia una cuenta existente,
 * así el primer ingreso siempre pide configurar el 2FA.
 */
export default function preparar() {
  const backend = resolve(process.env.BACKEND_DIR ?? "../sdp-imnovarq-backend");
  const email = `sis-e2e-${randomUUID().slice(0, 8)}@pruebas.innovarq`;
  const password = `clave-e2e-${randomUUID()}`;
  execFileSync(process.execPath, [resolve(backend, "node_modules/tsx/dist/cli.mjs"), "prisma/seed.ts"], {
    cwd: backend,
    env: {
      ...process.env,
      SEED_SIS_EMAIL: email,
      SEED_SIS_PASSWORD: password,
      SEED_SIS_NOMBRE: "Sis",
      SEED_SIS_APELLIDO: "E2E",
    },
    stdio: "inherit",
  });
  process.env.E2E_SIS_EMAIL = email;
  process.env.E2E_SIS_PASSWORD = password;

  // T045: cliente sin teléfono, como queda tras el alta con Google (CA-3.5).
  const emailCliente = `cliente-e2e-${randomUUID().slice(0, 8)}@pruebas.innovarq`;
  const passwordCliente = `clave-e2e-${randomUUID()}`;
  execFileSync(
    process.execPath,
    [
      resolve(backend, "node_modules/tsx/dist/cli.mjs"),
      resolve("tests/e2e/crear-cliente.mts"),
      backend,
      emailCliente,
      passwordCliente,
    ],
    { cwd: backend, stdio: "inherit" },
  );
  process.env.E2E_CLIENTE_EMAIL = emailCliente;
  process.env.E2E_CLIENTE_PASSWORD = passwordCliente;

  // Spec 002: Arquitecta y Administración con 2FA por app ya configurado.
  const salida = execFileSync(
    process.execPath,
    [resolve(backend, "node_modules/tsx/dist/cli.mjs"), resolve("tests/e2e/crear-personal.mts"), backend],
    { cwd: backend, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  process.env.E2E_PERSONAL = salida.trim().split(/\r?\n/).at(-1);
}
