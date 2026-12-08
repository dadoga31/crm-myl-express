const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const http = require('http');
const { Server } = require('socket.io');
const { abrirEImportar } = require('./db_sqlite');
const facturacion = require('./facturacion');

// ─── ENTORNO (producción / desarrollo) ───────────────────────────────────────
// Producción NO lleva configuración: puerto 3000, accesible desde toda la red.
// La carpeta de desarrollo tiene un `entorno.json` (no se sube a git; ver
// entorno.ejemplo.json) que cambia el puerto, limita el acceso a este PC y
// muestra un aviso en la interfaz. Las variables PORT, HOST y MYL_ENTORNO
// tienen prioridad sobre el fichero (útil para pruebas).
function leerEntorno() {
    let cfg = {};
    const fichero = path.join(__dirname, 'entorno.json');
    if (fs.existsSync(fichero)) {
        try {
            cfg = JSON.parse(fs.readFileSync(fichero, 'utf8'));
        } catch (e) {
            // Mejor no arrancar que arrancar con una configuración que no es la esperada
            console.error(`[Entorno] entorno.json no es un JSON válido: ${e.message}`);
            process.exit(1);
        }
    }
    return {
        nombre: String(process.env.MYL_ENTORNO || cfg.entorno || 'produccion').toLowerCase(),
        puerto: Number(process.env.PORT) || Number(cfg.puerto) || 3000,
        host:   process.env.HOST || cfg.host || '0.0.0.0',
    };
}
const ENTORNO = leerEntorno();
const PORT = ENTORNO.puerto;

const app = express();
const server = http.createServer(app);
// Socket.IO: solo desde la propia aplicación (sin CORS abierto) y solo con sesión
// iniciada. Antes cualquiera en la red podía conectarse y escuchar los avisos.
const io = new Server(server);
io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (sesionDeToken(token)) return next();
    next(new Error('No autorizado'));
});

// Cabeceras de seguridad básicas (sin CSP: la interfaz usa scripts en línea)
app.disable('x-powered-by');
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');  // no adivinar el tipo de los ficheros
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');      // no permitir incrustar la app en otras webs
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public'), { etag: false, maxAge: 0, setHeaders: (res) => { res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate'); } })); // Sirve la interfaz gráfica sin caché

// Entorno actual (público: solo dice si es producción o desarrollo, para que la
// interfaz muestre el aviso y nadie confunda una instancia con la otra)
app.get('/api/entorno', (req, res) => {
    res.json({ entorno: ENTORNO.nombre });
});

// Rutas de almacenamiento
const dataFile = path.join(__dirname, 'base_de_datos.json'); // Espejo JSON (red de seguridad + compatibilidad backups)
const sqliteFile = path.join(__dirname, 'datos.sqlite');      // Base de datos principal (SQLite)
const backupDir = path.join(__dirname, 'copias_seguridad');

// ─── ALMACENAMIENTO SQLITE ───────────────────────────────────────────────────
// La fuente de verdad pasa a ser SQLite (transaccional y duradero). En el primer
// arranque, si SQLite está vacío y existe base_de_datos.json, se migran los datos
// automáticamente. La estructura en memoria `dbData` no cambia, así que ni la API
// ni el frontend se ven afectados.
const { almacen, dbData: dbCargada, migrado } = abrirEImportar(sqliteFile, dataFile);
let dbData = dbCargada;
if (migrado) {
    console.log('[Sistema] Datos migrados a SQLite. El fichero base_de_datos.json se conserva como copia de seguridad.');
}

// ─── USUARIOS POR DEFECTO ────────────────────────────────────────────────────
// Instalación nueva (sin usuarios): se crea admin/admin, obligado a cambiarla al entrar.
// El superadmin NUNCA se crea con una contraseña conocida: si falta, se genera una
// contraseña aleatoria que solo aparece en el log del servidor (consola / daemon/*.out.log).
if (dbData.usuarios.length === 0) {
    dbData.usuarios.push({
        id: crypto.randomUUID(),
        username: 'admin',
        password: hashPassword('admin'),
        rol: 'admin',
        creado: new Date().toISOString(),
        must_change_password: true
    });
    console.log('[Sistema] Usuario admin por defecto creado (contraseña "admin", se pedirá cambiarla al entrar).');
}
if (!dbData.usuarios.some(u => u.rol === 'superadmin')) {
    const passTemporal = passwordAleatoria();
    const nombre = dbData.usuarios.some(u => u.username === 'superadmin')
        ? 'superadmin-' + crypto.randomBytes(2).toString('hex')
        : 'superadmin';
    dbData.usuarios.push({
        id: crypto.randomUUID(),
        username: nombre,
        password: hashPassword(passTemporal),
        rol: 'superadmin',
        creado: new Date().toISOString(),
        must_change_password: true
    });
    console.log(`[Sistema] No había superadmin: creado "${nombre}" con contraseña temporal: ${passTemporal}`);
    console.log('[Sistema] Se pedirá cambiarla en el primer inicio de sesión.');
}
// Cuentas que todavía conservan la contraseña de fábrica → obligar a cambiarla.
for (const [usuario, passFabrica] of [['admin', 'admin'], ['superadmin', 'superadmin123']]) {
    const u = dbData.usuarios.find(x => x.username === usuario);
    if (u && !u.must_change_password && verifyPassword(passFabrica, u.password)) {
        u.must_change_password = true;
        console.warn(`[Seguridad] "${usuario}" usa la contraseña de fábrica: se exigirá cambiarla en el próximo inicio de sesión.`);
    }
}

// ─── IDS ESTABLES DE CLIENTES ────────────────────────────────────────────────
// Antes los clientes no tenían id y logística los referenciaba por su posición en
// la lista ('fac-<índice>'), así que borrar un cliente reasignaba sus envíos y
// palets a otro. Ahora cada cliente tiene un id propio ('cli-…').
function nuevoIdCliente() {
    return 'cli-' + crypto.randomBytes(8).toString('hex');
}
function asegurarIdsClientes(clientes) {
    let cambios = 0;
    for (const c of clientes) {
        if (c && !c.id) { c.id = nuevoIdCliente(); cambios++; }
    }
    return cambios;
}
// Traduce referencias antiguas 'fac-<índice>' al id real del cliente en esa posición.
function migrarReferenciasClienteLogistica(logistica, clientes) {
    let cambios = 0;
    for (const lista of [logistica?.envios, logistica?.palets]) {
        if (!Array.isArray(lista)) continue;
        for (const item of lista) {
            const m = typeof item?.client_id === 'string' && item.client_id.match(/^fac-(\d+)$/);
            if (!m) continue;
            const cli = clientes[Number(m[1])];
            if (cli && cli.id) { item.client_id = cli.id; cambios++; }
        }
    }
    return cambios;
}
if (dbData.clientes.some(c => c && !c.id)) {
    // Copia de seguridad del estado previo, por si hubiera que revisar la migración
    try {
        if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir);
        const fecha = new Date().toISOString().replace(/[:.]/g, '-');
        fs.writeFileSync(path.join(backupDir, `backup_pre-migracion-ids_${fecha}.json`), JSON.stringify(dbData, null, 2));
    } catch (e) { console.error('[Migración] No se pudo crear la copia previa:', e.message); }
    const nuevosIds = asegurarIdsClientes(dbData.clientes);
    const refs = migrarReferenciasClienteLogistica(dbData.logistica, dbData.clientes);
    console.log(`[Migración] Clientes con id nuevo: ${nuevosIds}. Referencias de logística actualizadas: ${refs}.`);
}

