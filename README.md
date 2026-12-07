# sdp-imnovarq-web

App web + PWA de Innovarq (Next.js). Solo consume la API de `sdp-imnovarq-backend`; las specs, planes y tareas viven en `sdp-imnovarq-sdd`.

## Requisitos
- Node 24 (`.nvmrc`)
- Copiar `.env.example` a `.env.local` y ajustar `NEXT_PUBLIC_API_URL`.

## Comandos
| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm test` | Tests unitarios (Vitest, `tests/unit/`) |
| `npm run lint` · `npm run typecheck` | ESLint y TypeScript |
| `npm run build` | Build de producción |
| `npm run api:generar` | Regenera `lib/api/schema.d.ts` desde `../sdp-imnovarq-backend/openapi.json` o `OPENAPI_URL` |

## Design system
Tokens en `app/globals.css` (Constitución X, D-014): `tinta`, `salvia`, `salvia-hover`, `marfil`, `blanco`, con opacidades de Tailwind (`text-tinta/60`, `border-tinta/10`). `font-serif` = Cormorant Garamond y `font-sans` = Inter, cargadas con `next/font`, pesos 300 y 400. Sin border-radius; clase `.etiqueta` para etiquetas en mayúsculas.

## Cliente de API
`crearClienteApi()` (`lib/api/cliente.ts`) usa `openapi-fetch` con los tipos generados, envía la cookie de refresh (`credentials: "include"`) y el access token como Bearer.
