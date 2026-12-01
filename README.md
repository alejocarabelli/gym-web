# Gym (Web App / PWA)

Versión web instalable (PWA) de la app de gimnasio para iPhone (`gym-ios`).

## Instalar en iPhone (Safari)

1. Abrí la URL en **Safari**.
2. Tocá el botón **Compartir** (abajo) → **Agregar a inicio**.
3. Abrí la app desde el ícono nuevo de tu pantalla de inicio.

## Características

- **100% local e inmediato:** cada cambio (peso, reps, series, rutinas) se guarda de inmediato en el dispositivo (`localStorage` + copia espejo en `IndexedDB` + almacenamiento persistente).
- **Sin vencer nunca:** no depende de certificados de Xcode de 7 días.
- **Privado por usuario:** cada persona que abre la URL guarda sus propios entrenamientos y rutinas en su teléfono, sin cuentas ni servidores.
- **Funciona sin conexión:** Service Worker con caché offline para entrenar en el gimnasio sin señal.
- **Copia de seguridad:** en **Progreso → Ajustes** podés exportar/importar tus datos en `.json` (también compatible con archivos de rutina de `RoutineImporter`).

## Desarrollo

```bash
npm install
npm run dev
npm test
npm run build
```