if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir);
}

// Helper: persistir dbData. Escribe en SQLite (principal, transaccional) y mantiene
// un espejo atómico en base_de_datos.json (red de seguridad y compatibilidad con el
// sistema de copias de seguridad existente).
function guardarDB() {
    almacen.guardarTodo(dbData);
    try {
        const tmpFile = dataFile + '.tmp';
        fs.writeFileSync(tmpFile, JSON.stringify(dbData, null, 2));
        fs.renameSync(tmpFile, dataFile); // Operación atómica: reemplaza solo si se escribió bien
    } catch (e) {
        console.error('[Espejo JSON] No se pudo actualizar base_de_datos.json:', e.message);
    }
}

// Asegurar que el estado inicial queda persistido (p. ej. usuarios por defecto recién creados)
guardarDB();

// ─── SESIONES ────────────────────────────────────────────────────────────────
// Cada sesión es un token aleatorio que el navegador manda en cada petición.
// El servidor NO guarda el token: guarda su huella SHA-256, en memoria y en
// sesiones.json (fuera de git), para que las sesiones sobrevivan a un reinicio o
// a un despliegue sin que nadie tenga que volver a entrar. Si alguien leyera ese
// fichero, las huellas no le servirían para entrar.
// Caducan a las 12 h en el servidor; el navegador cierra antes por inactividad.
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const sesionesFile = path.join(__dirname, 'sesiones.json');
const activeTokens = new Map(); // huella del token -> { username, expiresAt }

function huellaToken(token) {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function guardarSesiones() {
    try {
        const lista = [...activeTokens].map(([h, s]) => ({ h, username: s.username, expiresAt: s.expiresAt }));
        const tmp = sesionesFile + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(lista));
        fs.renameSync(tmp, sesionesFile);
    } catch (e) {
        console.error('[Sesiones] No se pudieron guardar:', e.message);
    }
}

// Recuperar las sesiones vigentes de usuarios que siguen existiendo
(function cargarSesiones() {
    try {
        if (!fs.existsSync(sesionesFile)) return;
        const ahora = Date.now();
        for (const s of JSON.parse(fs.readFileSync(sesionesFile, 'utf8'))) {
            if (s && s.h && s.expiresAt > ahora && dbData.usuarios.some(u => u.username === s.username)) {
                activeTokens.set(s.h, { username: s.username, expiresAt: s.expiresAt });
            }
        }
        if (activeTokens.size) console.log(`[Sesiones] ${activeTokens.size} sesión(es) recuperada(s) tras el arranque.`);
    } catch (e) {
        console.error('[Sesiones] sesiones.json no se pudo leer; se empieza sin sesiones:', e.message);
    }
})();

function crearSesion(username) {
    const token = crypto.randomBytes(32).toString('hex');
    activeTokens.set(huellaToken(token), { username, expiresAt: Date.now() + SESSION_TTL_MS });
    guardarSesiones();
    return token;
}

function cerrarSesion(token) {
    if (activeTokens.delete(huellaToken(token))) guardarSesiones();
}

// Devuelve la sesión vigente de un token (o null), borrando las caducadas o huérfanas
function sesionDeToken(token) {
    if (!token) return null;
    const h = huellaToken(token);
    const s = activeTokens.get(h);
    if (!s) return null;
    if (Date.now() > s.expiresAt || !dbData.usuarios.some(u => u.username === s.username)) {
        activeTokens.delete(h);
        guardarSesiones();
        return null;
    }
    return s;
}

// Cierra todas las sesiones abiertas de un usuario (al borrarlo o cambiarle la contraseña)
function revocarSesiones(username, exceptoToken = null) {
    const excepto = exceptoToken ? huellaToken(exceptoToken) : null;
    let cambios = false;
    for (const [h, data] of activeTokens) {
        if (data.username === username && h !== excepto) { activeTokens.delete(h); cambios = true; }
    }
    if (cambios) guardarSesiones();
}

// ─── LÍMITE DE INTENTOS DE LOGIN ─────────────────────────────────────────────
// 5 fallos seguidos para el mismo usuario desde la misma IP → bloqueo de 15 min.
const LOGIN_MAX_FALLOS = 5;
const LOGIN_BLOQUEO_MS = 15 * 60 * 1000;
const intentosLogin = new Map(); // "ip|usuario" -> { fallos, bloqueadoHasta, ultimo }

function claveLogin(req, username) {
    return `${req.ip}|${String(username || '').trim().toLowerCase()}`;
}

// Limpieza periódica de tokens expirados y contadores de login antiguos (cada 30 min)
setInterval(() => {
    const now = Date.now();
    let caducadas = 0;
    for (const [h, data] of activeTokens) {
        if (now > data.expiresAt) { activeTokens.delete(h); caducadas++; }
    }
    if (caducadas) guardarSesiones();
    for (const [clave, info] of intentosLogin) {
        if (now > info.bloqueadoHasta && now - info.ultimo > LOGIN_BLOQUEO_MS) intentosLogin.delete(clave);
    }
}, 30 * 60 * 1000);

// Versión de los datos (clientes+facturas) para detección de conflictos de guardado.
// Cambia en cada guardado/restauración; permite avisar si alguien guarda sobre datos viejos.
let datosVersion = Date.now();

// ─── HASH DE CONTRASEÑAS (scrypt, integrado en Node, sin dependencias nuevas) ───
// Formato almacenado: "scrypt$<saltHex>$<hashHex>". Las contraseñas antiguas en texto
// plano se detectan por la ausencia de ese prefijo y se migran automáticamente al
// iniciar sesión correctamente (migración perezosa, transparente para el usuario).
function hashPassword(plain) {
    const salt = crypto.randomBytes(16);
    const derived = crypto.scryptSync(String(plain), salt, 64);
    return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}
