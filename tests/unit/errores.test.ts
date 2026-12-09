import { describe, expect, it } from "vitest";
import { ErrorApi, erroresPorCampo, esCuentaExistente, mensajeDeError, pedir } from "@/lib/api/errores";

const respuesta = (status: number) => new Response(null, { status });

describe("pedir", () => {
  it("devuelve el cuerpo si la respuesta es exitosa", async () => {
    await expect(pedir(Promise.resolve({ data: { id: "u1" }, response: respuesta(200) }))).resolves.toEqual({ id: "u1" });
  });

  it("lanza ErrorApi con el problema y el status", async () => {
    const llamada = Promise.resolve({ error: { codigo: "CUENTA_BLOQUEADA", bloqueadaHasta: "x" }, response: respuesta(423) });
    const error = await pedir(llamada).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).status).toBe(423);
    expect((error as ErrorApi).problema.bloqueadaHasta).toBe("x");
  });
});

describe("mensajeDeError", () => {
  it("traduce los códigos conocidos", () => {
    expect(mensajeDeError(new ErrorApi({ status: 403, codigo: "CUENTA_INHABILITADA" }))).toMatch(/estudio/);
  });

  it("usa el detail para códigos desconocidos", () => {
    expect(mensajeDeError(new ErrorApi({ status: 409, codigo: "OTRO", detail: "Detalle" }))).toBe("Detalle");
  });

  it("explica los errores de red", () => {
    expect(mensajeDeError(new TypeError("Failed to fetch"))).toMatch(/conexión/);
  });
});

describe("erroresPorCampo", () => {
  it("indexa los errores de validación por campo", () => {
    const e = new ErrorApi({ status: 400, codigo: "VALIDACION", errores: [{ campo: "password", mensaje: "corta" }] });
    expect(erroresPorCampo(e)).toEqual({ password: "corta" });
  });
});

// T058: el registro (con contraseña o con Google) ofrece "Iniciar sesión" ante una cuenta existente.
describe("esCuentaExistente", () => {
  it("reconoce CUENTA_EXISTENTE y nada más", () => {
    expect(esCuentaExistente(new ErrorApi({ status: 409, codigo: "CUENTA_EXISTENTE" }))).toBe(true);
    expect(esCuentaExistente(new ErrorApi({ status: 401, codigo: "CREDENCIALES_INVALIDAS" }))).toBe(false);
    expect(esCuentaExistente(new Error("red"))).toBe(false);
  });
});

// T045 (H23): en el ingreso del cliente, CLIENTE_DUPLICADO significa que la cuenta quedó creada sin ficha.
describe("mensajeDeIngreso", () => {
  it("CLIENTE_DUPLICADO: la cuenta quedó creada y el estudio lo revisa", async () => {
    const { mensajeDeIngreso } = await import("@/lib/api/errores");
    const e = new ErrorApi({ status: 409, codigo: "CLIENTE_DUPLICADO" });
    expect(mensajeDeIngreso(e)).toMatch(/cuenta quedó creada/);
    expect(mensajeDeIngreso(e)).toMatch(/iniciar sesión/);
  });

  it("los demás errores usan el mensaje de siempre", async () => {
    const { mensajeDeIngreso } = await import("@/lib/api/errores");
    const e = new ErrorApi({ status: 409, codigo: "CUENTA_EXISTENTE" });
    expect(mensajeDeIngreso(e)).toBe(mensajeDeError(e));
    expect(mensajeDeIngreso(new Error("red"))).toBe(mensajeDeError(new Error("red")));
  });
});
