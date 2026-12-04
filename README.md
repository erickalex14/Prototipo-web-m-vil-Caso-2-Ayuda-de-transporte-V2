# Prototipo Caso 2 – Ayuda de transporte

Devolución, reemplazo y reenvío de una constancia ilegible (SOL-2026-0412).
NestJS + Next.js + TypeScript + SQLite (`node:sqlite`). Requiere **Node 22.5+**.

**Manual completo:** [docs/Manual_de_uso.pdf](docs/Manual_de_uso.pdf) (fuente: `docs/manual.html`).

## Arranque rápido

```
npm run install:all
npm run dev
```

| Vista | URL |
|---|---|
| Estudiante | http://localhost:3000 |
| Validador | http://localhost:3000/validador |
| Pruebas de usuario (registro + CSV) | http://localhost:3000/pruebas |
| Celular en la misma WiFi | http://IP-DE-LA-PC:3000 |

Versión optimizada para presentar: `npm run build` y luego `npm start`.

## Archivos de prueba (`archivos-prueba/`)

| Archivo | Resultado |
|---|---|
| constancia_transporte_borrosa_copia.pdf | Bloqueo por duplicado |
| foto_constancia_ultra_hd.jpg (9,9 MB) | Rechazo por > 5 MB |
| constancia_transporte_legible_2026.pdf | Éxito → reenvío (Indicador 3) |

## Indicador 3 (Compañero #4)
- Componente `frontend/app/Indicador3.tsx`
- Evento `window.addEventListener('indicador3:listo', e => e.detail)`
- API `POST /api/solicitudes/:id/reenviar { constanciaId }`

## Estructura
```
backend/src/db.ts              esquema SQLite + datos iniciales
backend/src/app.controller.ts  API (solicitudes, validación servidor, pruebas)
frontend/app/page.tsx          vista estudiante (Indicadores 1, 2A, 2B)
frontend/app/Indicador3.tsx    punto de conexión Indicador 3
frontend/app/validador/        panel del validador
frontend/app/pruebas/          registro de pruebas de usuario
frontend/app/lib.ts            validación en navegador (peso, bytes, SHA-256)
scripts/                       generador de archivos de prueba
docs/                          manual de uso
```