function esHash(stored) {
    return typeof stored === 'string' && stored.startsWith('scrypt$');
}
// Contraseña aleatoria que cumple la política (para cuentas creadas automáticamente)
function passwordAleatoria() {
    return crypto.randomBytes(9).toString('base64url') + 'Aa1!';
}
// Política de contraseñas. Devuelve el mensaje de error, o null si es válida.
function errorPoliticaPassword(password) {
    const p = String(password ?? '');
    if (p.length < 10)           return 'La contraseña debe tener al menos 10 caracteres.';
    if (!/[A-Z]/.test(p))        return 'La contraseña debe incluir al menos una mayúscula (A–Z).';
    if (!/[a-z]/.test(p))        return 'La contraseña debe incluir al menos una minúscula (a–z).';
    if (!/[0-9]/.test(p))        return 'La contraseña debe incluir al menos un número (0–9).';
    if (!/[^a-zA-Z0-9]/.test(p)) return 'La contraseña debe incluir al menos un carácter especial (!@#$%…).';
    return null;
}
function verifyPassword(plain, stored) {
    if (!esHash(stored)) {
        // Legado en texto plano: comparación directa (se migrará tras un login correcto)
        return String(plain) === String(stored);
    }
    try {
        const [, saltHex, hashHex] = stored.split('$');
        const salt = Buffer.from(saltHex, 'hex');
        const guardado = Buffer.from(hashHex, 'hex');
        const derived = crypto.scryptSync(String(plain), salt, 64);
        return derived.length === guardado.length && crypto.timingSafeEqual(derived, guardado);
    } catch (e) {
        return false;
    }
}

// Mientras un usuario tenga pendiente cambiar su contraseña (primer acceso o
// contraseña restablecida por un admin), el servidor solo le deja hacer esto:
const PERMITIDO_SIN_CAMBIAR_PASSWORD = new Set(['GET /api/sesion', 'PUT /api/perfil', 'POST /api/logout']);

// Middleware Autenticación. El token solo se acepta en la cabecera Authorization
// (nunca en la URL, donde quedaría en el historial del navegador y en registros).
function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const session = sesionDeToken(token);
    if (!session) {
        return res.status(401).json({ success: false, error: 'No autorizado o sesión caducada. Inicie sesión.' });
    }
    req.usuarioLogueado = session.username;
    req.token = token;
    const user = usuarioDe(req);
    if (user && user.must_change_password === true && !PERMITIDO_SIN_CAMBIAR_PASSWORD.has(`${req.method} ${req.path}`)) {
        return res.status(403).json({ success: false, mustChangePassword: true, error: 'Debes cambiar tu contraseña antes de continuar.' });
    }
    next();
}

function usuarioDe(req) {
    return dbData.usuarios.find(u => u.username === req.usuarioLogueado) || null;
}
const ROLES_VALIDOS = ['user', 'admin', 'superadmin'];

// Middleware Admin Only (admin y superadmin tienen acceso)
function requireAdmin(req, res, next) {
    // Usar dbData en memoria (siempre actualizada)
    const user = dbData.usuarios.find(u => u.username === req.usuarioLogueado);
    if (!user || (user.rol !== 'admin' && user.rol !== 'superadmin')) {
        return res.status(403).json({ success: false, error: 'Acceso denegado. Se requiere nivel de Administrador.' });
    }
    next();
}

// Middleware Superadmin Only (solo superadmin)
function requireSuperAdmin(req, res, next) {
    const user = dbData.usuarios.find(u => u.username === req.usuarioLogueado);
    if (!user || user.rol !== 'superadmin') {
        return res.status(403).json({ success: false, error: 'Acceso denegado. Se requiere nivel de Superadmin.' });
    }
    next();
}

// Logger de Eventos (usa memoria, no relee disco)
function registrarEvento(usuario, accion, info) {
    const fecha = new Date().toISOString();
    const evt = { id: Date.now(), fecha, usuario, accion, info };
    if (!dbData.eventos) dbData.eventos = [];
    dbData.eventos.push(evt);
    if (dbData.eventos.length > 1000) dbData.eventos.shift();
    guardarDB();
    console.log(`[EVENTO] ${usuario} - ${accion}: ${info}`);
}

// --- ENDPOINTS DE AUTENTICACIÓN Y USUARIOS ---

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const clave = claveLogin(req, username);
    const intento = intentosLogin.get(clave);
    if (intento && Date.now() < intento.bloqueadoHasta) {
        const minutos = Math.ceil((intento.bloqueadoHasta - Date.now()) / 60000);
        return res.status(429).json({
            success: false,
            error: `Demasiados intentos fallidos. Espera ${minutos} minuto${minutos === 1 ? '' : 's'} antes de volver a intentarlo.`
        });
    }

    const user = dbData.usuarios.find(u => u.username === username);

    if (user && verifyPassword(password, user.password)) {
        intentosLogin.delete(clave);
        // Migración perezosa: si la contraseña estaba en texto plano, hashearla ahora
        if (!esHash(user.password)) {
            user.password = hashPassword(password);
            guardarDB();
            console.log(`[Seguridad] Contraseña de "${user.username}" migrada a hash scrypt.`);
        }
        const token = crearSesion(user.username);
        registrarEvento(user.username, 'LOGIN', 'Inicio de sesión exitoso');
        res.json({
            success: true, token, rol: user.rol, username: user.username,
            foto: user.foto || null,
            mustChangePassword: user.must_change_password === true
        });
    } else {
        const info = intentosLogin.get(clave) || { fallos: 0, bloqueadoHasta: 0, ultimo: 0 };
        // Si el bloqueo anterior ya pasó, empezar a contar de nuevo
        if (info.bloqueadoHasta && Date.now() >= info.bloqueadoHasta) { info.fallos = 0; info.bloqueadoHasta = 0; }
        info.fallos++;
        info.ultimo = Date.now();
        if (info.fallos >= LOGIN_MAX_FALLOS) {
            info.bloqueadoHasta = Date.now() + LOGIN_BLOQUEO_MS;
            registrarEvento(String(username || '(vacío)').slice(0, 60), 'LOGIN_BLOQUEADO',
                `${info.fallos} intentos fallidos desde ${req.ip}. Bloqueado 15 minutos.`);
        }
        intentosLogin.set(clave, info);
        res.status(401).json({ success: false, error: 'Credenciales inválidas' });
    }
});

app.post('/api/logout', requireAuth, (req, res) => {
    cerrarSesion(req.token);
    registrarEvento(req.usuarioLogueado, 'LOGOUT', 'Sesión terminada voluntariamente');
    res.json({ success: true });
});

// Datos de la sesión actual: el navegador los usa al recargar la página, en vez de
// fiarse del rol guardado en localStorage (que cualquiera puede cambiar).
app.get('/api/sesion', requireAuth, (req, res) => {
    const u = usuarioDe(req);
    res.json({
        success: true, username: u.username, rol: u.rol, foto: u.foto || null,
        mustChangePassword: u.must_change_password === true
    });
});

