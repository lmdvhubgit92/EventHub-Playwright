# EventHub_Playwright

Suite de automatización de pruebas de API para **EventHub** construida con **Playwright (`APIRequestContext`)** y **TypeScript** (strict, ES2022, CommonJS), desarrollada bajo un flujo de Pull Requests y agentes de planificación, generación y saneamiento.

## API objetivo
- **Documentación Swagger:** `https://api.eventhub.rahulshettyacademy.com/api/docs/`
- **Base URL:** `https://api.eventhub.rahulshettyacademy.com/api`
- **Dominios cubiertos:** Auth, Events, Bookings y aislamiento por JWT/usuario.

## Estructura del proyecto
- `docs/api-endpoints.md` — Contrato extraído desde Swagger y notas de ambigüedad en runtime.
- `docs/api-test-plan.md` — Plan de pruebas con etiquetas `@smoke` y `@regression` y matriz de riesgos.
- `specs/` — Especificaciones por dominio (`auth.spec.md`, `events.spec.md`, `bookings.spec.md`, `jwt-isolation.spec.md`).
- `tests/api/` — Suites y fixtures de Playwright (`auth.spec.ts`, `events.spec.ts`, `bookings.spec.ts`, `jwt-isolation.spec.ts`, `fixtures.ts`).
- `.claude/agents/` — Definiciones de agentes (`planner`, `generator`, `healer`).
- `.github/workflows/api-tests.yml` — Pipeline de CI en GitHub Actions.

## Requisitos y configuración
1. Instalar dependencias:
   ```bash
   npm ci