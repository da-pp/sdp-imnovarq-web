import { describe, expect, it, vi } from "vitest";
import { crearClienteApi } from "@/lib/api/cliente";

// Contrato mínimo de prueba: el real se genera desde openapi.json del backend.
type PathsDePrueba = {
  "/yo": {
    get: {
      parameters: { query?: never; header?: never; path?: never; cookie?: never };
      requestBody?: never;
      responses: { 200: { headers: Record<string, unknown>; content: { "application/json": { id: string } } } };
    };
  };
};

function fetchFalso() {
  return vi.fn<(req: Request) => Promise<Response>>(async () =>
    new Response(JSON.stringify({ id: "u1" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("crearClienteApi", () => {
  it("usa la base /api/v1 indicada y envía la cookie de refresh", async () => {
    const fetch = fetchFalso();
    const api = crearClienteApi<PathsDePrueba>({ baseUrl: "https://api.test/api/v1", fetch });

    const { data } = await api.GET("/yo");

    const req = fetch.mock.calls[0][0];
    expect(req.url).toBe("https://api.test/api/v1/yo");
    expect(req.credentials).toBe("include");
    expect(data).toEqual({ id: "u1" });
  });

  it("agrega el access token como Bearer cuando hay sesión", async () => {
    const fetch = fetchFalso();
    const api = crearClienteApi<PathsDePrueba>({
      baseUrl: "https://api.test/api/v1",
      fetch,
      obtenerToken: () => "tok-123",
    });

    await api.GET("/yo");

    expect(fetch.mock.calls[0][0].headers.get("Authorization")).toBe("Bearer tok-123");
  });

  it("no envía Authorization sin sesión", async () => {
    const fetch = fetchFalso();
    const api = crearClienteApi<PathsDePrueba>({
      baseUrl: "https://api.test/api/v1",
      fetch,
      obtenerToken: () => null,
    });

    await api.GET("/yo");

    expect(fetch.mock.calls[0][0].headers.has("Authorization")).toBe(false);
  });
});
