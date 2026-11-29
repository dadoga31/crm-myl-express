# Desarrollo y despliegue — MYL Facturación

Desde noviembre de 2026 hay **dos carpetas separadas**. Se programa y se prueba en
desarrollo; producción solo recibe versiones terminadas a través de GitHub y `deploy.bat`.

## Las dos carpetas

|                      | Desarrollo                                    | Producción                                         |
|----------------------|-----------------------------------------------|----------------------------------------------------|
| Carpeta              | `C:\Users\docas\Documents\MYL-FACTURACION-dev` | `C:\Users\docas\Documents\MYL-FACTURACION copia`   |
| Cómo se ejecuta      | `INICIAR_DESARROLLO.bat` (a mano)             | Servicio de Windows `mylfacturacion.exe`           |
| Dirección            | http://localhost:3001 (solo este PC)          | http://localhost:3000 y `http://<IP del PC>:3000`  |
| Datos                | Propios; se pueden copiar de producción        | Los reales                                         |
| ¿Se edita el código? | Sí                                            | **Nunca.** Solo se actualiza con `deploy.bat`      |
| Aviso en pantalla    | Franja naranja «ENTORNO DE DESARROLLO»        | Ninguno                                            |
| Configuración        | `entorno.json` (fuera de git)                 | Sin `entorno.json`: valores por defecto            |

Lo que distingue un entorno de otro es `entorno.json`. Solo existe en desarrollo y no se
sube a git, así que nunca llega a producción. Si faltara, se crea copiando `entorno.ejemplo.json`.

## Trabajo diario (en la carpeta de desarrollo)

1. **Datos de prueba (opcional).** Con el servidor de desarrollo parado, ejecuta
   `COPIAR_DATOS_PRODUCCION.bat`. Copia los datos de producción (solo los lee) y, al
   arrancar, desarrollo los importa. Así se prueba con datos reales sin riesgo.
2. **Arrancar.** `INICIAR_DESARROLLO.bat` y abre http://localhost:3001.
   - Al guardar cambios en el servidor (`servidor.js`, `db_sqlite.js`…) se reinicia solo; la sesión se conserva.
   - Los cambios en `public/` solo necesitan recargar el navegador (F5).
3. **Trabajar en una rama.**
   ```
   git switch -c mejora/nombre-corto
   ...cambios y pruebas...
   git add -A
   git commit -m "Descripción del cambio"
   ```
4. **Cuando esté probado**, pasarlo a `main` y subirlo a GitHub:
   ```
   git switch main
   git pull --ff-only origin main
   git merge mejora/nombre-corto
   git push origin main
   ```

## Llevar a producción

En la carpeta de **producción**, doble clic en `deploy.bat` (pide permisos de administrador). El script:

1. Comprueba que es la carpeta del servicio y que nadie ha modificado el código a mano.
   Si hay ficheros tocados, **no despliega**.
2. Consulta GitHub y enseña qué cambios llegan. Pide confirmación.
3. Para el servicio y copia los datos: `copias_seguridad\backup_pre-deploy_<fecha>.json`
   (restaurable desde la aplicación) y la base SQLite en `copias_seguridad\pre-deploy_<fecha>\`.
4. Actualiza el código, solo si es un avance directo de lo que hay. Si cambian las
   dependencias, ejecuta `npm install`.
5. Arranca el servicio y comprueba que la aplicación responde.
   **Si no responde, vuelve solo a la versión anterior.**
6. Lo apunta todo en `actualizaciones\despliegues.log`.

Para ver qué se desplegaría sin tocar nada, abre una consola en la carpeta de producción y ejecuta
`deploy.bat simular`.

Después de desplegar, los usuarios tienen que recargar el navegador (F5) para cargar la versión nueva.
Las sesiones se conservan entre reinicios. La única excepción es el primer despliegue de esta
versión: la anterior guardaba las sesiones solo en memoria y todos tendrán que volver a entrar.

## Primera vez: transición

Producción todavía tiene el `deploy.bat` antiguo, que no funciona (usa un nombre de servicio
incorrecto). Por eso **el primer despliegue se hace a mano**. A partir de ahí ya se usa el `deploy.bat` nuevo.

1. En desarrollo: commit, fusionar en `main` y `git push origin main` (ver arriba).
2. En producción, con la aplicación sin usar:
   - Crear una copia manual desde Administración → Copias de seguridad y descargarla.
   - Abrir una consola **como administrador** en la carpeta de producción:
     ```
     cd /d "C:\Users\docas\Documents\MYL-FACTURACION copia"
     git pull --ff-only origin main
     REINICIAR_SERVICIO.bat
     ```
3. Comprobar lo indicado en la sección 9 de `docs/MYL_Facturacion_Documentacion.docx`.
   Este primer despliegue incluye las correcciones críticas y la migración de ids de clientes.

## Reglas

- **No editar nunca ficheros en la carpeta de producción.** Cualquier cambio en `public/` lo
  ven los usuarios al instante, aunque el servidor siga con el código anterior.
- `entorno.json` solo en desarrollo.
- **No emitir facturas de prueba en producción:** quedan selladas y no se pueden borrar.
- Datos reales (`datos.sqlite`, `base_de_datos.json`, `copias_seguridad/`): nunca en git
  (ya están en `.gitignore`).
- Cuando se integre VeriFactu, desarrollo debe usar siempre el entorno de **preproducción** de la AEAT.

## Vuelta atrás manual

Si hubiera que deshacer un despliegue que sí arrancó:

```
cd /d "C:\Users\docas\Documents\MYL-FACTURACION copia"
git log --oneline -5                      (localizar el commit anterior)
git reset --hard <commit-anterior>
REINICIAR_SERVICIO.bat
```

Si la versión nueva modificó datos, restaura también la copia `backup_pre-deploy_<fecha>.json`
desde Administración → Copias de seguridad.