app.put('/api/perfil', requireAuth, (req, res) => {
    const { password, currentPassword, foto } = req.body;
    const userIndex = dbData.usuarios.findIndex(u => u.username === req.usuarioLogueado);

    if (userIndex === -1) return res.status(404).json({ success: false, error: 'Usuario no encontrado' });

    // Si se quiere cambiar contraseña, verificar la actual
    if (password) {
        if (!currentPassword) {
            return res.status(400).json({ success: false, error: 'Debes introducir tu contraseña actual para cambiarla.' });
        }
        if (!verifyPassword(currentPassword, dbData.usuarios[userIndex].password)) {
            return res.status(401).json({ success: false, error: 'La contraseña actual no es correcta.' });
        }
        const errPolitica = errorPoliticaPassword(password);
        if (errPolitica) return res.status(400).json({ success: false, error: errPolitica });
        dbData.usuarios[userIndex].password = hashPassword(password);
        dbData.usuarios[userIndex].must_change_password = false; // primer login completado
        // Cerrar las demás sesiones abiertas con la contraseña anterior (no la actual)
        revocarSesiones(req.usuarioLogueado, req.token);
    }

    if (foto !== undefined) dbData.usuarios[userIndex].foto = foto;

    guardarDB();
    registrarEvento(req.usuarioLogueado, 'PROFILE_UPDATE', 'Actualización de perfil / contraseña');
    res.json({ success: true, foto: dbData.usuarios[userIndex].foto, mustChangePassword: false });
});

app.get('/api/usuarios', requireAuth, requireAdmin, (req, res) => {
    // La contraseña ya NO se expone (ahora está hasheada). Se indica solo si está protegida.
    const cleanUsers = dbData.usuarios.map(u => ({ id: u.id, username: u.username, protegida: esHash(u.password), foto: u.foto, rol: u.rol, creado: u.creado }));
    res.json(cleanUsers);
});

// Restablecer la contraseña de un usuario (solo admin/superadmin). No revela la anterior.
// Un admin no puede tocar cuentas superadmin (evita escalar privilegios).
app.put('/api/usuarios/:username/password', requireAuth, requireAdmin, (req, res) => {
    const { password } = req.body;
    const idx = dbData.usuarios.findIndex(u => u.username.trim() === req.params.username.trim());
    if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
    }
    const objetivo = dbData.usuarios[idx];
    const yo = usuarioDe(req);
    if (objetivo.rol === 'superadmin' && yo?.rol !== 'superadmin') {
        return res.status(403).json({ success: false, error: 'Solo un superadmin puede cambiar la contraseña de otro superadmin.' });
    }
    const errPolitica = errorPoliticaPassword(password);
    if (errPolitica) return res.status(400).json({ success: false, error: errPolitica });

    objetivo.password = hashPassword(password);
    const esUnoMismo = objetivo.username === req.usuarioLogueado;
    if (!esUnoMismo) {
        objetivo.must_change_password = true;   // la contraseña la conoce quien la puso: que la cambie al entrar
        revocarSesiones(objetivo.username);     // cerrar sus sesiones abiertas
    }
    guardarDB();
    registrarEvento(req.usuarioLogueado, 'PASSWORD_RESET', `Contraseña restablecida para ${objetivo.username.trim()}`);
    res.json({ success: true });
});

app.post('/api/usuarios', requireAuth, requireAdmin, (req, res) => {
    const { username: rawUsername, password } = req.body;
    const rol = req.body.rol || 'user';
    const username = (rawUsername || '').trim();
    if (!username) {
        return res.status(400).json({ success: false, error: 'El nombre de usuario no puede estar vacío' });
    }
    if (!/^[\p{L}\p{N}._@-]{2,40}$/u.test(username)) {
        return res.status(400).json({ success: false, error: 'El nombre de usuario solo puede tener letras, números y . _ - @ (entre 2 y 40 caracteres, sin espacios).' });
    }
    if (!ROLES_VALIDOS.includes(rol)) {
        return res.status(400).json({ success: false, error: 'Rol no válido.' });
    }
    if (rol === 'superadmin' && usuarioDe(req)?.rol !== 'superadmin') {
        return res.status(403).json({ success: false, error: 'Solo un superadmin puede crear otro superadmin.' });
    }
    const errPolitica = errorPoliticaPassword(password);
    if (errPolitica) return res.status(400).json({ success: false, error: errPolitica });
    // Comparar sin espacios para evitar duplicados como "masiel" y "masiel "
    if (dbData.usuarios.find(u => u.username.trim().toLowerCase() === username.toLowerCase())) {
        return res.status(400).json({ success: false, error: 'Ya existe un usuario con ese nombre' });
    }
    dbData.usuarios.push({
        id: crypto.randomUUID(),
        username,
        password: hashPassword(password),
        rol,
        creado: new Date().toISOString(),
        must_change_password: true   // fuerza cambio en primer login
    });
    guardarDB();
    registrarEvento(req.usuarioLogueado, 'USER_CREATE', `Usuario creado: ${username} (${rol})`);
    res.json({ success: true });
});

app.delete('/api/usuarios/:username', requireAuth, requireAdmin, (req, res) => {
    const username = req.params.username;
    if (username === 'admin') return res.status(400).json({ success: false, error: 'El admin por defecto no puede borrarse' });
    if (username.trim() === req.usuarioLogueado.trim()) return res.status(400).json({ success: false, error: 'No puedes borrarte a ti mismo' });

    // Buscar ignorando espacios sobrantes (ej: "masiel " == "masiel")
    const idx = dbData.usuarios.findIndex(u => u.username.trim() === username.trim());
    if (idx === -1) {
        return res.status(404).json({ success: false, error: 'Usuario no encontrado' });
    }
    const objetivo = dbData.usuarios[idx];
    if (objetivo.rol === 'superadmin') {
        if (usuarioDe(req)?.rol !== 'superadmin') {
            return res.status(403).json({ success: false, error: 'Solo un superadmin puede borrar a otro superadmin.' });
        }
        if (dbData.usuarios.filter(u => u.rol === 'superadmin').length <= 1) {
            return res.status(400).json({ success: false, error: 'No se puede borrar el último superadmin.' });
        }
    }
    const nombreReal = objetivo.username;
    dbData.usuarios.splice(idx, 1);
    revocarSesiones(nombreReal);
    guardarDB();
    registrarEvento(req.usuarioLogueado, 'USER_DELETE', `Usuario borrado: ${nombreReal.trim()}`);
    res.json({ success: true });
});

app.get('/api/eventos', requireAuth, requireAdmin, (req, res) => {
    const reversed = [...(dbData.eventos || [])].reverse();
    res.json(reversed);
});

// Enviar datos a la interfaz (desde memoria, sin leer disco)
app.get('/api/datos', requireAuth, (req, res) => {
    res.json({ clientes: dbData.clientes, facturas: dbData.facturas, version: datosVersion });
});

