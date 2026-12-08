import { afterEach, describe, expect, it, vi } from "vitest";
import { GestorSesion } from "@/lib/sesion/gestor";

const SESION = {
  accessToken: "token-1",
  expiraEn: 900,
  usuario: { id: "u1", nombre: "Ana", apellido: "Paz", perfil: "DISENADOR", dosfaConfigurado: false },
};

const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

describe("GestorSesion", () => {
  let gestor: GestorSesion | undefined;
  afterEach(() => gestor?.detener());

  it("recupera la sesión con la cookie de refresh", async () => {
    const fetch = vi.fn(async (req: Request) => json(req.method === "POST" ? 200 : 500, SESION));
    gestor = new GestorSesion({ baseUrl: "https://api.test/api/v1", fetch });

    await expect(gestor.refrescar()).resolves.toBe(true);
    expect(gestor.obtener()).toEqual({ estado: "autenticado", usuario: SESION.usuario });
    expect(fetch.mock.calls[0][0].url).toBe("https://api.test/api/v1/auth/refresh");
  });

  it("sin cookie queda anónimo", async () => {
    gestor = new GestorSesion({ fetch: async () => json(401, { codigo: "NO_AUTENTICADO" }) });
    await expect(gestor.refrescar()).resolves.toBe(false);
    expect(gestor.obtener().estado).toBe("anonimo");
  });

  it("no hace dos renovaciones a la vez (el refresh rota)", async () => {
    const fetch = vi.fn(async () => json(200, SESION));
    gestor = new GestorSesion({ fetch });
    await Promise.all([gestor.refrescar(), gestor.refrescar(), gestor.refrescar()]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("envía el access token como Bearer y lo descarta al cerrar sesión", async () => {
    const fetch = vi.fn<(req: Request) => Promise<Response>>(async () => json(200, {}));
    gestor = new GestorSesion({ fetch });
    gestor.iniciar(SESION as never);

    await gestor.api.GET("/yo");
    expect(fetch.mock.calls[0][0].headers.get("Authorization")).toBe("Bearer token-1");

    await gestor.cerrar();
    await gestor.api.GET("/yo");
    expect(fetch.mock.calls.at(-1)![0].headers.get("Authorization")).toBeNull();
    expect(gestor.obtener().estado).toBe("anonimo");
  });

  it("avisa a los suscriptores", () => {
    gestor = new GestorSesion({ fetch: async () => json(200, {}) });
    const oyente = vi.fn();
    gestor.suscribir(oyente);
    gestor.iniciar(SESION as never);
    expect(oyente).toHaveBeenCalledOnce();
  });
});
