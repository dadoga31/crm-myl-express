# MYL Facturación — instrucciones para Claude

## Producción y desarrollo (lo más importante)

- **Producción:** `C:\Users\docas\Documents\MYL-FACTURACION copia`. La ejecuta el servicio de
  Windows `mylfacturacion.exe`, y el navegador carga `public/` directamente del disco.
  **No edites nunca ficheros en esa carpeta.** Tampoco hagas commit, merge, checkout ni reset
  allí, ni reinicies el servicio, salvo que el usuario lo pida expresamente. Si la sesión está
  abierta en esa carpeta, avisa y trabaja en la de desarrollo.
- **Desarrollo:** `C:\Users\docas\Documents\MYL-FACTURACION-dev`. Tiene `entorno.json` (fuera de
  git): puerto 3001, solo localhost. Se arranca con `INICIAR_DESARROLLO.bat` o `npm run dev`.
- **Despliegue:** rama → `main` → `git push origin main` → el usuario ejecuta `deploy.bat`
  en producción. Guía completa: `docs/DESARROLLO_Y_DESPLIEGUE.md`.

## Proyecto

- Node 24 + Express (`servidor.js`). SQLite con `node:sqlite` (`db_sqlite.js`) y espejo
  `base_de_datos.json`. Frontend sin compilación en `public/` (`app.js`, `logistica.js`).
- Los datos reales (`datos.sqlite*`, `base_de_datos.json`, `copias_seguridad/`) nunca van a git.
- Las facturas emitidas son inmutables (RD 1619/2012 y, desde octubre de 2028, VeriFactu). No crees
  facturas de prueba con datos de producción.
- Reglas fiscales en `facturacion.js` (series INV- y R-, céntimos, IVA 21/10/4/0 con motivo,
  rectificativas, huella). Las facturas solo se crean con `POST /api/facturas` y
  `POST /api/facturas/:id/rectificar`; `POST /api/datos` guarda únicamente clientes.
- Documentación, lista de hallazgos (numerados del 1 al 30) y hoja de ruta:
  `docs/MYL_Facturacion_Documentacion.docx`. Se regenera con `docs/generar-documentacion.js`.
- Idioma: español en todo. El proyecto, la interfaz y también la comunicación con el usuario
  (respuestas, avisos de progreso entre pasos y resúmenes) van en español, nunca en inglés.