// Guardar los clientes desde la interfaz.
// Las facturas NO se guardan aquí: solo se crean con POST /api/facturas (emitir) y
// /api/facturas/:id/rectificar, y una vez emitidas no se modifican ni se borran.
app.post('/api/datos', requireAuth, (req, res) => {
    const clientesEntrantes = req.body.clientes;
    const facturasEntrantes = req.body.facturas;

    // ─── PROTECCIÓN CRÍTICA ANTI-BORRADO ACCIDENTAL ───────────────────────────
    // Rechazar si los datos no son arrays válidos
    if (!Array.isArray(clientesEntrantes) || (facturasEntrantes !== undefined && !Array.isArray(facturasEntrantes))) {
        return res.status(400).json({ success: false, error: 'Formato de datos inválido.' });
    }

    // Un navegador con la versión anterior de la aplicación todavía envía la lista
    // de facturas. Si coincide con la del servidor no pasa nada; si la ha cambiado
    // (editar, borrar o añadir), se rechaza: hay que recargar para usar la versión nueva.
    if (facturasEntrantes !== undefined && JSON.stringify(facturasEntrantes) !== JSON.stringify(dbData.facturas)) {
        console.warn(`[FACTURAS] ${req.usuarioLogueado} intentó modificar facturas desde una versión antigua de la aplicación. Rechazado.`);
        return res.status(409).json({
            success: false,
            recargar: true,
            error: 'Esta pantalla usa una versión anterior de la aplicación. Recarga la página (F5) y repite la operación.'
        });
    }

    // Rechazar si el cliente intenta enviar datos vacíos cuando el servidor ya tiene datos
    // Esto ocurre cuando la página se recarga antes de que se carguen los datos del servidor
    if (dbData.clientes.length > 0 && clientesEntrantes.length === 0) {
        console.warn(`[SEGURIDAD] ${req.usuarioLogueado} intentó guardar una lista de clientes vacía cuando el servidor tiene ${dbData.clientes.length}. Operación RECHAZADA.`);
        return res.status(409).json({
            success: false,
            error: 'Operación rechazada: se intentó sobreescribir la base de datos con datos vacíos. Recarga la página para sincronizar.'
        });
    }

    // Protección adicional: no permitir pérdida masiva de datos sin confirmación explícita
    // Si la petición borraría más del 50% de los datos existentes, registrar advertencia
    const perdidaClientes = dbData.clientes.length > 0 && clientesEntrantes.length < dbData.clientes.length * 0.5;
    if (perdidaClientes) {
        console.warn(`[ADVERTENCIA] ${req.usuarioLogueado} está guardando una reducción masiva de clientes: ${dbData.clientes.length}→${clientesEntrantes.length}`);
        // Crear backup de emergencia antes de ejecutar
        try {
            const fecha = new Date().toISOString().replace(/[:.]/g, '-');
            fs.writeFileSync(path.join(backupDir, `backup_emergencia_${fecha}.json`), JSON.stringify(dbData, null, 2));
            console.log(`[BACKUP EMERGENCIA] Copia de seguridad automática creada.`);
        } catch(e) { console.error('Error creando backup de emergencia:', e.message); }
    }
    // ─────────────────────────────────────────────────────────────────────────

    // Control de concurrencia ligero: si el cliente envía la versión sobre la que
    // cargó los datos y ya no coincide con la del servidor, otro usuario guardó antes.
    // Se rechaza para que el frontend recargue y no pise los cambios del otro.
    // La versión es obligatoria: sin ella no se puede saber si el navegador trabaja
    // sobre datos viejos (antes, tras recargar la página no se enviaba y se aceptaba todo).
    const baseVersion = req.body.baseVersion;
    if (baseVersion !== datosVersion) {
        console.warn(`[CONCURRENCIA] ${req.usuarioLogueado} intentó guardar sobre datos desactualizados (envió v${baseVersion}, actual v${datosVersion}).`);
        return res.status(409).json({
            success: false,
            conflicto: true,
            version: datosVersion,
            error: 'Otro usuario guardó cambios mientras editabas. Se recargarán los datos para no perder su trabajo; revisa y vuelve a guardar.'
        });
    }

    const prevCliLength = dbData.clientes.length;
    asegurarIdsClientes(clientesEntrantes); // por si llega algún cliente sin id (navegador con versión antigua)
    dbData.clientes = clientesEntrantes;

    guardarDB();
    datosVersion = Date.now(); // Nueva versión tras un guardado correcto

    if (dbData.clientes.length > prevCliLength) {
        registrarEvento(req.usuarioLogueado, 'CLIENT_ADD', `Cliente(s) añadido(s). (Total: ${dbData.clientes.length})`);
    } else if (dbData.clientes.length < prevCliLength) {
        registrarEvento(req.usuarioLogueado, 'CLIENT_DELETE', `Cliente(s) eliminado(s). (Total: ${dbData.clientes.length})`);
    } else {
        registrarEvento(req.usuarioLogueado, 'DATA_SAVE', 'Clientes actualizados');
    }

    // Emitir mensaje por WebSockets a todos los clientes que la base de datos cambió
    io.emit('datosActualizados');

    // Devolver los datos completos (clientes con su id) para que el frontend los tenga de inmediato
    res.json({ success: true, version: datosVersion, facturas: dbData.facturas, clientes: dbData.clientes });
});

// ─── EMISIÓN DE FACTURAS ──────────────────────────────────────────────────────
// El servidor numera, calcula los importes en céntimos, copia los datos del
// cliente y sella. Node atiende las peticiones de una en una, así que dos
// emisiones simultáneas nunca reciben el mismo número.
function registrarFacturaNueva(req, res, factura, accion, info) {
    dbData.facturas.push(factura);
    try {
        guardarDB();
    } catch (e) {
        dbData.facturas.pop(); // no dejar en memoria una factura que no está en disco
        console.error('[Facturas] No se pudo guardar la factura:', e);
        return res.status(500).json({ success: false, error: 'No se pudo guardar la factura en la base de datos. No se ha emitido.' });
    }
    datosVersion = Date.now();
    registrarEvento(req.usuarioLogueado, accion, info);
    io.emit('datosActualizados');
    res.json({ success: true, factura, version: datosVersion, facturas: dbData.facturas, clientes: dbData.clientes });
}

function errorDeFactura(res, e) {
    if (e instanceof facturacion.ErrorFactura) return res.status(400).json({ success: false, error: e.message });
    console.error('[Facturas] Error inesperado:', e);
    return res.status(500).json({ success: false, error: 'Error inesperado al emitir la factura. No se ha emitido.' });
}

// Emitir una factura ordinaria
app.post('/api/facturas', requireAuth, (req, res) => {
    const b = req.body || {};
    const cliente = dbData.clientes.find(c => c.id === b.clienteId);
    if (!cliente) {
        return res.status(400).json({ success: false, error: 'El cliente no existe (puede que otro usuario lo haya borrado). Recarga la página.' });
    }
    let factura;
    try {
        factura = facturacion.crearFactura(dbData.facturas, {
            cliente,
            conceptos: b.conceptos,
            ivaPorcentaje: b.ivaPorcentaje,
            exencion: b.exencion,
            origenPresupuesto: b.origenPresupuesto,
            usuario: req.usuarioLogueado,
        });
    } catch (e) {
        return errorDeFactura(res, e);
    }
    registrarFacturaNueva(req, res, factura, 'INVOICE_ADD',
        `Factura ${factura.numSerie} emitida a ${factura.cliente.nombre} por ${factura.total.toFixed(2)} €`);
});

