import createClient, { type Client, type Middleware } from "openapi-fetch";
import type { paths } from "./schema";

export type OpcionesClienteApi = {
  /** Base de la API, incluido `/api/v1`. */
  baseUrl?: string;
  /** Devuelve el access token vigente, o null sin sesión. */
  obtenerToken?: () => string | null | undefined;
  fetch?: (req: Request) => Promise<Response>;
};

export const BASE_URL_POR_DEFECTO =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

/**
 * Cliente tipado de la API, generado desde el openapi.json del backend
 * (`npm run api:generar`). El refresh token viaja en una cookie httpOnly,
 * por eso todas las llamadas van con `credentials: "include"`; el access token
 * corto se envía como Bearer.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export function crearClienteApi<P extends {} = paths>(
  opciones: OpcionesClienteApi = {},
): Client<P> {
  const cliente = createClient<P>({
    baseUrl: opciones.baseUrl ?? BASE_URL_POR_DEFECTO,
    credentials: "include",
    fetch: opciones.fetch,
  });

  const { obtenerToken } = opciones;
  if (obtenerToken) {
    const auth: Middleware = {
      onRequest({ request }) {
        const token = obtenerToken();
        if (token) request.headers.set("Authorization", `Bearer ${token}`);
        return request;
      },
    };
    cliente.use(auth);
  }

  return cliente;
}
