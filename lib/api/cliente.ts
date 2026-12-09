import createClient, { type Client, type Middleware } from "openapi-fetch";
import type { paths } from "./schema";

export type OpcionesClienteApi = {
  /** Base de la API, incluido `/api/v1`. */
  baseUrl?: string;
  /** Devuelve el access token vigente, o null sin sesión. */
  obtenerToken?: () => string | null | undefined;
  fetch?: (req: Request) => Promise<Response>;
};

const HOSTS_LOCALES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Desarrollo: si la base configurada es local y la página se abrió por otra
 * dirección (127.0.0.1, o la IP de la red local desde el celular), la API está
 * en ese mismo host. Así la llamada llega y la cookie de refresh queda en el
 * mismo sitio que la página. Una base que no es local (producción) no cambia.
 */
export function baseApiPara(configurada: string, hostPagina: string | undefined): string {
  if (!hostPagina) return configurada;
  const url = new URL(configurada);
  if (!HOSTS_LOCALES.has(url.hostname) || url.hostname === hostPagina) return configurada;
  url.hostname = hostPagina;
  return url.toString().replace(/\/$/, "");
}

export const BASE_URL_POR_DEFECTO = baseApiPara(
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1",
  typeof window === "undefined" ? undefined : window.location.hostname,
);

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