// Emitir una rectificativa de una factura ya emitida
app.post('/api/facturas/:id/rectificar', requireAuth, (req, res) => {
    const b = req.body || {};
    const original = dbData.facturas.find(f => String(f.id) === String(req.params.id));
    if (!original) {
        return res.status(404).json({ success: false, error: 'La factura que quieres rectificar no existe.' });
    }
    // Por defecto se mantienen los datos del cliente de la factura original. Si lo que
    // se corrige son esos datos, se toman los actuales de su ficha.
    let cliente = original.cliente;
    if (b.datosClienteActuales) {
        cliente = dbData.clientes.find(c => (original.cliente.id && c.id === original.cliente.id))
            || dbData.clientes.find(c => c.nif && c.nif === original.cliente.nif);
        if (!cliente) {
            return res.status(400).json({ success: false, error: 'No se encuentra la ficha actual de este cliente (puede que se haya borrado o cambiado de NIF).' });
        }
    }
    let factura;
    try {
        factura = facturacion.crearRectificativa(dbData.facturas, original, {
            cliente,
            causa: b.causa,
            motivo: b.motivo,
            conceptos: b.conceptos,
            ivaPorcentaje: b.ivaPorcentaje,
            exencion: b.exencion,
            usuario: req.usuarioLogueado,
        });
    } catch (e) {
        return errorDeFactura(res, e);
    }
    registrarFacturaNueva(req, res, factura, 'INVOICE_RECTIFY',
        `Rectificativa ${factura.numSerie} de ${factura.rectifica.numSerie} (${factura.total.toFixed(2)} €). Motivo: ${factura.rectifica.motivo}`);
});

// --- ENDPOINTS DE PRESUPUESTOS ---

app.get('/api/presupuestos', requireAuth, (req, res) => {
    res.json(dbData.presupuestos || []);
});

