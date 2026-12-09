// Desarrollo: la web abierta por 127.0.0.1 o por la IP de la red local llama a la API en el mismo host.
import { describe, expect, it } from "vitest";
import { baseApiPara } from "@/lib/api/cliente";

const LOCAL = "http://localhost:3001/api/v1";

describe("baseApiPara", () => {
  it("sin página (servidor) o en el mismo host, deja la base configurada", () => {
    expect(baseApiPara(LOCAL, undefined)).toBe(LOCAL);
    expect(baseApiPara(LOCAL, "localhost")).toBe(LOCAL);
  });

  it("base local y página por otra dirección: usa el host de la página", () => {
    expect(baseApiPara(LOCAL, "192.168.1.76")).toBe("http://192.168.1.76:3001/api/v1");
    expect(baseApiPara(LOCAL, "127.0.0.1")).toBe("http://127.0.0.1:3001/api/v1");
    expect(baseApiPara("http://127.0.0.1:3001/api/v1", "localhost")).toBe(LOCAL);
  });

  it("una base que no es local (producción) nunca cambia", () => {
    const prod = "https://api.studioinnovarq.com/api/v1";
    expect(baseApiPara(prod, "app.studioinnovarq.com")).toBe(prod);
    expect(baseApiPara(prod, "192.168.1.76")).toBe(prod);
  });
});
