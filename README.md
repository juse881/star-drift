# Star Drift

Arcade 2D pixel-art de naves espaciales optimizado para móviles (9:16), con campaña de **100 niveles**, jefes cada 10 niveles, progreso guardado en el dispositivo (`localStorage`), controles táctiles y soporte completo **PWA** (jugable sin conexión).

## Estructura del proyecto

- `src/` — Código fuente de la aplicación React + TypeScript:
  - `src/game/sprites.ts` — Todos los sprites pixel-art (naves, enemigos, jefes, asteroides, láseres, explosiones, power-ups y planetas), generados por código.
  - `src/game/audio.ts` — Todos los efectos de sonido sintetizados mediante Web Audio API.
  - `src/game/campaign.ts` — Los 100 niveles, dificultad progresiva, desafíos cada 5 niveles, jefes cada 10 y recompensas.
  - `src/game/engine.ts` — Motor del juego en Canvas 2D.
  - `src/game/types.ts` — Tipos y estado guardado.
  - `src/components/` — Selector de 100 niveles y botón de instalación PWA.
  - `src/hooks/usePWAInstall.ts` — Detección e instalación de la PWA.
- `public/` — Iconos PWA (`icon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`), `manifest.json`, `_redirects` y `.well-known/assetlinks.json`.
- `dist/` — Versión compilada lista para producción (incluye `dist/assets/`, `sw.js` y `manifest.json`).
- `netlify.toml` — Configuración lista para desplegar en Netlify.

> **Nota sobre `assets/`**: No existe una carpeta `src/assets/` porque todos los gráficos, sprites, planetas y sonidos se generan dinámicamente en `src/game/`. Los archivos compilados están en `dist/assets/`.

## Despliegue en GitHub y Netlify (desde Android o PC)

### Opción 1: Subir a GitHub y conectar con Netlify
1. Descomprime este archivo ZIP.
2. En GitHub, crea un repositorio nuevo y sube todo el contenido de la carpeta `star-drift/`.
3. Entra a Netlify → **Add new site** → **Import an existing project** → selecciona tu repositorio de GitHub.
4. Netlify detectará automáticamente `netlify.toml`:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Node version:** `22`
5. Pulsa **Deploy site**.

### Opción 2: Subida directa con Netlify Drop
- Si prefieres no compilar en Netlify, puedes arrastrar o subir directamente la carpeta `dist/` en [app.netlify.com/drop](https://app.netlify.com/drop).

## Empaquetar como APK de Android (PWABuilder / TWA)
1. Una vez publicado en Netlify (con HTTPS), copia la URL de tu sitio y pégala en PWABuilder.
2. Tras generar el paquete Android, reemplaza el valor `REPLACE_WITH_YOUR_ANDROID_SIGNING_KEY_SHA256_FINGERPRINT` en `public/.well-known/assetlinks.json` por la huella SHA-256 real de tu clave de firma y vuelve a desplegar.

## Desarrollo local

```bash
npm install
npm run dev
npm run build
```