app.post('/api/presupuestos', requireAuth, (req, res) => {
    try {
        const presupuestos = req.body;
        if (!Array.isArray(presupuestos)) {
            return res.status(400).json({ success: false, error: 'Formato inv\u00e1lido: se esperaba un array.' });
        }
        dbData.presupuestos = presupuestos;
        guardarDB();
        res.json({ success: true });
    } catch(err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// --- SISTEMA DE COPIAS DE SEGURIDAD ---

// Devuelve la ruta del backup SOLO si `nombre` es un nombre de fichero simple dentro
// de copias_seguridad (sin "..", barras ni rutas). Si no, null. Evita que con un
// nombre como "..%2Fservidor.js" se pueda leer, borrar o "restaurar" cualquier fichero.
function rutaBackupSegura(nombre) {
    if (typeof nombre !== 'string' || nombre.startsWith('.')) return null;
    if (!/^[\w.-]+\.json$/.test(nombre)) return null;
    const ruta = path.resolve(backupDir, nombre);
    if (path.dirname(ruta) !== path.resolve(backupDir)) return null;
    return ruta;
}

// Aplica en memoria los datos de una copia de seguridad y los persiste.
// Usuarios: solo un superadmin puede traerlos de la copia (si no, un admin podría
// colar una cuenta superadmin con contraseña conocida). Eventos: nunca se sustituyen,
// el registro de actividad no debe "retroceder".
function aplicarCopia(datos, req) {
    const esSuperadmin = usuarioDe(req)?.rol === 'superadmin';
    dbData.clientes = datos.clientes;
    dbData.facturas = datos.facturas;
    dbData.presupuestos = Array.isArray(datos.presupuestos) ? datos.presupuestos : [];
    if (esSuperadmin && Array.isArray(datos.usuarios) && datos.usuarios.length > 0) {
        dbData.usuarios = datos.usuarios;
    }
    dbData.logistica = datos.logistica || { envios: [], palets: [], colaboradoras: [] };
    asegurarIdsClientes(dbData.clientes);
    migrarReferenciasClienteLogistica(dbData.logistica, dbData.clientes);
    guardarDB();
    datosVersion = Date.now(); // Los clientes deben resincronizar tras la restauración
}

function esCopiaValida(datos) {
    return datos && typeof datos === 'object' && Array.isArray(datos.clientes) && Array.isArray(datos.facturas);
}

app.post('/api/backup/crear', requireAuth, requireAdmin, (req, res) => {
    try {
        const data = fs.readFileSync(dataFile);
        const ahora = new Date();
        const fecha = ahora.toISOString().replace(/[:.]/g, '-');
        const tipo = req.body.tipo || 'manual';
        const backupFile = path.join(backupDir, `backup_${tipo}_${fecha}.json`);
        fs.writeFileSync(backupFile, data);
        console.log(`[Backup] Copia ${tipo} creada: ${backupFile}`);
        registrarEvento(req.usuarioLogueado, 'BACKUP_CREATE', `Copia manual guardada: backup_${tipo}_${fecha}.json`);
        res.json({ success: true, archivo: path.basename(backupFile) });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/backup/listar', requireAuth, requireAdmin, (req, res) => {
    try {
        const archivos = fs.readdirSync(backupDir)
            .filter(f => f.endsWith('.json') && !f.startsWith('._'))
            .map(f => {
                try {
                    const filePath = path.join(backupDir, f);
                    const stats = fs.statSync(filePath);
                    let clientes = 0, facturas = 0;
                    // Solo parsear si el archivo es razonablemente pequeño (<5MB) para evitar bloqueo
                    if (stats.size < 5 * 1024 * 1024) {
                        try {
                            const contenido = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                            clientes = (contenido.clientes || []).length;
                            facturas = (contenido.facturas || []).length;
                        } catch(e) { /* archivo corrupto: ignorar conteo */ }
                    }
                    return { nombre: f, fecha: stats.mtime, tamano: stats.size, clientes, facturas };
                } catch (e) {
                    return null; // archivo inaccesible: ignorar
                }
            })
            .filter(Boolean) // eliminar nulos
            .sort((a, b) => new Date(b.fecha) - new Date(a.fecha))
            .slice(0, 100); // máximo 100 backups en el listado
        res.json(archivos);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/backup/restaurar', requireAuth, requireAdmin, (req, res) => {
    try {
        const { nombre } = req.body;
        const backupFile = rutaBackupSegura(nombre);
        if (!backupFile) {
            return res.status(400).json({ success: false, error: 'Nombre de copia no válido' });
        }
        if (!fs.existsSync(backupFile)) {
            return res.status(404).json({ success: false, error: 'Backup no encontrado' });
        }

        let bkData;
        try { bkData = JSON.parse(fs.readFileSync(backupFile, 'utf8')); } catch (e) { bkData = null; }
        if (!esCopiaValida(bkData)) {
            return res.status(400).json({ success: false, error: 'El fichero no es una copia de seguridad válida (faltan clientes o facturas).' });
        }

        // Copia del estado actual antes de restaurar (desde memoria: siempre es el estado real)
        const fechaSeguridad = new Date().toISOString().replace(/[:.]/g, '-');
        fs.writeFileSync(path.join(backupDir, `backup_pre-restauracion_${fechaSeguridad}.json`), JSON.stringify(dbData, null, 2));

        // Cargar en memoria y persistir (SQLite + espejo JSON) para que el cambio surta efecto sin reiniciar
        aplicarCopia(bkData, req);

        console.log(`[Restauración] Datos restaurados desde: ${nombre}`);
        registrarEvento(req.usuarioLogueado, 'BACKUP_RESTORE', `Datos restaurados desde ${nombre}`);
        
        io.emit('datosActualizados');
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.post('/api/backup/subir', requireAuth, requireAdmin, (req, res) => {
    try {
        const datosSubidos = req.body;
        if (!esCopiaValida(datosSubidos)) {
            return res.status(400).json({ success: false, error: 'Formato de archivo inválido' });
        }

        const ahora = new Date();
        const fecha = ahora.toISOString().replace(/[:.]/g, '-');

        const backupFile = path.join(backupDir, `backup_externo_${fecha}.json`);
        fs.writeFileSync(backupFile, JSON.stringify(datosSubidos, null, 2));

        // Copia del estado actual antes de restaurar (desde memoria: siempre es el estado real)
        fs.writeFileSync(path.join(backupDir, `backup_pre-restauracion_${fecha}.json`), JSON.stringify(dbData, null, 2));

        // Cargar en memoria y persistir (SQLite + espejo JSON) para que surta efecto sin reiniciar
        aplicarCopia(datosSubidos, req);

        console.log(`[Restauración] Datos cargados desde archivo externo`);
        registrarEvento(req.usuarioLogueado, 'BACKUP_UPLOAD', `Restaurado de archivo externo`);
        
        io.emit('datosActualizados');
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/backup/descargar/:nombre', requireAuth, requireAdmin, (req, res) => {
    const backupFile = rutaBackupSegura(req.params.nombre);
    if (!backupFile) {
        return res.status(400).json({ error: 'Nombre de copia no válido' });
    }
    if (!fs.existsSync(backupFile)) {
        return res.status(404).json({ error: 'Archivo no encontrado' });
    }
    registrarEvento(req.usuarioLogueado, 'BACKUP_DOWNLOAD', `Descarga de backup ${req.params.nombre}`);
    res.download(backupFile);
});

app.delete('/api/backup/eliminar/:nombre', requireAuth, requireAdmin, (req, res) => {
    try {
        const backupFile = rutaBackupSegura(req.params.nombre);
        if (!backupFile) {
            return res.status(400).json({ success: false, error: 'Nombre de copia no válido' });
        }
        if (fs.existsSync(backupFile)) {
            fs.unlinkSync(backupFile);
            registrarEvento(req.usuarioLogueado, 'BACKUP_DELETE', `Copia borrada: ${req.params.nombre}`);
            res.json({ success: true });
        } else {
            res.status(404).json({ success: false, error: 'No encontrado' });
        }
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// --- BACKUP AUTOMÁTICO CADA 1 SEMANA ---
const intervaloBackup = 604800000;

setInterval(() => {
    try {
        const data = fs.readFileSync(dataFile);
        const fecha = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFile = path.join(backupDir, `backup_auto_${fecha}.json`);
        fs.writeFileSync(backupFile, data);
        
        const autos = fs.readdirSync(backupDir)
            .filter(f => f.startsWith('backup_auto_'))
            .sort()
            .reverse();
        if (autos.length > 52) {
            autos.slice(52).forEach(f => { fs.unlinkSync(path.join(backupDir, f)); });
        }
    } catch (error) {
        console.error("Error en backup automático:", error);
    }
}, intervaloBackup);

// (Backup de inicio eliminado — no es necesario y ralentizaba el arranque)

// --- MÓDULO DE LOGÍSTICA ---
// Lectura: cualquier usuario autenticado puede ver los datos de logística.
// Escritura: cualquier usuario autenticado puede modificar los datos operativos.

app.get('/api/logistica/datos', requireAuth, (req, res) => {
    try {
        if (!dbData.logistica) dbData.logistica = { envios: [], palets: [], colaboradoras: [] };
        res.json(dbData.logistica);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/logistica/datos', requireAuth, (req, res) => {
    try {
        const { envios, palets, colaboradoras } = req.body;
        if (!Array.isArray(envios) || !Array.isArray(palets) || !Array.isArray(colaboradoras)) {
            return res.status(400).json({ success: false, error: 'Formato de datos inválido' });
        }
        if (!dbData.logistica) dbData.logistica = {};
        dbData.logistica.envios = envios;
        dbData.logistica.palets = palets;
        dbData.logistica.colaboradoras = colaboradoras;
        // Un navegador con la versión anterior aún puede mandar 'fac-<índice>': traducirlo al id real
        migrarReferenciasClienteLogistica(dbData.logistica, dbData.clientes);
        guardarDB();
        io.emit('logisticaActualizada');
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

function getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
}

server.listen(PORT, ENTORNO.host, () => {
    const localIP = getLocalIP();
    console.log(`🚀 MYL Express Facturación iniciado automáticamente en puerto ${PORT}. Entorno: ${ENTORNO.nombre.toUpperCase()}`);
    console.log(`📡 URL Local: http://localhost:${PORT}`);
    if (ENTORNO.host === '0.0.0.0') {
        console.log(`📡 URL Remota: http://${localIP}:${PORT}`);
    } else {
        console.log(`🔒 Solo accesible desde este equipo (${ENTORNO.host}).`);
    }
});


// Manejador de error de puerto ya en uso (evita bucle de reinicios del servicio)
server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`[ERROR CRÍTICO] El puerto ${PORT} ya está en uso.`);
        console.error('Esto ocurre cuando hay otra instancia del servidor ya ejecutándose.');
        console.error('Comprueba que el script VBS del inicio de sesión está eliminado y solo el servicio Windows está activo.');
        // Salir con código de error para que el wrapper NO reintente
        process.exit(1);
    } else {
        console.error('[ERROR] Error del servidor:', err.message);
        throw err;
    }
});

// Apagado limpio al recibir señal de cierre (SIGINT/SIGTERM)
function cerrarServidor(signal) {
    console.log(`\n[Sistema] Señal ${signal} recibida. Cerrando servidor correctamente...`);
    server.close(() => {
        try { almacen.cerrar(); } catch (e) { /* noop */ }
        console.log('[Sistema] Servidor cerrado. Hasta pronto.');
        process.exit(0);
    });
    // Si no cierra en 5s, forzar salida
    setTimeout(() => process.exit(0), 5000);
}
// ══════════════════════════════════════════════════════════════════════════════
//  ACTUALIZACIONES OTA — Solo SuperAdmin
// ══════════════════════════════════════════════════════════════════════════════

const actualizacionDir = path.join(__dirname, 'actualizaciones');
const historialActFile  = path.join(actualizacionDir, 'historial.json');

// Archivos que pueden ser reemplazados por una actualización
const ARCHIVOS_PERMITIDOS_UPDATE = new Set([
    'public/index.html',
    'public/index.css',
    'public/app.js',
    'public/logistica.css',
    'servidor.js',
    'db_sqlite.js',
]);

// Crear directorio de actualizaciones si no existe
if (!fs.existsSync(actualizacionDir)) {
    fs.mkdirSync(actualizacionDir, { recursive: true });
}

function leerHistorialAct() {
    try {
        if (fs.existsSync(historialActFile)) {
            return JSON.parse(fs.readFileSync(historialActFile, 'utf8'));
        }
    } catch(e) {}
    return [];
}

function guardarHistorialAct(historial) {
    fs.writeFileSync(historialActFile, JSON.stringify(historial, null, 2), 'utf8');
}

// GET /api/actualizacion/historial
app.get('/api/actualizacion/historial', requireAuth, requireSuperAdmin, (req, res) => {
    try {
        const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
        res.json({ versionActual: pkg.version, historial: leerHistorialAct() });
    } catch(e) {
        res.json({ versionActual: '1.0.0', historial: [] });
    }
});

// POST /api/actualizacion/preview — valida el paquete .myl sin aplicarlo
app.post('/api/actualizacion/preview', requireAuth, requireSuperAdmin, (req, res) => {
    try {
        const paquete = req.body;
        if (!paquete || paquete.app !== 'MYL-FACTURACION') {
            return res.status(400).json({ success: false, error: 'Archivo inválido: no es un paquete de actualización MYL Express.' });
        }
        if (!paquete.version || !Array.isArray(paquete.archivos) || paquete.archivos.length === 0) {
            return res.status(400).json({ success: false, error: 'Paquete malformado: faltan campos requeridos.' });
        }
        for (const archivo of paquete.archivos) {
            if (!archivo.ruta || !ARCHIVOS_PERMITIDOS_UPDATE.has(archivo.ruta)) {
                return res.status(400).json({ success: false, error: `Archivo no permitido: ${archivo.ruta || '(sin ruta)'}` });
            }
            if (archivo.ruta.includes('..')) {
                return res.status(400).json({ success: false, error: 'Ruta de archivo inválida.' });
            }
        }
        // Verificar checksum
        const checksumCalc = crypto.createHash('sha256')
            .update(JSON.stringify(paquete.archivos))
            .digest('hex').slice(0, 16);
        if (paquete.checksum && checksumCalc !== paquete.checksum) {
            return res.status(400).json({ success: false, error: 'Checksum inválido: el paquete puede estar corrupto o modificado.' });
        }
        const info = paquete.archivos.map(a => ({
            ruta:   a.ruta,
            tamano: Buffer.byteLength(a.contenido || '', 'utf8'),
            existe: fs.existsSync(path.join(__dirname, a.ruta)),
        }));
        res.json({
            success:     true,
            version:     paquete.version,
            versionBase: paquete.versionBase,
            fecha:       paquete.fecha,
            autor:       paquete.autor,
            changelog:   paquete.changelog || [],
            archivos:    info,
            checksum:    paquete.checksum,
        });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// POST /api/actualizacion/aplicar — aplica el paquete (con backup previo)
app.post('/api/actualizacion/aplicar', requireAuth, requireSuperAdmin, (req, res) => {
    try {
        const paquete = req.body;
        // Re-validar (no confiar solo en el preview)
        if (!paquete || paquete.app !== 'MYL-FACTURACION') {
            return res.status(400).json({ success: false, error: 'Paquete inválido.' });
        }
        if (!paquete.version || !Array.isArray(paquete.archivos) || paquete.archivos.length === 0) {
            return res.status(400).json({ success: false, error: 'Paquete malformado.' });
        }
        for (const archivo of paquete.archivos) {
            if (!archivo.ruta || !ARCHIVOS_PERMITIDOS_UPDATE.has(archivo.ruta) || archivo.ruta.includes('..')) {
                return res.status(400).json({ success: false, error: `Archivo no permitido: ${archivo.ruta}` });
            }
        }

        // 1. Crear backup de los archivos actuales que van a ser reemplazados
        const fechaBackup = new Date().toISOString().replace(/[:.]/g, '-');
        const rollbackDirName = `rollback-v${paquete.version}-${fechaBackup}`;
        const rollbackDir = path.join(actualizacionDir, rollbackDirName);
        fs.mkdirSync(rollbackDir, { recursive: true });

        for (const archivo of paquete.archivos) {
            const rutaActual = path.join(__dirname, archivo.ruta);
            if (fs.existsSync(rutaActual)) {
                const destDir = path.join(rollbackDir, path.dirname(archivo.ruta));
                fs.mkdirSync(destDir, { recursive: true });
                fs.copyFileSync(rutaActual, path.join(rollbackDir, archivo.ruta));
            }
        }

        // 2. Escribir los archivos nuevos
        for (const archivo of paquete.archivos) {
            const rutaDest = path.join(__dirname, archivo.ruta);
            fs.mkdirSync(path.dirname(rutaDest), { recursive: true });
            fs.writeFileSync(rutaDest, archivo.contenido, 'utf8');
        }

        // 3. Actualizar versión en package.json
        try {
            const pkgPath = path.join(__dirname, 'package.json');
            const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
            pkg.version = paquete.version;
            fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2), 'utf8');
        } catch(e) { /* no crítico */ }

        // 4. Registrar en historial
        const historial = leerHistorialAct();
        historial.unshift({
            id:          Date.now(),
            version:     paquete.version,
            versionBase: paquete.versionBase,
            fecha:       new Date().toISOString(),
            autor:       paquete.autor || 'dev',
            changelog:   paquete.changelog || [],
            archivos:    paquete.archivos.map(a => a.ruta),
            aplicadoPor: req.usuarioLogueado,
            rollbackDir: rollbackDirName,
        });
        // Mantener máximo 50 entradas en historial
        if (historial.length > 50) historial.splice(50);
        guardarHistorialAct(historial);

        registrarEvento(req.usuarioLogueado, 'ACTUALIZACION_APLICADA',
            `Actualización v${paquete.version} aplicada. ${paquete.archivos.length} archivos actualizados.`);

        res.json({ success: true, version: paquete.version, archivos: paquete.archivos.length });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// POST /api/actualizacion/reiniciar — reinicia el proceso Node (el servicio Windows lo relanza)
app.post('/api/actualizacion/reiniciar', requireAuth, requireSuperAdmin, (req, res) => {
    registrarEvento(req.usuarioLogueado, 'REINICIO_MANUAL', 'Reinicio manual del servidor desde panel de actualizaciones.');
    res.json({ success: true, mensaje: 'Reiniciando servidor en 1 segundo...' });
    setTimeout(() => process.exit(0), 1000);
});

process.on('SIGINT', () => cerrarServidor('SIGINT'));
process.on('SIGTERM', () => cerrarServidor('SIGTERM'));