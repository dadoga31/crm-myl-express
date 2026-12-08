// ══════════════════════════════════════════════════════════════
//  AVISO DE ENTORNO — en cualquier entorno que no sea producción
//  se muestra una franja fija y el título lleva el prefijo [DESARROLLO]
// ══════════════════════════════════════════════════════════════
(function mostrarAvisoEntorno() {
    fetch('/api/entorno')
        .then(r => (r.ok ? r.json() : null))
        .then(info => {
            if (!info || !info.entorno || info.entorno === 'produccion') return;
            const nombre = String(info.entorno).toUpperCase();
            document.title = `[${nombre}] ${document.title}`;
            const franja = document.createElement('div');
            franja.id = 'aviso-entorno';
            franja.textContent = `ENTORNO DE ${nombre} · Los cambios hechos aquí NO afectan a producción`;
            franja.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;' +
                'background:#f59e0b;color:#1f2937;font:700 12px/26px system-ui,sans-serif;' +
                'text-align:center;letter-spacing:.05em;pointer-events:none;box-shadow:0 -2px 8px rgba(0,0,0,.15)';
            document.body.appendChild(franja);
        })
        .catch(() => { /* sin aviso si el servidor no responde */ });
})();

// ══════════════════════════════════════════════════════════════
//  MOTION SYSTEM — Toasts · Ripple · Count-up · Stagger
// ══════════════════════════════════════════════════════════════

// ── Toast notifications ──────────────────────────────────────
const TOAST_ICONS = { success:'fa-circle-check', error:'fa-circle-xmark', info:'fa-circle-info', warning:'fa-triangle-exclamation' };
function showToast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('myl-toasts');
    if (!container) return;
    const t = document.createElement('div');
    t.className = `myl-toast myl-toast--${type}`;
    t.innerHTML = `<i class="fa-solid ${escaparHTML(TOAST_ICONS[type]||TOAST_ICONS.info)}" style="flex-shrink:0;font-size:14px"></i><span style="flex:1;line-height:1.4">${escaparHTML(message)}</span><button class="myl-toast-close" onclick="this.closest('.myl-toast').remove()" aria-label="Cerrar">✕</button>`;
    container.appendChild(t);
    setTimeout(() => {
        t.classList.add('myl-toast--out');
        setTimeout(() => t.remove(), 350);
    }, duration);
}

// ── Ripple en botones ────────────────────────────────────────
function addRippleTo(btn) {
    if (btn._hasRipple) return;
    btn._hasRipple = true;
    btn.style.position = 'relative';
    btn.style.overflow = 'hidden';
    btn.addEventListener('click', function(e) {
        const d = Math.max(this.clientWidth, this.clientHeight);
        const rect = this.getBoundingClientRect();
        const span = document.createElement('span');
        span.className = 'myl-ripple-span';
        span.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX-rect.left-d/2}px;top:${e.clientY-rect.top-d/2}px`;
        this.appendChild(span);
        setTimeout(() => span.remove(), 620);
    });
}
function attachRipples(selector) {
    document.querySelectorAll(selector).forEach(addRippleTo);
}

// ── Count-up animado para KPIs ───────────────────────────────
function animateCount(el, endStr, duration = 950) {
    const isEuro = endStr.includes('€');
    const end = parseFloat(endStr.replace('€',''));
    const isInt = !endStr.includes('.');
    const t0 = performance.now();
    function tick(now) {
        const p = Math.min((now - t0) / duration, 1);
        const ease = 1 - Math.pow(1 - p, 4); // easeOutQuart
        const cur = end * ease;
        el.textContent = isInt
            ? Math.round(cur) + (isEuro ? '€' : '')
            : cur.toFixed(2) + (isEuro ? '€' : '');
        if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

// ── Stagger de filas de tabla ────────────────────────────────
function staggerRows(tbodyOrSelector, delayMs = 25) {
    const tbody = typeof tbodyOrSelector === 'string'
        ? document.querySelector(tbodyOrSelector)
        : tbodyOrSelector;
    if (!tbody) return;
    const rows = [...tbody.querySelectorAll('tr')];
    if (!rows.length) return;
    // RENDIMIENTO: UN solo requestAnimationFrame para TODAS las filas.
    // Antes habia uno POR FILA: con 430 clientes eran 430 entregas del MutationObserver
    // de Tailwind, y cada entrega re-escanea el DOM entero -> coste O(n^2) (~3 s medidos).
    // Agrupando, el observer se entrega 2 veces en vez de 430.
    requestAnimationFrame(() => {
        for (const row of rows) {
            row.classList.remove('row-in');
            row.style.animationDelay = '';
        }
        void tbody.offsetWidth; // un unico reflow para reiniciar la animacion
        rows.forEach((row, i) => {
            // Tope del escalonado: sin el, con 430 filas la ultima quedaba INVISIBLE
            // 429 x 20 ms = 8,6 s, porque .row-in usa fill-mode "both" (opacity 0 durante el retardo).
            row.style.animationDelay = `${Math.min(i, 25) * delayMs}ms`;
            row.classList.add('row-in');
        });
    });
}

// ── Reiniciar animación de vista ─────────────────────────────
function triggerViewAnim(viewId) {
    const el = document.getElementById(`view-${viewId}`);
    if (!el) return;
    el.style.animation = 'none';
    void el.offsetWidth; // reflow
    el.style.animation = '';
    // también animar el título de la página
    const title = document.getElementById('page-title');
    if (title) { title.style.animation = 'none'; void title.offsetWidth; title.style.animation = ''; }
}

// ── Login Canvas — Red logística animada ─────────────────────
function initLoginCanvas() {
    const canvas  = document.getElementById('lx2-canvas');
    const overlay = document.getElementById('auth-overlay');
    if (!canvas || !overlay) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    let W, H, rafId = null, last = 0;
    let nodes = [], edges = [], packets = [];

    // Nodos distribuidos por todo el panel de marca (fx 0.05–0.95)
    const ND = [
        {fx:0.22,fy:0.28,r:5.2,hub:true },  // hub top-left
        {fx:0.72,fy:0.50,r:5.5,hub:true },  // hub center-right
        {fx:0.18,fy:0.76,r:4.8,hub:true },  // hub bottom-left
        {fx:0.07,fy:0.11,r:2.5,hub:false},  // top-far-left
        {fx:0.46,fy:0.13,r:2.8,hub:false},  // top-center
        {fx:0.85,fy:0.17,r:2.4,hub:false},  // top-right
        {fx:0.87,fy:0.40,r:2.6,hub:false},  // far-right
        {fx:0.63,fy:0.72,r:2.3,hub:false},  // bottom-center-right
        {fx:0.35,fy:0.88,r:2.0,hub:false},  // bottom-center
        {fx:0.06,fy:0.54,r:2.4,hub:false},  // left-middle
        {fx:0.14,fy:0.38,r:2.2,hub:false},  // upper-left
        {fx:0.54,fy:0.35,r:2.0,hub:false},  // center
        {fx:0.80,fy:0.84,r:1.8,hub:false},  // bottom-right
        {fx:0.40,fy:0.60,r:2.5,hub:false},  // center-left
    ];

    // Conexiones entre nodos (índices)
    const EC = [
        [0,4],[0,3],[0,10],[0,9],[4,1],[4,5],[1,5],[1,11],
        [1,13],[1,6],[13,7],[7,8],[8,2],[2,9],[9,10],
        [3,10],[5,6],[6,12],[7,2],[11,6],[13,2],[11,1]
    ];

    const COLS = [[251,191,36],[167,139,250],[226,232,240]]; // ámbar, violeta, blanco

    function buildScene() {
        const BW = W * 0.63;
        nodes = ND.map((d, i) => ({
            x: d.fx * BW, y: d.fy * H, r: d.r, hub: d.hub,
            phase: (i * 1.37) % 6.2832,
            ps: 0.00085 + (i % 5) * 0.00018
        }));
        edges = EC.map(([a, b]) => {
            const na = nodes[a], nb = nodes[b];
            const dx = nb.x - na.x, dy = nb.y - na.y;
            const k = ((a * 7 + b * 13) % 11 - 5) * 0.014;
            return { a, b, cx: (na.x+nb.x)/2 + dy*k, cy: (na.y+nb.y)/2 - dx*k };
        });
        packets = [];
        for (let i = 0; i < 8; i++) {
            packets.push({
                ei: (i * 3) % edges.length,
                t: i / 8,
                spd: 0.00018 + (i % 4) * 0.00007,
                dir: i % 2 === 0 ? 1 : -1,
                col: COLS[i % 3],
                trail: []
            });
        }
    }

    function bez(e, t) {
        const na = nodes[e.a], nb = nodes[e.b], mt = 1 - t;
        return {
            x: mt*mt*na.x + 2*mt*t*e.cx + t*t*nb.x,
            y: mt*mt*na.y + 2*mt*t*e.cy + t*t*nb.y
        };
    }

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        W = canvas.offsetWidth; H = canvas.offsetHeight;
        canvas.width = W*dpr; canvas.height = H*dpr;
        ctx.scale(dpr, dpr);
        buildScene();
    }

    function frame(ts) {
        rafId = requestAnimationFrame(frame);
        const dt = Math.min(ts - last, 50);
        last = ts;
        ctx.clearRect(0, 0, W, H);

        const BW = W * 0.63;

        // Fondo oscuro con tonos morados profundos
        const bg = ctx.createLinearGradient(0, 0, BW, H);
        bg.addColorStop(0,   '#0c0521');
        bg.addColorStop(0.4, '#100828');
        bg.addColorStop(0.75,'#0a061e');
        bg.addColorStop(1,   '#07041a');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, BW, H);

        // Degradado de transición hacia el panel de formulario
        const fe = ctx.createLinearGradient(BW - 80, 0, BW, 0);
        fe.addColorStop(0, 'rgba(10,6,30,1)'); fe.addColorStop(1, 'rgba(10,6,30,0)');
        ctx.fillStyle = fe; ctx.fillRect(BW - 80, 0, 80, H);

        // Blobs de luz ambiental morados
        const mn = Math.min(BW, H);
        const b1x = BW*(0.60+Math.sin(ts*0.00014)*0.09), b1y = H*(0.30+Math.cos(ts*0.00011)*0.09);
        const g1 = ctx.createRadialGradient(b1x,b1y,0,b1x,b1y,mn*0.50);
        g1.addColorStop(0,'rgba(109,40,217,0.26)'); g1.addColorStop(1,'rgba(109,40,217,0)');
        ctx.beginPath(); ctx.arc(b1x,b1y,mn*0.50,0,6.2832); ctx.fillStyle=g1; ctx.fill();

        const b2x = BW*(0.18+Math.sin(ts*0.00010+1.8)*0.07), b2y = H*(0.72+Math.cos(ts*0.00008+0.9)*0.07);
        const g2 = ctx.createRadialGradient(b2x,b2y,0,b2x,b2y,mn*0.38);
        g2.addColorStop(0,'rgba(124,58,237,0.20)'); g2.addColorStop(1,'rgba(124,58,237,0)');
        ctx.beginPath(); ctx.arc(b2x,b2y,mn*0.38,0,6.2832); ctx.fillStyle=g2; ctx.fill();

        const b3x = BW*(0.82+Math.sin(ts*0.00008+2.5)*0.06), b3y = H*(0.16+Math.cos(ts*0.00009+1.2)*0.06);
        const g3 = ctx.createRadialGradient(b3x,b3y,0,b3x,b3y,mn*0.30);
        g3.addColorStop(0,'rgba(167,139,250,0.14)'); g3.addColorStop(1,'rgba(167,139,250,0)');
        ctx.beginPath(); ctx.arc(b3x,b3y,mn*0.30,0,6.2832); ctx.fillStyle=g3; ctx.fill();

        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, BW+8, H); ctx.clip();

        // Aristas (curvas bezier)
        ctx.lineWidth = 0.8;
        for (const e of edges) {
            const na = nodes[e.a], nb = nodes[e.b];
            ctx.beginPath(); ctx.moveTo(na.x, na.y);
            ctx.quadraticCurveTo(e.cx, e.cy, nb.x, nb.y);
            ctx.strokeStyle = 'rgba(124,58,237,0.20)'; ctx.stroke();
        }

        // Paquetes en tránsito
        for (const p of packets) {
            p.t += p.spd * p.dir * dt;
            if (p.t > 1) { p.t = 1; p.dir = -1; }
            if (p.t < 0) { p.t = 0; p.dir =  1; }
            const {x, y} = bez(edges[p.ei], p.t);
            p.trail.push({x, y});
            if (p.trail.length > 12) p.trail.shift();
            const [r,g,b] = p.col;
            p.trail.forEach((pt, i) => {
                const a = (i/p.trail.length)*0.42;
                ctx.beginPath(); ctx.arc(pt.x,pt.y,1.3,0,6.2832);
                ctx.fillStyle=`rgba(${r},${g},${b},${a.toFixed(2)})`; ctx.fill();
            });
            const grd = ctx.createRadialGradient(x,y,0,x,y,10);
            grd.addColorStop(0,`rgba(${r},${g},${b},0.32)`); grd.addColorStop(1,`rgba(${r},${g},${b},0)`);
            ctx.beginPath(); ctx.arc(x,y,10,0,6.2832); ctx.fillStyle=grd; ctx.fill();
            ctx.beginPath(); ctx.arc(x,y,3,0,6.2832);
            ctx.fillStyle=`rgba(${r},${g},${b},0.92)`; ctx.fill();
        }

        // Nodos
        for (const n of nodes) {
            const pulse = Math.sin(ts*n.ps+n.phase);
            const hR = n.r*(n.hub?20:13);
            const halo = ctx.createRadialGradient(n.x,n.y,0,n.x,n.y,hR);
            halo.addColorStop(0,`rgba(99,102,241,${n.hub?0.13:0.07})`); halo.addColorStop(1,'rgba(99,102,241,0)');
            ctx.beginPath(); ctx.arc(n.x,n.y,hR,0,6.2832); ctx.fillStyle=halo; ctx.fill();
            ctx.beginPath(); ctx.arc(n.x,n.y,n.r*(1.7+pulse*0.35),0,6.2832);
            ctx.strokeStyle=`rgba(148,163,184,${(0.10+pulse*0.05).toFixed(2)})`; ctx.lineWidth=0.7; ctx.stroke();
            const cg = ctx.createRadialGradient(n.x-n.r*0.3,n.y-n.r*0.3,0,n.x,n.y,n.r);
            cg.addColorStop(0,n.hub?'rgba(255,255,255,0.97)':'rgba(226,232,240,0.88)');
            cg.addColorStop(1,n.hub?'rgba(148,163,184,0.65)':'rgba(100,116,139,0.42)');
            ctx.beginPath(); ctx.arc(n.x,n.y,n.r,0,6.2832); ctx.fillStyle=cg; ctx.fill();
        }

        ctx.restore();
    }

    const ro = new ResizeObserver(resize);

    function start() {
        if (rafId) return;
        resize();
        rafId = requestAnimationFrame(ts => { last = ts; frame(ts); });
        ro.observe(canvas.parentElement || document.body);
    }

    function stop() {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        try { ro.unobserve(canvas.parentElement || document.body); } catch(e) {}
    }

    new MutationObserver(() => {
        overlay.classList.contains('hidden') ? stop() : start();
    }).observe(overlay, { attributes: true, attributeFilter: ['class'] });

    if (!overlay.classList.contains('hidden')) start();
}

document.addEventListener('DOMContentLoaded', initLoginCanvas);

// ══════════════════════════════════════════════════════════════
// --- CONFIGURACIÓN INICIAL & DATOS ---
const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
const dateEl = document.getElementById('current-date');
if (dateEl) dateEl.innerText = new Date().toLocaleDateString('es-ES', options);

let authToken = localStorage.getItem('auth_token') || null;
const originalFetch = window.fetch;
window.fetch = async function(url, config = {}) {
    if (url.startsWith('/api/') && !url.includes('/login')) {
        config.headers = config.headers || {};
        if (authToken) {
            config.headers['Authorization'] = 'Bearer ' + authToken;
        }
    }
    const response = await originalFetch(url, config);
    // Si el servidor devuelve 401, la sesión ha expirado (ej: reinicio del servidor)
    // Redirigir al login automáticamente para evitar pérdida de datos
    if (response.status === 401 && url.startsWith('/api/') && !url.includes('/login') && !url.includes('/logout')) {
        authToken = null;
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_rol');
        localStorage.removeItem('auth_username');
        if (window.socket) window.socket.disconnect();
        // Mostrar login sin recargar la página para no perder datos en memoria
        document.getElementById('auth-overlay').style.opacity = '0';
        document.getElementById('auth-overlay').classList.remove('hidden');
        setTimeout(() => { document.getElementById('auth-overlay').style.opacity = '1'; }, 10);
        console.warn('[Sesión] Token inválido o sesión expirada. Redirigiendo al login.');
    }
    return response;
};

let clientes = [];
let facturas = [];
let presupuestos = [];
// true solo cuando la lista de presupuestos se ha cargado del servidor al menos una vez.
// Sin esto, tras recargar la página se podía guardar una lista vacía (+ el nuevo)
// y el servidor la aceptaba, borrando todos los presupuestos existentes.
let presupuestosCargados = false;
let clienteActualIndex = null;
let clienteActualId = null; // id estable del cliente abierto en la ficha (el índice puede cambiar al sincronizar)
let usuarioActualRol = localStorage.getItem('auth_rol') || null;
let usuarioActualUsername = localStorage.getItem('auth_username') || null;
let usuarioActualFoto = localStorage.getItem('auth_foto') || null;

// --- INACTIVIDAD (10 MINUTOS) ---
let inactividadTimer;
function resetInactividad() {
    clearTimeout(inactividadTimer);
    if(authToken) {
        inactividadTimer = setTimeout(async () => {
            // ── SEGURIDAD: invalidar sesión INMEDIATAMENTE, sin esperar confirmación ──
            // Si el usuario refresca la página en lugar de hacer clic en OK,
            // el token ya no existe ni en localStorage ni en el servidor.
            const tokenAInvalidar = authToken;

            // 1. Limpiar estado local al instante
            authToken = null;
            localStorage.removeItem('auth_token');
            localStorage.removeItem('auth_rol');
            localStorage.removeItem('auth_username');
            localStorage.removeItem('auth_foto');
            clearTimeout(inactividadTimer);
            if (window.socket) window.socket.disconnect();

            // 2. Invalidar en el servidor (fire-and-forget)
            try {
                await fetch('/api/logout', {
                    method: 'POST',
                    headers: { 'Authorization': 'Bearer ' + tokenAInvalidar }
                });
            } catch(e) { /* sin conexión: no importa, el token ya no está en cliente */ }

            // 3. Mostrar el overlay de login de inmediato
            const overlay = document.getElementById('auth-overlay');
            if(overlay) {
                overlay.style.opacity = '0';
                overlay.classList.remove('hidden');
                setTimeout(() => { overlay.style.opacity = '1'; }, 10);
            }

            // 4. Informar al usuario (solo informativo, la sesión ya está cerrada)
            Swal.fire({
                title: 'Sesión Expirada',
                text: 'Se ha cerrado tu sesión por inactividad. Vuelve a iniciar sesión.',
                icon: 'warning',
                confirmButtonColor: '#7c3ae3',
                confirmButtonText: 'Entendido'
            });
        }, 600000); // 10 minutos
    }
}
document.addEventListener('mousemove', resetInactividad);
document.addEventListener('keypress', resetInactividad);
document.addEventListener('click', resetInactividad);
document.addEventListener('scroll', resetInactividad);


async function procesarLogin() {
    const username = document.getElementById('login-username').value;
    const pass = document.getElementById('login-pass').value;
    const errorEl = document.getElementById('login-error');
    
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password: pass })
        });
        const data = await response.json();
        
        if (data.success) {
            authToken = data.token;
            usuarioActualRol = data.rol;
            usuarioActualUsername = data.username;
            usuarioActualFoto = data.foto || null;
            prfMustChange = data.mustChangePassword === true;

            localStorage.setItem('auth_token', authToken);
            localStorage.setItem('auth_rol', usuarioActualRol);
            localStorage.setItem('auth_username', usuarioActualUsername);
            if (usuarioActualFoto) localStorage.setItem('auth_foto', usuarioActualFoto);

            const dropUser = document.getElementById('dropdown-username');
            const dropRole = document.getElementById('dropdown-role');
            if (dropUser) dropUser.innerText = data.username;
            if (dropRole) dropRole.innerText = data.rol;
            actualizarAvatarIndex();

            resetInactividad();

            errorEl.classList.add('hidden');
            document.getElementById('auth-overlay').style.opacity = '0';
            // RENDIMIENTO: se elimino un setTimeout de 500 ms que no esperaba a nada
            // (el overlay no tiene transicion de opacity). Todo va EN LINEA a proposito,
            // para no abrir una carrera con el interceptor de 401 que reabre el login.
            document.getElementById('auth-overlay').classList.add('hidden');
            aplicarRestriccionesRol();
            if (prfMustChange) {
                // Contraseña pendiente de cambiar: el servidor no entrega datos hasta que
                // se cambie, así que solo se abre el perfil. Los datos se cargan después.
                navigate('perfil');
            } else {
                inicializarApp();
                conectarTiempoReal();
            }
        } else {
            errorEl.innerText = data.error || 'Credenciales incorrectas';
            errorEl.classList.remove('hidden');
        }
    } catch(err) {
        errorEl.innerText = 'Error de conexión con el servidor.';
        errorEl.classList.remove('hidden');
    }
}

function aplicarRestriccionesRol() {
    const btnBackups = document.getElementById('nav-backups');
    const btnUsr = document.getElementById('nav-usuarios');
    const btnEvt = document.getElementById('nav-eventos');
    const btnAct = document.getElementById('nav-actualizaciones');
    const seccionLogistica = document.getElementById('nav-seccion-logistica');
    const separadorLogistica = seccionLogistica ? seccionLogistica.previousElementSibling : null;

    const esSuperadmin = usuarioActualRol === 'superadmin';
    const esAdmin = usuarioActualRol === 'admin' || esSuperadmin;
    const esUser = usuarioActualRol === 'user';

    // Sección de logística: visible para todos los roles (user, admin, superadmin)
    if (seccionLogistica) {
        seccionLogistica.style.display = '';
        if (separadorLogistica && separadorLogistica.classList.contains('border-t')) {
            separadorLogistica.style.display = '';
        }
    }

    // Secciones de administración: SOLO visibles para admin y superadmin
    // El usuario regular (user) no puede acceder a Copias de Seguridad,
    // Gestión de Usuarios ni Registro de Eventos
    if (esUser) {
        if (btnBackups) btnBackups.style.display = 'none';
        if (btnUsr)     btnUsr.style.display     = 'none';
        if (btnEvt)     btnEvt.style.display     = 'none';
        if (btnAct)     btnAct.style.display     = 'none';
    } else {
        // admin y superadmin ven backups, usuarios y eventos
        if (btnBackups) btnBackups.style.display = 'flex';
        if (btnUsr)     btnUsr.style.display     = 'flex';
        if (btnEvt)     btnEvt.style.display     = 'flex';
        // Actualizaciones: SOLO superadmin
        if (btnAct)     btnAct.style.display     = esSuperadmin ? 'flex' : 'none';
    }

    // Actualizar etiqueta del rol en el dropdown
    const dropRole = document.getElementById('dropdown-role');
    if (dropRole) {
        const labels = {
            'superadmin': '🔑 Super Admin',
            'admin': 'Administrador',
            'user': 'Usuario'
        };
        dropRole.innerText = labels[usuarioActualRol] || usuarioActualRol;
    }
}


// Cargar datos reales desde el disco duro al iniciar
async function inicializarApp() {
    try {
        const response = await fetch('/api/datos');
        if (!response.ok) {
            // Si el servidor devuelve error, el interceptor de fetch ya habrá manejado el 401
            console.warn('[App] No se pudieron cargar los datos:', response.status);
            return;
        }
        const data = await response.json();
        clientes = data.clientes || [];
        facturas = data.facturas || [];
        migrarFechasAISO(facturas); // Migrar fechas antiguas d/m/aaaa → ISO
        datosVersion = data.version ?? datosVersion; // Versión para control de concurrencia
        datosYaCargados = true; // ✅ Datos cargados, ya es seguro guardar

        // Cargar presupuestos desde el servidor
        await cargarPresupuestosDelServidor();
        
        // Exponer clientes al módulo de logística
        window.appClientes = clientes;
        window.authToken = authToken;
        window.socket = socket;

        // Exponer el usuario actual al módulo de logística
        // (se actualiza aquí para que esté disponible desde el primer acceso)
        window.currentAppUser = {
            username:  usuarioActualUsername || 'usuario',
            role:      (usuarioActualRol === 'superadmin' || usuarioActualRol === 'admin') ? 'admin' : 'operario',
            firstname: usuarioActualUsername || 'Usuario',
            lastname:  '',
            active:    true
        };

        if (typeof window.sincronizarClientes === 'function') {
            window.sincronizarClientes();
        }
        
        actualizarTablas();
        actualizarDashboard();
        agregarLinea(); // Iniciar factura con una línea vacía

        // Ripple en todos los botones primarios
        setTimeout(() => {
            attachRipples('button.bg-purple-600, button.bg-purple-700, button.al-btn, .auth-submit-btn, button[onclick*="procesarLogin"]');
        }, 400);

    } catch (error) {
        console.error("Error cargando la base de datos:", error);
        Swal.fire({
            icon: 'error',
            title: 'Fallo de Conexión',
            text: 'No se pudo conectar con el servidor de base de datos local.',
            confirmButtonColor: '#7c3ae3'
        });
    }
}

// Sincronización en tiempo real con WebSockets.
// El servidor solo acepta la conexión con una sesión válida: el token se envía en
// cada intento de conexión y no se conecta hasta haber iniciado sesión.
const socket = window.io ? io({ autoConnect: false, auth: (cb) => cb({ token: authToken }) }) : null;
window.socket = socket; // logística registra sus avisos al cargar (antes no llegaba a verlo)
function conectarTiempoReal() {
    if (socket && authToken && !socket.connected) socket.connect();
}

if (socket) {
    socket.on('datosActualizados', () => {
        if (authToken) {
            sincronizarEnSegundoPlano();
        }
    });
}

// Devuelve true si se recargaron los datos; false si falló (y entonces NO toca lo que hay en memoria)
async function sincronizarEnSegundoPlano() {
    try {
        const response = await fetch('/api/datos');
        if (!response.ok) {
            // 401 u otro error: no vaciar clientes/facturas en memoria con la respuesta de error
            console.warn('[Sync] No se pudieron recargar los datos:', response.status);
            return false;
        }
        const data = await response.json();
        clientes = data.clientes || [];
        facturas = data.facturas || [];
        migrarFechasAISO(facturas); // Migrar fechas antiguas d/m/aaaa → ISO
        datosVersion = data.version ?? datosVersion; // Mantener la versión sincronizada
        datosYaCargados = true;

        actualizarTablas();
        actualizarDashboard();

        actualizarNumeroPrevisto();
        
        const viFac = document.getElementById('view-facturas');
        if (viFac && viFac.classList.contains('active')) {
            renderTablaFacturas();
        }

        // Refrescar presupuestos en segundo plano (sin limpiar si falla)
        cargarPresupuestosDelServidor().then(() => {
            const viPres = document.getElementById('view-presupuestos');
            if (viPres && viPres.classList.contains('active')) renderTablaPresupuestos();
        });

        const viCli = document.getElementById('view-ficha-cliente');
        if (viCli && viCli.classList.contains('active') && clienteActualId) {
            // Actualizamos silenciosamente los datos de cliente si está en pantalla
            const idx = clientes.findIndex(c => c.id === clienteActualId);
            if (idx !== -1) verCliente(idx);
        }
        return true;
    } catch (e) {
        console.error("Error en sincronización silenciosa:", e);
        return false;
    }
}

// Flag que indica si los datos ya fueron cargados desde el servidor
let datosYaCargados = false;
// Versión de los datos cargados (control de concurrencia: evita pisar cambios de otro usuario)
let datosVersion = null;

// ─── NUMERACIÓN E IMPORTES ────────────────────────────────────────────────────
// El número definitivo lo asigna el servidor al emitir (facturacion.js). Series:
// INV para las facturas y R para las rectificativas. Las facturas antiguas no
// guardan `numSerie`: su número es INV- + id con 3 cifras, como se imprimieron.
function numeroVisible(f) {
    return f?.numSerie || `INV-${String(f?.id ?? 0).padStart(3, '0')}`;
}
function esRectificativa(f) {
    return f?.tipo === 'rectificativa' || f?.serie === 'R';
}
// Número que recibirá la próxima factura de la serie (solo orientativo)
function numeroPrevisto(serie = 'INV') {
    const n = facturas
        .filter(f => (f.serie || 'INV') === serie)
        .reduce((max, f) => Math.max(max, Number(f.numero ?? f.id) || 0), 0) + 1;
    return (serie === 'R' ? 'R-' : 'INV-') + String(n).padStart(3, '0');
}
// Id de la factura que se está rectificando (null = factura normal)
let rectificandoFacturaId = null;
function actualizarNumeroPrevisto() {
    const el = document.getElementById('next-invoice-id');
    if (el) el.innerText = numeroPrevisto(rectificandoFacturaId !== null ? 'R' : 'INV');
}
// Mismo cálculo que el servidor: céntimos enteros, medio céntimo hacia arriba,
// total = base + cuota. Así lo que se ve antes de emitir es lo que se emite.
function aCentimos(x) {
    const n = Number(x) || 0;
    const abs = Math.round(Number((Math.abs(n) * 100).toPrecision(15)));
    return n < 0 && abs !== 0 ? -abs : abs;
}
function calcularImportesFactura(importes, ivaPorcentaje) {
    const baseC = importes.reduce((s, x) => s + aCentimos(x), 0);
    const cuotaBruta = baseC * ivaPorcentaje / 100;
    const cuotaAbs = Math.round(Number(Math.abs(cuotaBruta).toPrecision(15)));
    const cuotaC = cuotaBruta < 0 && cuotaAbs !== 0 ? -cuotaAbs : cuotaAbs;
    return { subtotal: baseC / 100, iva: cuotaC / 100, total: (baseC + cuotaC) / 100 };
}
// El cliente de una factura: por id y, en las antiguas (sin id), por NIF
function facturaEsDeCliente(f, cli) {
    return !!cli && ((f.cliente?.id && f.cliente.id === cli.id) || (!!cli.nif && f.cliente?.nif === cli.nif));
}
// Id estable de cliente. crypto.randomUUID no existe por http en red local, así que
// se usa getRandomValues (sí disponible) para generar 16 caracteres hex.
function generarIdCliente() {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return 'cli-' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
window.generarIdCliente = generarIdCliente;
// Logística lee siempre la lista de clientes viva (antes se quedaba con una copia vieja tras sincronizar)
Object.defineProperty(window, 'appClientes', {
    configurable: true,
    get: () => clientes,
    set: () => { /* compatibilidad: la lista real siempre es `clientes` */ }
});

// ─── GUARDADO DE CLIENTES ─────────────────────────────────────────────────────
// Envía los clientes al servidor. Devuelve { ok, conflicto, error }.
// Las facturas no se envían: solo las crea el servidor (emitirEnServidor) y,
// una vez emitidas, no se modifican.
async function enviarDatosAlServidor() {
    let response;
    try {
        response = await fetch('/api/datos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clientes, baseVersion: datosVersion })
        });
    } catch (e) {
        return { ok: false, error: 'No se pudo conectar con el servidor. Comprueba la red e inténtalo de nuevo.' };
    }
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
        if (data.version) datosVersion = data.version;
        // El servidor devuelve los datos completos (clientes con su id)
        if (Array.isArray(data.facturas)) facturas = data.facturas;
        if (Array.isArray(data.clientes)) clientes = data.clientes;
        return { ok: true };
    }
    if (response.status === 401) {
        return { ok: false, error: 'La sesión ha caducado. Vuelve a iniciar sesión y repite la operación.' };
    }
    if (response.status === 409 && data.conflicto) {
        return { ok: false, conflicto: true, error: data.error };
    }
    return { ok: false, error: data.error || `El servidor rechazó el guardado (error ${response.status}).` };
}

// Aplica un cambio sobre clientes/facturas en memoria y lo guarda en el servidor.
//  · `aplicarCambio` modifica los arrays y puede devolver un valor (p. ej. la factura creada).
//    Si lanza un Error, se cancela todo y su mensaje se devuelve como error.
//  · Si otro usuario guardó antes (conflicto), se recargan los datos y se vuelve a
//    aplicar el cambio sobre los datos frescos (hasta 3 intentos). Así una factura
//    nueva nunca se pierde y su número se recalcula sobre la lista real.
//  · Si no se puede guardar, el cambio se deshace en memoria y se devuelve
//    { ok: false, error } para que la pantalla avise y conserve el formulario.
// Los guardados se ejecutan en cola, uno detrás de otro, para no pisarse entre sí.
let colaGuardado = Promise.resolve();
function guardarCambio(aplicarCambio) {
    const tarea = colaGuardado.then(() => ejecutarGuardado(aplicarCambio));
    colaGuardado = tarea.catch(() => {});
    return tarea;
}
async function ejecutarGuardado(aplicarCambio) {
    // Nunca enviar datos sin sesión, ni antes de haberlos cargado del servidor
    // (los arrays vacíos sobreescribirían y borrarían todo).
    if (!authToken) return { ok: false, error: 'No hay sesión activa. Vuelve a iniciar sesión.' };
    if (!datosYaCargados && !(await sincronizarEnSegundoPlano())) {
        return { ok: false, error: 'Todavía no se han cargado los datos del servidor. Inténtalo de nuevo en unos segundos.' };
    }
    const MAX_INTENTOS = 3;
    for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
        const copia = { clientes: structuredClone(clientes), facturas: structuredClone(facturas) };
        let resultado;
        try {
            resultado = aplicarCambio ? aplicarCambio() : undefined;
        } catch (e) {
            clientes = copia.clientes; facturas = copia.facturas;
            return { ok: false, error: e.message };
        }
        const r = await enviarDatosAlServidor();
        if (r.ok) {
            actualizarTablas();
            return { ok: true, resultado };
        }
        // No se guardó: deshacer el cambio en memoria
        clientes = copia.clientes; facturas = copia.facturas;
        if (r.conflicto && intento < MAX_INTENTOS && await sincronizarEnSegundoPlano()) {
            console.warn(`[Guardado] Otro usuario guardó antes. Reintentando sobre datos actualizados (${intento}/${MAX_INTENTOS - 1})…`);
            continue;
        }
        actualizarTablas();
        return { ok: false, error: r.error || 'No se pudo guardar.' };
    }
}

// Aviso estándar cuando un guardado falla
function avisarErrorGuardado(titulo, error) {
    return Swal.fire({
        icon: 'error',
        title: titulo || 'No se ha guardado',
        html: `${escaparHTML(error || 'Error desconocido.')}<br><br><span style="font-size:13px;color:#64748b">Los cambios NO se han guardado. Puedes volver a intentarlo.</span>`,
        confirmButtonColor: '#7c3ae3'
    });
}
// Valor para pasar como argumento dentro de un atributo onclick="…": JSON (comillas y
// barras escapadas) y después escapado para HTML. El navegador lo decodifica antes de ejecutarlo.
function jsAttr(v) {
    return escaparHTML(JSON.stringify(String(v ?? '')));
}
function escaparHTML(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// Compatibilidad: guardar sin cambio previo
async function guardarDatosEnDisco() {
    const r = await guardarCambio(null);
    if (!r.ok) console.warn('[Guardado] No se pudo guardar:', r.error);
    return r;
}
window.guardarGlobal = guardarDatosEnDisco;

// Emite una factura o rectificativa en el servidor, que la numera, calcula y sella.
// Va en la misma cola que los guardados para no cruzarse con ellos.
// Devuelve { ok, factura } o { ok: false, error }.
function emitirEnServidor(ruta, cuerpo) {
    const tarea = colaGuardado.then(async () => {
        if (!authToken) return { ok: false, error: 'No hay sesión activa. Vuelve a iniciar sesión.' };
        let response;
        try {
            response = await fetch(ruta, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(cuerpo)
            });
        } catch (e) {
            return { ok: false, error: 'No se pudo conectar con el servidor. Antes de repetir, comprueba en la lista de facturas que no se haya emitido.' };
        }
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
            return { ok: false, error: data.error || `El servidor rechazó la factura (error ${response.status}).` };
        }
        // El servidor devuelve la lista completa ya actualizada
        if (Array.isArray(data.facturas)) facturas = data.facturas;
        if (Array.isArray(data.clientes)) clientes = data.clientes;
        if (data.version) datosVersion = data.version;
        datosYaCargados = true;
        actualizarTablas();
        return { ok: true, factura: data.factura };
    });
    colaGuardado = tarea.catch(() => {});
    return tarea;
}

// API de clientes para el módulo de logística (mismo guardado seguro que facturación)
window.crearClienteApp = async function (datos) {
    const cliente = { ...datos, id: datos.id || generarIdCliente() };
    const r = await guardarCambio(() => { clientes.push(cliente); });
    return { ...r, cliente };
};
window.actualizarClienteApp = async function (id, datos) {
    if (!id || String(id).startsWith('fac-')) {
        return { ok: false, error: 'Este cliente todavía no tiene identificador: hay que reiniciar el servidor para completar la actualización.' };
    }
    return guardarCambio(() => {
        const idx = clientes.findIndex(c => c.id === id);
        if (idx === -1) throw new Error('Este cliente ya no existe (puede que otro usuario lo haya borrado).');
        clientes[idx] = { ...clientes[idx], ...datos, id };
    });
};

// --- NAVEGACIÓN ---
function navigate(viewId, btnElement) {
    // Si hay cambio de contraseña forzado, solo se permite ir a perfil
    if (prfMustChange && viewId !== 'perfil') {
        Swal.fire({
            title: 'Contraseña requerida',
            text: 'Por seguridad debes establecer tu contraseña personal antes de continuar.',
            icon: 'warning',
            confirmButtonColor: '#7c3ae3',
            confirmButtonText: 'Ir a Mi Perfil'
        }).then(() => navigate('perfil'));
        return;
    }

    // Vistas restringidas: solo accesibles para admin y superadmin
    const vistasSoloAdmin = ['backups', 'usuarios', 'eventos', 'actualizaciones'];
    if (vistasSoloAdmin.includes(viewId) && usuarioActualRol === 'user') {
        Swal.fire({
            title: 'Acceso Denegado',
            text: 'Tu rol no tiene permisos para acceder a esta sección.',
            icon: 'error',
            confirmButtonColor: '#7c3ae3'
        });
        return;
    }


    document.querySelectorAll('.section-view').forEach(el => {
        el.classList.remove('active');
        el.classList.add('hidden');
    });
    
    document.querySelectorAll('.nav-btn').forEach(el => {
        el.classList.remove('bg-purple-600', 'text-white', 'shadow-lg', 'shadow-purple-900/20', 'active');
        el.classList.add('text-slate-500', 'hover:bg-slate-100', 'dark:hover:bg-slate-800', 'hover:text-slate-900', 'dark:text-slate-400', 'dark:hover:text-white');
    });

    const target = document.getElementById(`view-${viewId}`);
    if (target) {
        target.classList.remove('hidden');
        target.classList.add('active');
        triggerViewAnim(viewId);
    }

    if (btnElement) {
        btnElement.classList.add('bg-purple-600', 'text-white', 'shadow-lg', 'shadow-purple-900/20', 'active');
        btnElement.classList.remove('text-slate-500', 'hover:bg-slate-100', 'dark:hover:bg-slate-800', 'dark:text-slate-400', 'hover:text-slate-900', 'dark:hover:text-white');
    }

    const titles = {
        'dashboard': 'Panel de Control General',
        'clientes': 'Directorio de Clientes',
        'nuevo-cliente': 'Nuevo Cliente',
        'facturas': 'Gestión de Facturas',
        'presupuestos': 'Presupuestos',
        'nuevo-presupuesto': 'Nuevo Presupuesto',
        'nueva-factura': 'Emisión de Factura',
        'ficha-cliente': 'Ficha de Cliente',
        'backups': 'Copias de Seguridad',
        'usuarios': 'Gestión de Usuarios',
        'eventos': 'Registro de Actividad',
        'logistica': 'Módulo de Logística',
        'perfil': 'Mi Perfil',
        'actualizaciones': 'Actualizaciones del Sistema'
    };
    document.getElementById('page-title').innerText = titles[viewId] || 'MYL Express';

    if (viewId === 'dashboard') actualizarDashboard();
    if (viewId === 'facturas') renderTablaFacturas();
    if (viewId === 'presupuestos') cargarPresupuestosDelServidor().then(renderTablaPresupuestos);
    if (viewId === 'backups') cargarBackups();
    if (viewId === 'usuarios') cargarUsuarios();
    if (viewId === 'eventos') cargarEventos();
    if (viewId === 'perfil') initPerfilSection();
    if (viewId === 'actualizaciones') actCargarHistorial();
    if (viewId === 'nueva-factura') {
        // Entrar por el menú o por «Crear factura» abre siempre una factura normal
        if (rectificandoFacturaId !== null) limpiarFormularioFactura();
        renderSelectClientes();
        actualizarNumeroPrevisto();
    }
    if (viewId === 'nuevo-presupuesto') {
        renderSelectClientesPresupuesto();
        document.getElementById('next-presupuesto-id').innerText = `PRES-${String(presupuestos.length + 1).padStart(3, '0')}`;
        if (document.getElementById('lineas-presupuesto').children.length === 0) agregarLineaPresupuesto();
    }
    // Inicializar módulo de logística al navegar por primera vez
    if (viewId === 'logistica' && window.LI) {
        window.appClientes = clientes;
        window.authToken = authToken;
        window.socket = socket;
        window.LI.init().catch(e => console.error('[LI] Error init:', e));
    }
}

// --- NAVEGACIÓN LOGÍSTICA (desde el sidebar principal) ---
// Subvista de logística actualmente activa
let _liCurrentView = null;

function navegarLogistica(subview, btnElement) {

    // 1. Activar la sección de logística en el layout principal
    document.querySelectorAll('.section-view').forEach(el => {
        el.classList.remove('active');
        el.classList.add('hidden');
    });
    const liSection = document.getElementById('view-logistica');
    if (liSection) {
        liSection.classList.remove('hidden');
        liSection.classList.add('active');
    }

    // 2. Quitar el resaltado de todos los nav-btn
    document.querySelectorAll('.nav-btn').forEach(el => {
        el.classList.remove('bg-purple-600', 'text-white', 'shadow-lg', 'shadow-purple-900/20', 'active');
        el.classList.add('text-slate-500', 'hover:bg-slate-100', 'dark:hover:bg-slate-800', 'hover:text-slate-900', 'dark:text-slate-400', 'dark:hover:text-white');
    });

    // 3. Resaltar el botón activo del sidebar principal
    if (btnElement) {
        btnElement.classList.add('bg-purple-600', 'text-white', 'shadow-lg', 'shadow-purple-900/20', 'active');
        btnElement.classList.remove('text-slate-500', 'hover:bg-slate-100', 'dark:hover:bg-slate-800', 'dark:text-slate-400', 'hover:text-slate-900', 'dark:hover:text-white');
    }

    // 4. Actualizar el título de la cabecera
    const liTitles = {
        'shipments': 'Envíos — Logística',
        'storage':   'Almacén de Palets',
        'partners':  'Colaboradoras',
        'labels':    'Documentos y Etiquetas',
    };
    const pageTitle = document.getElementById('page-title');
    if (pageTitle) pageTitle.innerText = liTitles[subview] || 'Logística';

    // 5. Sincronizar el usuario autenticado para el módulo de logística
    //    superadmin se mapea a 'admin' en el módulo de logística
    window.currentAppUser = {
        username: usuarioActualUsername || 'superadmin',
        role: (usuarioActualRol === 'superadmin' || usuarioActualRol === 'admin') ? 'admin' : (usuarioActualRol === 'user' ? 'operario' : 'consulta'),
        firstname: usuarioActualUsername || 'SuperAdmin',
        lastname: '',
        active: true
    };

    // 6. Inicializar el módulo de logística si es la primera vez
    const initAndShow = () => {
        _liCurrentView = subview;
        syncDarkToLogistica(); // Propagar tema oscuro/claro al módulo de logística
        if (typeof showView === 'function') {
            showView(subview);
        }
        sincronizarBadgesLogistica();
    };

    if (window.LI) {
        window.appClientes = clientes;
        window.authToken = authToken;
        window.socket = socket;
        window.LI.init()
            .then(initAndShow)
            .catch(e => { console.error('[LI] Error init:', e); initAndShow(); });
    } else {
        // LI no disponible todavía, llamar directamente si showView existe
        initAndShow();
    }
}

// Sincroniza los badges del sidebar principal con los contadores del módulo de logística
function sincronizarBadgesLogistica() {
    try {
        const nbShip = document.getElementById('nb-shipments');
        const nbStor = document.getElementById('nb-storage');
        const nbPart = document.getElementById('nb-partners');

        const badgeEnvios = document.getElementById('nav-badge-envios');
        const badgeAlmacen = document.getElementById('nav-badge-almacen');
        const badgeColab = document.getElementById('nav-badge-colaboradoras');

        if (badgeEnvios && nbShip) badgeEnvios.textContent = nbShip.textContent;
        if (badgeAlmacen && nbStor) badgeAlmacen.textContent = nbStor.textContent;
        if (badgeColab && nbPart) badgeColab.textContent = nbPart.textContent;
    } catch(e) {}
}

// --- GESTIÓN DE CLIENTES ---
// Ahora abre la vista inline en vez del modal flotante
function abrirModalCliente() { navigate('nuevo-cliente'); }
function cerrarModalCliente() { navigate('clientes'); }

// Cambio dinámico de etiquetas según tipo de cliente
const setupLabels = (prefix) => {
    const selector = document.getElementById(`${prefix}cli-tipo`);
    if (!selector) return;
    
    selector.addEventListener('change', (e) => {
        const isEmpresa = e.target.value === 'Empresa';
        document.getElementById(`${prefix}label-nombre`).innerText = isEmpresa ? 'Empresa / Razón Social' : 'Nombre y Apellidos';
        document.getElementById(`${prefix}label-nif`).innerText = isEmpresa ? 'CIF' : 'DNI / NIE / Pasaporte';
    });
};
setupLabels(''); // Para el modal de nuevo cliente
setupLabels('edit-'); // Para la ficha de edición

// Guardar Nuevo Cliente
document.getElementById('form-cliente').addEventListener('submit', async function(e) {
    e.preventDefault();
    const nuevoCliente = {
        id:     generarIdCliente(),
        tipo:   document.getElementById('cli-tipo').value,
        nombre: document.getElementById('cli-nombre').value,
        nif:    document.getElementById('cli-nif').value,
        pago:   document.getElementById('cli-pago').value,
        email:  document.getElementById('cli-email').value,
        tlf:    document.getElementById('cli-tlf').value,
        dir:    document.getElementById('cli-dir').value,
        cp:     document.getElementById('cli-cp').value,
        pob:    document.getElementById('cli-pob').value,
        prov:   (document.getElementById('cli-prov-nuevo') || {}).value || 'Sin especificar'
    };

    const r = await guardarCambio(() => { clientes.push(nuevoCliente); });
    if (!r.ok) return avisarErrorGuardado('No se ha registrado el cliente', r.error);
    this.reset();
    // Volver al listado y mostrar toast en vez de Swal
    navigate('clientes');
    showToast(`Cliente "${nuevoCliente.nombre}" registrado correctamente`, 'success');
});

// Guardar Cambios en Cliente Existente
document.getElementById('form-editar-cliente').addEventListener('submit', async function(e) {
    e.preventDefault();
    if (clienteActualIndex === null) return;
    if (!clienteActualId) return avisarClienteSinId();
    const idCliente = clienteActualId;

    const datosModificados = {
        tipo: document.getElementById('edit-cli-tipo').value,
        nombre: document.getElementById('edit-cli-nombre').value,
        nif: document.getElementById('edit-cli-nif').value,
        pago: document.getElementById('edit-cli-pago').value,
        email: document.getElementById('edit-cli-email').value,
        tlf: document.getElementById('edit-cli-tlf').value,
        dir: document.getElementById('edit-cli-dir').value,
        cp: document.getElementById('edit-cli-cp').value,
        pob: document.getElementById('edit-cli-pob').value
    };

    const r = await guardarCambio(() => {
        const idx = clientes.findIndex(c => c.id === idCliente);
        if (idx === -1) throw new Error('Este cliente ya no existe (puede que otro usuario lo haya borrado).');
        // Conservar id y campos que este formulario no edita (p. ej. provincia).
        // Las facturas ya emitidas NO cambian: conservan los datos del cliente
        // que tenían al emitirse. Para corregirlos, se emite una rectificativa.
        clientes[idx] = { ...clientes[idx], ...datosModificados };
    });
    if (!r.ok) return avisarErrorGuardado('No se han guardado los cambios del cliente', r.error);

    const idxActual = clientes.findIndex(c => c.id === idCliente);
    if (idxActual !== -1) verCliente(idxActual); // Refrescar vista

    Swal.fire({
        title: 'Perfil Actualizado',
        icon: 'success',
        toast: true,
        position: 'top-end',
        timer: 3000,
        showConfirmButton: false
    });
});

function verCliente(index) {
    clienteActualIndex = index;
    const cli = clientes[index];
    clienteActualId = cli ? cli.id : null;

    // Rellenar Ficha — cabecera
    document.getElementById('cli-view-nombre').innerText = cli.nombre;
    document.getElementById('cli-view-tipo').innerText = cli.tipo;

    // Avatar: iniciales + color según tipo
    const avatarEl = document.getElementById('cli-avatar');
    avatarEl.textContent = cli.nombre.substring(0, 2).toUpperCase();
    avatarEl.style.background = cli.tipo === 'Particular'
        ? 'linear-gradient(135deg,#0ea5e9,#6366f1)'
        : 'linear-gradient(135deg,#7c3ae3,#4f46e5)';

    // Header info strip
    const nifHdr = document.getElementById('cli-view-nif-hdr');
    const emailTxt = document.getElementById('cli-view-email-txt');
    const tlfTxt   = document.getElementById('cli-view-tlf-txt');
    const pagoTxt  = document.getElementById('cli-view-pago-txt');
    const dirTxt   = document.getElementById('cli-view-dir-txt');
    if (nifHdr)   nifHdr.textContent   = cli.nif   || '—';
    if (emailTxt) emailTxt.textContent = cli.email || '—';
    if (tlfTxt)   tlfTxt.textContent   = cli.tlf   || '—';
    if (pagoTxt)  pagoTxt.textContent  = cli.pago  || '—';
    if (dirTxt) {
        const partes = [cli.dir, cli.cp, cli.pob].filter(Boolean);
        dirTxt.textContent = partes.length ? partes.join(', ') : '—';
    }

    // Rellenar Formulario de Edición (los campos que falten quedan vacíos, no con el texto "undefined",
    // que además bloqueaba el guardado por no ser un email válido)
    document.getElementById('edit-cli-tipo').value = cli.tipo || '';
    document.getElementById('edit-cli-nombre').value = cli.nombre || '';
    document.getElementById('edit-cli-nif').value = cli.nif || '';
    document.getElementById('edit-cli-pago').value = cli.pago || '';
    document.getElementById('edit-cli-email').value = cli.email || '';
    document.getElementById('edit-cli-tlf').value = cli.tlf || '';
    document.getElementById('edit-cli-dir').value = cli.dir || '';
    document.getElementById('edit-cli-cp').value = cli.cp || '';
    document.getElementById('edit-cli-pob').value = cli.pob || '';

    // Cargar historial de Facturas del cliente
    const histFacturas = facturas.filter(f => facturaEsDeCliente(f, cli));
    const totalFacturado = histFacturas.reduce((s, f) => s + (f.total || 0), 0);
    const totalStr = totalFacturado >= 1000
        ? `${(totalFacturado / 1000).toFixed(1)}k€`
        : `${totalFacturado.toFixed(0)}€`;

    // Stats strip izquierda
    const sfEl = document.getElementById('cli-stat-facturas');
    const stEl = document.getElementById('cli-stat-total');
    const spEl = document.getElementById('cli-stat-pago');
    if (sfEl) sfEl.textContent = histFacturas.length;
    if (stEl) stEl.textContent = totalStr;
    if (spEl) spEl.textContent = cli.pago || '—';

    // KPI cards derecha
    const kfEl = document.getElementById('cli-kpi-facturas');
    const ktEl = document.getElementById('cli-kpi-total');
    const kpEl = document.getElementById('cli-kpi-pago');
    if (kfEl) kfEl.textContent = histFacturas.length;
    if (ktEl) ktEl.textContent = `${totalFacturado.toFixed(2)}€`;
    if (kpEl) kpEl.textContent = cli.pago || '—';

    document.getElementById('cli-count-facturas').innerText = `${histFacturas.length} Facturas`;
    
    const tbody = document.getElementById('tablas-facturas-cliente');
    tbody.innerHTML = histFacturas.length > 0 
        ? histFacturas.map(f => {
            const globalIdx = facturas.indexOf(f);
            return `
            <tr class="group hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td class="px-3 py-2.5 pl-5 font-mono text-xs font-bold text-purple-500 dark:text-purple-400">${escaparHTML(numeroVisible(f))}</td>
                <td class="px-3 py-2.5 text-sm text-slate-600 dark:text-slate-300">${formatFechaES(f.fecha)}</td>
                <td class="px-3 py-2.5 text-right font-bold text-slate-900 dark:text-white">${f.total.toFixed(2)}€</td>
                <td class="px-3 py-2.5 pr-4 text-center">
                    <div class="flex justify-center gap-1">
                        <button onclick="verVistaPrevia(${globalIdx})" title="Vista Previa" class="p-1.5 rounded-lg text-slate-400 hover:text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-all"><i class="fa-solid fa-eye text-xs"></i></button>
                        <button onclick="imprimirFacturaDirecta(${globalIdx})" title="Imprimir" class="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all"><i class="fa-solid fa-print text-xs"></i></button>
                        <button onclick="descargarPDF(${globalIdx})" title="Descargar PDF" class="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all"><i class="fa-solid fa-file-pdf text-xs"></i></button>
                    </div>
                </td>
            </tr>
        `}).join('')
        : `<tr><td colspan="4" class="px-6 py-12 text-center">
            <div class="flex flex-col items-center gap-2.5">
              <div class="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-300 dark:text-slate-600"><i class="fa-solid fa-file-invoice text-lg"></i></div>
              <p class="text-sm font-semibold text-slate-400 dark:text-slate-500">No hay facturas registradas</p>
              <p class="text-xs text-slate-300 dark:text-slate-600">Las facturas de este cliente aparecerán aquí</p>
            </div>
          </td></tr>`;

    navigate('ficha-cliente');
}

// Si un cliente no tiene id es que el servidor aún no se ha reiniciado con esta versión
function avisarClienteSinId() {
    Swal.fire({
        icon: 'warning',
        title: 'Actualización incompleta',
        text: 'Este cliente todavía no tiene identificador. Hay que reiniciar el servidor para completar la actualización antes de modificar o borrar clientes.',
        confirmButtonColor: '#7c3ae3'
    });
}

function borrarCliente(index, e) {
    if (e) e.stopPropagation();
    const cli = clientes[index];
    if (!cli) return;
    if (!cli.id) return avisarClienteSinId();
    borrarClientePorId(cli.id);
}

// Cuenta dónde se usa un cliente: facturas (por id o NIF) y envíos/palets de logística
async function contarUsosCliente(cli) {
    const nFacturas = facturas.filter(f =>
        (f.cliente?.id && f.cliente.id === cli.id) || (cli.nif && f.cliente?.nif === cli.nif)
    ).length;
    const res = await fetch('/api/logistica/datos');
    if (!res.ok) throw new Error('No se pudo comprobar si el cliente tiene envíos o palets.');
    const log = await res.json();
    const nEnvios = (log.envios || []).filter(s => s.client_id === cli.id).length;
    const nPalets = (log.palets || []).filter(p => p.client_id === cli.id).length;
    return { facturas: nFacturas, envios: nEnvios, palets: nPalets };
}

// Borrado de cliente compartido por facturación y logística. Devuelve true si se borró.
async function borrarClientePorId(id) {
    if (!id || String(id).startsWith('fac-')) { avisarClienteSinId(); return false; }
    const cli = clientes.find(c => c.id === id);
    if (!cli) return false;

    let usos;
    try {
        usos = await contarUsosCliente(cli);
    } catch (err) {
        Swal.fire({ icon: 'error', title: 'No se puede eliminar ahora', text: err.message, confirmButtonColor: '#7c3ae3' });
        return false;
    }
    if (usos.envios + usos.palets > 0) {
        Swal.fire({
            icon: 'error',
            title: 'Cliente en uso',
            html: `<b>${escaparHTML(cli.nombre)}</b> tiene ${usos.envios} envío(s) y ${usos.palets} palet(s) en logística.<br><br>` +
                  'No se puede eliminar mientras tenga envíos o palets asociados.',
            confirmButtonColor: '#7c3ae3'
        });
        return false;
    }

    const result = await Swal.fire({
        title: '¿Eliminar cliente?',
        html: usos.facturas > 0
            ? `<b>${escaparHTML(cli.nombre)}</b> tiene ${usos.facturas} factura(s). Las facturas conservan sus datos, pero el cliente desaparecerá del directorio.<br><br>Esta acción no se puede deshacer.`
            : 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#334155',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    });
    if (!result.isConfirmed) return false;

    const r = await guardarCambio(() => {
        const idx = clientes.findIndex(c => c.id === id);
        if (idx !== -1) clientes.splice(idx, 1);
    });
    if (!r.ok) { avisarErrorGuardado('No se ha eliminado el cliente', r.error); return false; }
    if (clienteActualId === id) navigate('clientes');
    showToast(`Cliente "${cli.nombre}" eliminado`, 'success');
    return true;
}
window.borrarClientePorId = borrarClientePorId;

// --- LÓGICA DE FACTURACIÓN ---
let lineasCount = 0;
function agregarLinea() {
    lineasCount++;
    const tbody = document.getElementById('lineas-factura');
    const tr = document.createElement('tr');
    tr.id = `linea-${lineasCount}`;
    tr.className = "group animate-in fade-in";
    tr.innerHTML = `
        <td class="py-4">
            <input type="text" class="desc-linea w-full bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-200 placeholder-slate-600 font-medium" placeholder="Descripción del servicio..." onkeydown="lineaEnter(event)" required>
        </td>
        <td class="py-4 text-right">
            <div class="flex items-center justify-end gap-1">
                <input type="number" step="0.01" class="imp-linea w-24 bg-transparent border-none text-right focus:ring-0 text-slate-900 dark:text-white font-bold" placeholder="0.00" oninput="calcularTotales()" onkeydown="lineaEnter(event)" required>
                <span class="text-slate-400 dark:text-slate-500 font-bold">€</span>
            </div>
        </td>
        <td class="py-4 text-center">
            <button type="button" onclick="eliminarLinea(${lineasCount})" class="text-slate-600 hover:text-red-500 transition-all opacity-0 group-hover:opacity-100">
                <i class="fa-solid fa-trash-can"></i>
            </button>
        </td>
    `;
    tbody.appendChild(tr);
}

// Enter en una línea → añade otra línea y enfoca su descripción (NO emite la factura)
function lineaEnter(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        agregarLinea();
        const filas = document.querySelectorAll('#lineas-factura .desc-linea');
        if (filas.length) filas[filas.length - 1].focus();
    }
}

function eliminarLinea(id) {
    const el = document.getElementById(`linea-${id}`);
    if (el) el.remove();
    calcularTotales();
}

function calcularTotales() {
    const importes = [...document.querySelectorAll('.imp-linea')].map(input => parseFloat(input.value) || 0);
    const ivaPorcentaje = Number(document.getElementById('fac-iva-porcentaje').value) || 0;
    const { subtotal, iva, total } = calcularImportesFactura(importes, ivaPorcentaje);

    document.getElementById('fac-subtotal').innerText = subtotal.toFixed(2) + ' €';
    document.getElementById('fac-iva').innerText = iva.toFixed(2) + ' €';
    document.getElementById('fac-total').innerText = total.toFixed(2) + ' €';
    actualizarBloqueExencion();

    return { subtotal, iva, total };
}

// Con IVA 0 % hay que indicar el motivo (exenta, no sujeta…); con «Otro», escribirlo
function actualizarBloqueExencion() {
    const sinIva = Number(document.getElementById('fac-iva-porcentaje').value) === 0;
    const otra = document.getElementById('fac-exencion').value === 'otra';
    document.getElementById('bloque-exencion').classList.toggle('hidden', !sinIva);
    document.getElementById('fac-exencion-texto').classList.toggle('hidden', !(sinIva && otra));
}
// Motivos de factura sin IVA tal como aparecen en el formulario (código → texto)
function opcionesExencion() {
    return Object.fromEntries([...document.querySelectorAll('#fac-exencion option')]
        .filter(o => o.value).map(o => [o.value, o.textContent]));
}

function renderSelectClientes() {
    const select = document.getElementById('fac-cliente');
    const valorActual = select.value;
    select.innerHTML = '<option value="">-- Elige un cliente --</option>' +
        clientes.filter(c => c.id).map(c => `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)} (${escaparHTML(c.nif)})</option>`).join('');
    select.value = valorActual;
}

// ─── RECTIFICATIVAS ───────────────────────────────────────────────────────────
// Una factura emitida no se modifica: se emite una rectificativa (serie R) con
// la diferencia. El formulario de factura se reutiliza en «modo rectificativa».
function rectificarFactura(index) {
    const f = facturas[index];
    if (!f) return;
    if (esRectificativa(f)) {
        return Swal.fire({
            icon: 'info',
            title: 'Es una rectificativa',
            html: `Las rectificativas no se rectifican. Si hay que corregir algo más, emite otra rectificativa de la factura original <b>${escaparHTML(f.rectifica?.numSerie || '')}</b>.`,
            confirmButtonColor: '#7c3ae3'
        });
    }
    navigate('nueva-factura', null);
    rectificandoFacturaId = f.id;

    document.getElementById('bloque-rectificativa').classList.remove('hidden');
    document.getElementById('bloque-cliente-factura').classList.add('hidden');
    document.getElementById('fac-cliente').required = false;
    document.getElementById('rect-original').textContent = numeroVisible(f);
    document.getElementById('rect-original-detalle').textContent =
        `Emitida el ${formatFechaES(f.fecha)} · ${f.cliente?.nombre || ''} (${f.cliente?.nif || ''}) · Total ${Number(f.total).toFixed(2)} €`;
    document.getElementById('rect-motivo').value = '';
    document.getElementById('rect-datos-actuales').checked = false;
    document.getElementById('next-invoice-label').textContent = 'Rectificativa Nº';
    document.getElementById('btn-emitir').innerHTML = 'EMITIR RECTIFICATIVA <i class="fa-solid fa-paper-plane ml-2"></i>';

    // Mismo IVA (y motivo sin IVA) que la original
    const selIva = document.getElementById('fac-iva-porcentaje');
    selIva.value = [...selIva.options].some(o => Number(o.value) === Number(f.ivaPorcentaje)) ? String(f.ivaPorcentaje) : '21';
    document.getElementById('fac-exencion').value = f.exencion?.codigo || '';
    document.getElementById('fac-exencion-texto').value = f.exencion?.codigo === 'otra' ? f.exencion.texto : '';

    document.getElementById('lineas-factura').innerHTML = '';
    lineasCount = 0;
    agregarLinea();
    actualizarNumeroPrevisto();
    calcularTotales();
}

// Rellena las líneas con los conceptos de la original en negativo (anulación total)
function rellenarAnulacionCompleta() {
    const f = facturas.find(x => x.id === rectificandoFacturaId);
    if (!f) return;
    document.getElementById('lineas-factura').innerHTML = '';
    lineasCount = 0;
    (f.conceptos || []).forEach(c => {
        agregarLinea();
        const trs = document.querySelectorAll('#lineas-factura tr');
        const tr = trs[trs.length - 1];
        tr.querySelector('.desc-linea').value = c.descripcion;
        tr.querySelector('.imp-linea').value = (-aCentimos(c.importe) / 100).toFixed(2);
    });
    const motivo = document.getElementById('rect-motivo');
    if (!motivo.value.trim()) motivo.value = `Anulación completa de la factura ${numeroVisible(f)}`;
    calcularTotales();
}

// Deja el formulario como una factura nueva vacía (sale del modo rectificativa)
function limpiarFormularioFactura() {
    rectificandoFacturaId = null;
    document.getElementById('form-factura').reset();
    document.getElementById('bloque-rectificativa').classList.add('hidden');
    document.getElementById('bloque-cliente-factura').classList.remove('hidden');
    document.getElementById('fac-cliente').required = true;
    document.getElementById('next-invoice-label').textContent = 'Factura Nº';
    document.getElementById('btn-emitir').innerHTML = 'EMITIR FACTURA <i class="fa-solid fa-paper-plane ml-2"></i>';
    document.getElementById('lineas-factura').innerHTML = '';
    lineasCount = 0;
    agregarLinea();
    actualizarNumeroPrevisto();
    calcularTotales();
}

document.getElementById('form-factura').addEventListener('submit', function(e) {
    e.preventDefault();
    const original = rectificandoFacturaId !== null ? facturas.find(f => f.id === rectificandoFacturaId) : null;
    if (rectificandoFacturaId !== null && !original) {
        return Swal.fire('Error', 'La factura que estabas rectificando ya no existe. Recarga la página.', 'error');
    }
    const cliente = original ? null : clientes.find(c => c.id === document.getElementById('fac-cliente').value);
    if (!original && !cliente) return Swal.fire('Error', 'Debes seleccionar un cliente.', 'warning');

    const descs = document.querySelectorAll('.desc-linea');
    const imps = document.querySelectorAll('.imp-linea');
    if (descs.length === 0) return Swal.fire('Sin líneas', 'Añade al menos un concepto a la factura.', 'info');

    const conceptos = [];
    for (let i = 0; i < descs.length; i++) {
        conceptos.push({ descripcion: descs[i].value.trim(), importe: parseFloat(imps[i].value) || 0 });
    }

    const ivaPorcentaje = Number(document.getElementById('fac-iva-porcentaje').value);
    let exencion = null;
    if (ivaPorcentaje === 0) {
        const codigo = document.getElementById('fac-exencion').value;
        const texto = document.getElementById('fac-exencion-texto').value.trim();
        if (!codigo) return Swal.fire('Falta el motivo', 'Una factura sin IVA debe indicar el motivo. Elígelo debajo de los conceptos.', 'warning');
        if (codigo === 'otra' && texto.length < 5) return Swal.fire('Falta el motivo', 'Escribe el motivo por el que la factura no lleva IVA.', 'warning');
        exencion = { codigo, texto };
    }
    const { subtotal, total } = calcularTotales();

    let ruta, cuerpo, titulo, detalle;
    if (original) {
        const motivo = document.getElementById('rect-motivo').value.trim();
        if (motivo.length < 5) return Swal.fire('Falta el motivo', 'Describe el motivo de la rectificación: se imprime en la factura.', 'warning');
        ruta = `/api/facturas/${encodeURIComponent(original.id)}/rectificar`;
        cuerpo = {
            causa: document.getElementById('rect-causa').value,
            motivo,
            conceptos,
            ivaPorcentaje,
            exencion,
            datosClienteActuales: document.getElementById('rect-datos-actuales').checked,
        };
        titulo = '¿Emitir la rectificativa?';
        detalle = `Rectifica: <b>${escaparHTML(numeroVisible(original))}</b><br>` +
                  `Cliente: <b>${escaparHTML(original.cliente?.nombre)}</b><br>` +
                  `Importe de la rectificativa: <b>${total.toFixed(2)} €</b>`;
    } else {
        if (subtotal < 0) {
            return Swal.fire('Importe negativo', 'El total de una factura no puede ser negativo. Para devolver o descontar importes ya facturados, rectifica la factura original.', 'warning');
        }
        ruta = '/api/facturas';
        cuerpo = { clienteId: cliente.id, conceptos, ivaPorcentaje, exencion };
        titulo = '¿Emitir esta factura?';
        detalle = `Cliente: <b>${escaparHTML(cliente.nombre)}</b><br>` +
                  `Total: <b>${total.toFixed(2)} €</b> <span style="color:#94a3b8">(IVA ${ivaPorcentaje}%)</span>`;
    }

    // Confirmación antes de emitir. La emisión se hace DENTRO de la confirmación:
    // el éxito solo se muestra si el servidor la ha numerado y guardado.
    Swal.fire({
        title: titulo,
        html: detalle + '<br><br><span style="font-size:12px;color:#64748b">Una vez emitida no se podrá modificar ni borrar.</span>',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#7c3ae3',
        cancelButtonColor: '#64748b',
        confirmButtonText: original ? 'Sí, emitir rectificativa' : 'Sí, emitir factura',
        cancelButtonText: 'Cancelar',
        showLoaderOnConfirm: true,
        allowOutsideClick: () => !Swal.isLoading(),
        preConfirm: () => emitirEnServidor(ruta, cuerpo)
    }).then((result) => {
        if (!result.isConfirmed) return;
        const r = result.value;
        if (!r || !r.ok) {
            // El formulario NO se limpia: el usuario puede reintentar sin volver a teclear
            avisarErrorGuardado(original ? 'La rectificativa NO se ha emitido' : 'La factura NO se ha emitido', r?.error);
            return;
        }
        Swal.fire({
            title: original ? 'Rectificativa emitida' : 'Factura emitida',
            text: `La factura ${numeroVisible(r.factura)} se ha emitido y guardado.`,
            icon: 'success',
            confirmButtonColor: '#7c3ae3'
        }).then(() => {
            limpiarFormularioFactura();
            navigate('facturas', document.querySelectorAll('.nav-btn')[2]);
        });
    });
});

function cancelarEdicion() {
    limpiarFormularioFactura();
    navigate('facturas', document.querySelectorAll('.nav-btn')[2]);
}

// --- RENDERIZADO DE DASHBOARD Y TABLAS ---
function actualizarDashboard() {
    const totalFacturado = facturas.reduce((acc, f) => acc + f.total, 0);
    const totalIVA = facturas.reduce((acc, f) => acc + f.iva, 0);
    const cliCount = clientes.length;
    const facCount = facturas.length;

    const container = document.getElementById('dashboard-kpis');
    if (!container) return;

    const kpiConfig = [
        { label: 'Total Facturado',   value: totalFacturado.toFixed(2) + '€', icon: 'fa-euro-sign',   bar: 'linear-gradient(90deg,#7c3ae3,#6366f1)', iconBg: 'rgba(124,58,237,0.1)',  iconColor: '#7c3ae3' },
        { label: 'IVA Acumulado',     value: totalIVA.toFixed(2) + '€',       icon: 'fa-percentage',  bar: 'linear-gradient(90deg,#f59e0b,#ef4444)', iconBg: 'rgba(245,158,11,0.1)', iconColor: '#d97706' },
        { label: 'Total Clientes',    value: cliCount,                         icon: 'fa-users',       bar: 'linear-gradient(90deg,#10b981,#06b6d4)', iconBg: 'rgba(16,185,129,0.1)', iconColor: '#059669' },
        { label: 'Facturas Emitidas', value: facCount,                         icon: 'fa-file-invoice',bar: 'linear-gradient(90deg,#3b82f6,#8b5cf6)', iconBg: 'rgba(59,130,246,0.1)', iconColor: '#2563eb' },
    ];

    container.innerHTML = kpiConfig.map((k, idx) => `
        <div class="kpi-card-v3" style="animation-delay:${idx * 70}ms">
            <span class="kpi-accent-line" style="background:${k.bar}"></span>
            <div class="kpi-body" style="display:flex;flex-direction:column;gap:10px;padding:18px 18px 16px">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
                    <p class="kpi-label-v3" style="margin:0;padding-top:2px">${k.label}</p>
                    <div class="kpi-icon" style="background:${k.iconBg};color:${k.iconColor};flex-shrink:0">
                        <i class="fa-solid ${k.icon}"></i>
                    </div>
                </div>
                <p class="kpi-val count-anim" data-target="${k.value}" style="font-variant-numeric:tabular-nums">0</p>
            </div>
        </div>
    `).join('');

    // Count-up animado en cada KPI
    requestAnimationFrame(() => {
        document.querySelectorAll('#dashboard-kpis .count-anim').forEach(el => {
            animateCount(el, el.dataset.target, 1000);
        });
    });

    // Recent Tables
    const fTab = document.getElementById('tablas-facturas-recientes');
    const cTab = document.getElementById('tablas-clientes-recientes');

    fTab.innerHTML = facturas.slice(-5).reverse().map(f => `
        <div class="flex items-center justify-between px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
            <div class="flex items-center gap-3 min-w-0">
                <span class="font-mono text-xs text-purple-500 dark:text-purple-400 font-bold shrink-0">${escaparHTML(numeroVisible(f))}</span>
                <div class="min-w-0">
                    <p class="text-sm font-semibold text-slate-900 dark:text-white truncate">${escaparHTML(f.cliente.nombre)}</p>
                    <p class="text-xs text-slate-400">${formatFechaES(f.fecha)}</p>
                </div>
            </div>
            <span class="font-bold text-slate-900 dark:text-white text-sm shrink-0 ml-2">${f.total.toFixed(2)}€</span>
        </div>
    `).join('') || '<p class="px-5 py-8 text-center text-slate-400 text-sm italic">Sin movimientos recientes.</p>';

    cTab.innerHTML = clientes.slice(-5).reverse().map(c => `
        <div class="flex items-center justify-between px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
            <div class="flex items-center gap-3 min-w-0">
                <div class="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-bold text-xs shrink-0">
                    ${escaparHTML(c.nombre.substring(0,1).toUpperCase())}
                </div>
                <div class="min-w-0">
                    <p class="text-sm font-semibold text-slate-900 dark:text-white truncate">${escaparHTML(c.nombre)}</p>
                    <p class="text-xs text-slate-400 font-mono">${escaparHTML(c.nif)}</p>
                </div>
            </div>
            <span class="text-xs px-2 py-0.5 rounded-md font-bold uppercase shrink-0 ml-2 ${c.tipo === 'Empresa' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}">${escaparHTML(c.tipo)}</span>
        </div>
    `).join('') || '<p class="px-5 py-8 text-center text-slate-400 text-sm italic">Sin clientes registrados.</p>';

    actualizarGraficos();
}

function actualizarTablas() {
    const tbody = document.getElementById('tablas-clientes');
    if (!tbody) return;

    if (!clientes.length) {
        tbody.innerHTML = `<tr><td colspan="4"><div class="empty-state">
            <div class="empty-state-ico"><i class="fa-solid fa-users"></i></div>
            <p class="empty-state-title">Aún no hay clientes registrados</p>
            <p class="empty-state-desc">Añade tu primer cliente para empezar a emitir facturas y gestionar envíos.</p>
            <button class="empty-state-btn" onclick="navigate('nuevo-cliente')"><i class="fa-solid fa-plus"></i> Añadir primer cliente</button>
        </div></td></tr>`;
        return;
    }

    tbody.innerHTML = clientes.map((c, i) => `
        <tr class="group cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors" onclick="verCliente(${i})">
            <td class="px-4 py-3">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-900/20 flex items-center justify-center text-purple-600 dark:text-purple-400 font-bold text-sm shrink-0 group-hover:bg-purple-600 group-hover:text-white transition-all">
                        ${escaparHTML(c.nombre.substring(0, 1).toUpperCase())}
                    </div>
                    <div class="min-w-0">
                        <p class="font-semibold text-slate-900 dark:text-white text-sm truncate">${escaparHTML(c.nombre)}</p>
                        <p class="text-xs text-slate-400 font-mono truncate">${escaparHTML(c.nif)}</p>
                    </div>
                </div>
            </td>
            <td class="px-4 py-3 text-center">
                <span class="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${c.tipo === 'Empresa' ? 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}">
                    ${escaparHTML(c.tipo)}
                </span>
            </td>
            <td class="px-4 py-3 min-w-0">
                <p class="text-xs text-slate-600 dark:text-slate-300 truncate"><i class="fa-solid fa-envelope w-4 mr-1.5 text-slate-400"></i>${escaparHTML(c.email || '—')}</p>
                <p class="text-xs text-slate-400 mt-0.5 truncate"><i class="fa-solid fa-phone w-4 mr-1.5"></i>${escaparHTML(c.tlf || '—')}${escaparHTML(c.pob ? ' · ' + c.pob : '')}</p>
            </td>
            <td class="px-4 py-3">
                <div class="flex justify-center gap-0.5">
                    <button onclick="borrarCliente(${i}, event)" class="btn-icon danger" title="Eliminar"><i class="fa-solid fa-trash-can"></i></button>
                    <button class="btn-icon" title="Ver cliente"><i class="fa-solid fa-chevron-right"></i></button>
                </div>
            </td>
        </tr>
    `).join('');
    staggerRows(tbody, 20);
}

// Búsqueda en tiempo real
const busquedaInput = document.getElementById('busqueda-cliente');
if (busquedaInput) {
    busquedaInput.addEventListener('input', function(e) {
        const query = e.target.value.toLowerCase();
        const filas = document.querySelectorAll('#tablas-clientes tr');
        filas.forEach(f => {
            const tx = f.innerText.toLowerCase();
            f.style.display = tx.includes(query) ? '' : 'none';
        });
    });
}

// --- GRÁFICOS Y VISTA FACTURAS ---
let chartFacturacion = null;

// ─── Nave espacial: estado de animación ─────────────────────────────────────
let _shipT     = 0;
let _shipRAF   = null;
let _shipStart = null;
const _SHIP_DUR = 2400;
function _easeInOutQuart(t) { return t<0.5 ? 8*t*t*t*t : 1-Math.pow(-2*t+2,4)/2; }
function _drawShip(c, x, y, angle) {
    const s = 14; // tamaño prominente
    c.save();
    c.translate(x, y);
    c.rotate(angle);

    // Estela de fuego del motor (cono detrás)
    const trail = c.createLinearGradient(-s*5, 0, -s*0.5, 0);
    trail.addColorStop(0,   'rgba(139,92,246,0)');
    trail.addColorStop(0.6, 'rgba(167,139,250,0.45)');
    trail.addColorStop(1,   'rgba(196,181,253,0.85)');
    c.fillStyle = trail;
    c.beginPath();
    c.moveTo(-s*0.5,  0);
    c.lineTo(-s*5,    s*0.9);
    c.lineTo(-s*5,   -s*0.9);
    c.closePath();
    c.fill();

    // Chispa naranja en el motor
    const spark = c.createRadialGradient(-s*0.5, 0, 0, -s*0.5, 0, s*0.9);
    spark.addColorStop(0,   'rgba(251,146,60,0.9)');
    spark.addColorStop(0.4, 'rgba(167,139,250,0.5)');
    spark.addColorStop(1,   'rgba(139,92,246,0)');
    c.fillStyle = spark;
    c.beginPath(); c.arc(-s*0.5, 0, s*0.9, 0, Math.PI*2); c.fill();

    // Aura exterior (halo morado)
    c.shadowColor = 'rgba(139,92,246,0.9)';
    c.shadowBlur  = 18;

    // Cuerpo principal: violeta oscuro
    c.fillStyle = '#6d28d9';
    c.beginPath();
    c.moveTo( s*1.3,  0);          // nariz
    c.lineTo(-s*0.15,  s*0.52);    // ala inferior
    c.lineTo(-s*0.6,   0);         // cola
    c.lineTo(-s*0.15, -s*0.52);    // ala superior
    c.closePath();
    c.fill();

    // Borde brillante (highlight en el lado superior)
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(196,181,253,0.8)';
    c.lineWidth   = 1.5;
    c.beginPath();
    c.moveTo(s*1.3, 0);
    c.lineTo(-s*0.15, -s*0.52);
    c.lineTo(-s*0.6, 0);
    c.stroke();

    // Cabina: punto blanco brillante
    c.shadowColor = 'rgba(255,255,255,0.9)';
    c.shadowBlur  = 8;
    c.fillStyle   = '#ffffff';
    c.beginPath(); c.arc(s*0.35, 0, s*0.22, 0, Math.PI*2); c.fill();

    c.restore();
}
// ─────────────────────────────────────────────────────────────────────────────

function actualizarGraficos() {
    if (chartFacturacion) chartFacturacion.destroy();

    const isDark = document.documentElement.classList.contains('dark');
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.04)';
    const textColor = isDark ? '#94a3b8' : '#64748b';

    const meses = {};
    facturas.forEach(f => {
        // Soporta ISO (YYYY-MM-DD) y formato antiguo (d/m/aaaa)
        const s = String(f.fecha || '').trim();
        let mesKey = null;
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            const [y, m] = s.split('-');
            mesKey = `${parseInt(m, 10)}/${y}`;
        } else {
            const p = s.split('/');
            if (p.length === 3) mesKey = `${parseInt(p[1], 10)}/${p[2]}`;
        }
        if (mesKey) meses[mesKey] = (meses[mesKey] || 0) + f.total;
    });

    const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    
    const parsedMeses = {};
    Object.keys(meses).forEach(k => {
        const p = k.split('/');
        const mesInt = parseInt(p[0], 10);
        const formatLabel = `${mesesNombres[mesInt - 1]} ${p[1]}`;
        parsedMeses[formatLabel] = meses[k];
    });

    const labels = Object.keys(parsedMeses);
    const values = Object.values(parsedMeses);

    const ctxFact = document.getElementById('chart-facturacion');
    if (ctxFact) {
        const ctx2d = ctxFact.getContext('2d');
        const areaGradient = ctx2d.createLinearGradient(0, 0, 0, 340);
        areaGradient.addColorStop(0,    'rgba(139, 92, 246, 0.40)');
        areaGradient.addColorStop(0.45, 'rgba(124, 58, 237, 0.12)');
        areaGradient.addColorStop(1,    'rgba(124, 58, 237, 0.00)');

        // Plugin: clip progresivo + rayos + nave espacial
        const spikePlugin = {
            id: 'spikes',
            beforeDatasetsDraw(chart) {
                // Revelar línea de izquierda a derecha según _shipT
                if (_shipT >= 1) return;
                const { ctx: c, chartArea } = chart;
                const revealX = chartArea.left + (chartArea.right - chartArea.left) * _shipT;
                c.save();
                c.beginPath();
                c.rect(0, 0, revealX + 22, chart.height);
                c.clip();
            },
            afterDatasetsDraw(chart) {
                const { ctx: c, chartArea } = chart;
                if (_shipT < 1) c.restore(); // quitar clip del beforeDatasetsDraw

                const meta = chart.getDatasetMeta(0);
                if (!meta?.data || meta.data.length < 1) return;
                const pts = meta.data;
                const n   = pts.length;

                // Índice flotante de la nave sobre los puntos
                const floatIdx = _shipT * (n - 1);

                pts.forEach((point, j) => {
                    if (point.skip) return;
                    // Los rayos se encienden al pasar la nave
                    const reveal = Math.min(1, Math.max(0, (floatIdx - j + 0.5) * 2.0));
                    if (reveal <= 0) return;
                    const bottom = chartArea.bottom;
                    if (bottom - point.y <= 0) return;

                    // Rayo vertical
                    const beam = c.createLinearGradient(point.x, point.y, point.x, bottom);
                    beam.addColorStop(0,   `rgba(167,139,250,${0.72 * reveal})`);
                    beam.addColorStop(0.4, `rgba(124,58,237,${0.30 * reveal})`);
                    beam.addColorStop(1,   'rgba(124,58,237,0)');
                    c.save();
                    c.shadowColor = 'rgba(139,92,246,0.5)';
                    c.shadowBlur  = 7;
                    c.strokeStyle = beam;
                    c.lineWidth   = 1.5;
                    c.beginPath();
                    c.moveTo(point.x, point.y + 5);
                    c.lineTo(point.x, bottom);
                    c.stroke();

                    // Halo en el punto
                    const halo = c.createRadialGradient(point.x, point.y, 0, point.x, point.y, 16);
                    halo.addColorStop(0,   `rgba(196,181,253,${0.55 * reveal})`);
                    halo.addColorStop(0.5, `rgba(139,92,246,${0.18 * reveal})`);
                    halo.addColorStop(1,   'rgba(139,92,246,0)');
                    c.shadowBlur = 0;
                    c.fillStyle  = halo;
                    c.beginPath();
                    c.arc(point.x, point.y, 16, 0, Math.PI * 2);
                    c.fill();

                    // Reflejo en la base
                    const base = c.createRadialGradient(point.x, bottom, 0, point.x, bottom, 14);
                    base.addColorStop(0, `rgba(167,139,250,${0.32 * reveal})`);
                    base.addColorStop(1, 'rgba(124,58,237,0)');
                    c.fillStyle = base;
                    c.beginPath();
                    c.ellipse(point.x, bottom, 14, 5, 0, 0, Math.PI * 2);
                    c.fill();
                    c.restore();
                });

                // Dibujar nave en la posición actual de la curva bezier
                if (_shipT <= 0.005 || _shipT >= 0.995 || n < 2) return;
                const seg = Math.min(Math.floor(floatIdx), n - 2);
                const lt  = floatIdx - seg;
                const p0  = pts[seg];
                const p1  = pts[seg + 1];
                const c1x = (p0.cp2x != null) ? p0.cp2x : (p0.x + p1.x) / 2;
                const c1y = (p0.cp2y != null) ? p0.cp2y : p0.y;
                const c2x = (p1.cp1x != null) ? p1.cp1x : (p0.x + p1.x) / 2;
                const c2y = (p1.cp1y != null) ? p1.cp1y : p1.y;
                const mt  = 1 - lt;
                const sx  = mt*mt*mt*p0.x + 3*mt*mt*lt*c1x + 3*mt*lt*lt*c2x + lt*lt*lt*p1.x;
                const sy  = mt*mt*mt*p0.y + 3*mt*mt*lt*c1y + 3*mt*lt*lt*c2y + lt*lt*lt*p1.y;
                const dx  = 3*mt*mt*(c1x-p0.x) + 6*mt*lt*(c2x-c1x) + 3*lt*lt*(p1.x-c2x);
                const dy  = 3*mt*mt*(c1y-p0.y) + 6*mt*lt*(c2y-c1y) + 3*lt*lt*(p1.y-c2y);
                _drawShip(c, sx, sy, Math.atan2(dy, dx));
            }
        };

        chartFacturacion = new Chart(ctxFact, {
            type: 'line',
            plugins: [spikePlugin],
            data: {
                labels: labels,
                datasets: [{
                    label: 'Facturación',
                    data: values,
                    fill: true,
                    backgroundColor: areaGradient,
                    borderColor: 'rgba(167,139,250,1)',
                    borderWidth: 2,
                    tension: 0.45,
                    pointBackgroundColor: '#c4b5fd',
                    pointBorderColor: isDark ? '#1e1b4b' : '#ede9fe',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 8,
                    pointHoverBackgroundColor: '#a78bfa',
                    pointHoverBorderColor: '#ffffff',
                    pointHoverBorderWidth: 2.5,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { mode: 'index', intersect: false },
                layout: { padding: { top: 20, right: 16, bottom: 4 } },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: isDark ? 'rgba(15,23,42,0.97)' : 'rgba(255,255,255,0.98)',
                        titleColor: isDark ? '#e2e8f0' : '#1e293b',
                        bodyColor: '#8b5cf6',
                        titleFont: { size: 13, family: 'Inter', weight: '600' },
                        bodyFont: { size: 18, family: 'Inter', weight: '800' },
                        borderColor: isDark ? 'rgba(139,92,246,0.3)' : 'rgba(139,92,246,0.18)',
                        borderWidth: 1,
                        padding: 14,
                        cornerRadius: 12,
                        displayColors: false,
                        callbacks: {
                            title: (items) => items[0].label,
                            label: (ctx) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(ctx.raw)
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: gridColor, drawBorder: false },
                        ticks: {
                            color: textColor,
                            font: { family: 'Inter', size: 12, weight: '500' },
                            padding: 12,
                            callback: (v) => v >= 1000 ? (v/1000).toFixed(v%1000===0?0:1)+'k €' : v+' €'
                        },
                        border: { display: false }
                    },
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: textColor,
                            font: { family: 'Inter', size: 13, weight: '700' },
                            padding: 12
                        },
                        border: { display: false }
                    }
                }
            }
        });

        // Lanzar la animación de la nave (RAF independiente de Chart.js)
        if (_shipRAF) { cancelAnimationFrame(_shipRAF); _shipRAF = null; }
        _shipT = 0; _shipStart = null;
        const shipTick = (ts) => {
            if (!_shipStart) _shipStart = ts;
            const raw = Math.min((ts - _shipStart) / _SHIP_DUR, 1);
            _shipT = _easeInOutQuart(raw);
            if (chartFacturacion) chartFacturacion.draw();
            if (raw < 1) { _shipRAF = requestAnimationFrame(shipTick); }
            else { _shipT = 1; if (chartFacturacion) chartFacturacion.draw(); _shipRAF = null; }
        };
        _shipRAF = requestAnimationFrame(shipTick);
    }
}

// Estado de filtros de la vista Facturas (texto + rango de fechas)
let filtroFacturaTexto = '';
let filtroFechaDesde = null;
let filtroFechaHasta = null;

/**
 * Convierte una fecha ISO ("2026-04-07") a un objeto Date.
 * Retro-compatible: también acepta el formato antiguo d/m/aaaa ("7/4/2026").
 */
function parseFechaFactura(str) {
    if (!str) return null;
    const s = String(str).trim();
    // Formato ISO YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [y, m, d] = s.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        return isNaN(dt.getTime()) ? null : dt;
    }
    // Retro-compatibilidad: formato antiguo d/m/aaaa
    const p = s.split('/');
    if (p.length === 3) {
        const d = parseInt(p[0], 10), m = parseInt(p[1], 10), y = parseInt(p[2], 10);
        const dt = new Date(y, m - 1, d);
        return isNaN(dt.getTime()) ? null : dt;
    }
    return null;
}

/**
 * Formatea una fecha ISO ("2026-04-07") para mostrar en español ("7/4/2026").
 * Retro-compatible: si ya viene en formato d/m/aaaa, la devuelve tal cual.
 */
function formatFechaES(str) {
    if (!str) return '';
    const s = String(str).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [, mm, dd] = s.split('-');
        const y = s.split('-')[0];
        return `${parseInt(dd, 10)}/${parseInt(mm, 10)}/${y}`;
    }
    return s; // ya en formato legible o desconocido
}

/**
 * Convierte en memoria todas las fechas de facturas y presupuestos
 * del formato antiguo d/m/aaaa a ISO YYYY-MM-DD.
 * Llamar después de cada carga desde el servidor.
 */
function migrarFechasAISO(lista) {
    if (!Array.isArray(lista)) return;
    lista.forEach(item => {
        if (!item.fecha) return;
        const s = String(item.fecha).trim();
        // Si ya es ISO, no hacer nada
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return;
        // Convertir d/m/aaaa → YYYY-MM-DD
        const p = s.split('/');
        if (p.length === 3) {
            const d = String(parseInt(p[0], 10)).padStart(2, '0');
            const m = String(parseInt(p[1], 10)).padStart(2, '0');
            const y = p[2];
            item.fecha = `${y}-${m}-${d}`;
        }
    });
}

function renderTablaFacturas() {
    const tbody = document.getElementById('tablas-facturas-completas');
    if (!tbody) return;

    // Lista en orden inverso (más recientes primero) preservando el índice real para las acciones
    let lista = facturas.map((f, idx) => ({ f, indexReal: idx })).reverse();

    // Filtro de texto (ID, fecha, cliente, NIF, importe)
    const q = (filtroFacturaTexto || '').toLowerCase().trim();
    if (q) {
        lista = lista.filter(({ f }) => {
            const campos = `${numeroVisible(f)} ${f.fecha} ${formatFechaES(f.fecha)} ${f.cliente?.nombre || ''} ${f.cliente?.nif || ''} ${f.total}`.toLowerCase();
            return campos.includes(q);
        });
    }
    // Filtro por rango de fechas
    if (filtroFechaDesde) lista = lista.filter(({ f }) => { const d = parseFechaFactura(f.fecha); return d && d >= filtroFechaDesde; });
    if (filtroFechaHasta) lista = lista.filter(({ f }) => { const d = parseFechaFactura(f.fecha); return d && d <= filtroFechaHasta; });

    if (!lista.length) {
        const esFiltrando = q || filtroFechaDesde || filtroFechaHasta;
        tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">
            <div class="empty-state-ico"><i class="fa-solid fa-file-invoice"></i></div>
            <p class="empty-state-title">${esFiltrando ? 'Sin resultados para este filtro' : 'Aún no hay facturas emitidas'}</p>
            <p class="empty-state-desc">${esFiltrando ? 'Prueba con otros términos de búsqueda o limpia los filtros.' : 'Crea tu primera factura y empieza a controlar tu facturación.'}</p>
            ${esFiltrando ? '' : '<button class="empty-state-btn" onclick="navigate(\'nueva-factura\')"><i class="fa-solid fa-plus"></i> Crear primera factura</button>'}
        </div></td></tr>`;
        return;
    }

    // Facturas que tienen alguna rectificativa (para marcarlas en la lista)
    const rectificadas = new Map();
    facturas.forEach(r => {
        if (!r.rectifica) return;
        const nums = rectificadas.get(r.rectifica.id) || [];
        nums.push(numeroVisible(r));
        rectificadas.set(r.rectifica.id, nums);
    });

    tbody.innerHTML = lista.map(({ f, indexReal }) => {
        const esRect = esRectificativa(f);
        const etiqueta = esRect
            ? `<span class="block text-[9px] font-bold uppercase tracking-wide text-amber-600 dark:text-amber-400" title="${escaparHTML(f.rectifica?.motivo || '')}">Rectifica ${escaparHTML(f.rectifica?.numSerie || '')}</span>`
            : (rectificadas.has(f.id)
                ? `<span class="block text-[9px] font-bold uppercase tracking-wide text-slate-400" title="Rectificada por ${escaparHTML(rectificadas.get(f.id).join(', '))}">Rectificada</span>`
                : '');
        const btnRectificar = esRect ? '' :
            `<button onclick="rectificarFactura(${indexReal})" class="btn-icon" title="Rectificar (corregir con una factura rectificativa)"><i class="fa-solid fa-rotate-left"></i></button>`;
        return `
        <tr class="group hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
            <td class="px-4 py-3 font-mono text-purple-500 dark:text-purple-400 font-bold text-xs whitespace-nowrap">${escaparHTML(numeroVisible(f))}${etiqueta}</td>
            <td class="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">${formatFechaES(f.fecha)}</td>
            <td class="px-4 py-3 min-w-0">
                <p class="font-semibold text-slate-900 dark:text-white text-sm truncate">${escaparHTML(f.cliente.nombre)}</p>
                <p class="text-[10px] text-slate-400 font-mono truncate">${escaparHTML(f.cliente.nif)}</p>
            </td>
            <td class="px-4 py-3 text-right">
                <p class="text-sm font-semibold text-slate-700 dark:text-slate-300">${f.subtotal.toFixed(2)}€</p>
                <p class="text-[10px] text-slate-400">IVA ${f.iva.toFixed(2)}€</p>
            </td>
            <td class="px-4 py-3 text-right font-bold text-slate-900 dark:text-white text-sm whitespace-nowrap">${f.total.toFixed(2)}€</td>
            <td class="px-4 py-3">
                <div class="flex justify-center gap-0.5">
                    <button onclick="verVistaPrevia(${indexReal})" class="btn-icon" title="Vista Previa"><i class="fa-solid fa-eye"></i></button>
                    <button onclick="descargarPDF(${indexReal})" class="btn-icon" title="PDF"><i class="fa-solid fa-file-pdf"></i></button>
                    ${btnRectificar}
                </div>
            </td>
        </tr>
        `;
    }).join('') || `<tr><td colspan="6" class="p-8 text-center text-slate-500 italic">${(q || filtroFechaDesde || filtroFechaHasta) ? 'No hay facturas que coincidan con el filtro.' : 'Aún no hay facturas registradas.'}</td></tr>`;
    staggerRows(tbody, 30);
}

const busquedaFacturaInput = document.getElementById('busqueda-factura');
if (busquedaFacturaInput) {
    busquedaFacturaInput.addEventListener('input', function(e) {
        filtroFacturaTexto = e.target.value || '';
        renderTablaFacturas();
    });
}

// Filtros por rango de fechas en la vista Facturas
function aplicarFiltroFechaFacturas() {
    const desde = document.getElementById('factura-fecha-desde');
    const hasta = document.getElementById('factura-fecha-hasta');
    filtroFechaDesde = (desde && desde.value) ? new Date(desde.value + 'T00:00:00') : null;
    filtroFechaHasta = (hasta && hasta.value) ? new Date(hasta.value + 'T23:59:59') : null;
    renderTablaFacturas();
}

function limpiarFiltrosFacturas() {
    filtroFacturaTexto = '';
    filtroFechaDesde = null;
    filtroFechaHasta = null;
    const b = document.getElementById('busqueda-factura');
    const d = document.getElementById('factura-fecha-desde');
    const h = document.getElementById('factura-fecha-hasta');
    if (b) b.value = '';
    if (d) d.value = '';
    if (h) h.value = '';
    renderTablaFacturas();
}

// --- FUNCIONES AVANZADAS FACTURAS (CRUD & PDF) ---
async function generarHTMLFactura(f) {
    // Sin QR ni «sello» impresos: el sistema todavía no es VERI*FACTU (aplazado a
    // octubre de 2028) y la factura no debe afirmar un cumplimiento que no tiene.
    const esRect = esRectificativa(f);
    const causasRect = {
        R1: 'Error fundado en derecho, devolución, descuento, cambio de precio u operación anulada (art. 80 Uno, Dos y Seis de la Ley 37/1992)',
        R4: 'Otras causas',
    };
    const bloqueRectificativa = esRect && f.rectifica ? `
            <div style="margin: -25px 0 35px 0; padding: 12px 16px; border: 1px solid #fcd34d; background: #fffbeb; border-radius: 6px; font-size: 13px; line-height: 1.6; color: #334155;">
                <p style="margin: 0; font-weight: bold; color: #92400e;">Rectifica la factura ${escaparHTML(f.rectifica.numSerie)} de fecha ${formatFechaES(f.rectifica.fecha)}</p>
                <p style="margin: 2px 0 0 0;">Causa: ${escaparHTML(causasRect[f.rectifica.causa] || f.rectifica.causa)}</p>
                <p style="margin: 2px 0 0 0;">Motivo: ${escaparHTML(f.rectifica.motivo)}</p>
            </div>` : '';
    const textoExencion = f.exencion?.texto
        ? `<p style="margin: 0; font-size: 12px; font-weight: bold; color: #334155;">${escaparHTML(f.exencion.texto)}</p>`
        : '';
    const eur = n => Number(n || 0).toFixed(2);

    return `
        <div id="invoice-render" style="padding: 40px; background: white; color: #334155; font-family: sans-serif; width: 800px; max-width: 100%; box-sizing: border-box; margin: 0 auto;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 50px;">
                <div style="flex-grow: 1;">
                    <img src="logo-myl.png" style="height: 60px; margin-bottom: 10px;">
                    <p style="margin: 0; font-size: 14px; color: #64748b; font-weight: bold; letter-spacing: 0.05em;">EXPRESS LOGÍSTICA</p>
                </div>
                <div style="text-align: right;">
                    <h2 style="margin: 0; font-size: 20px;">${esRect ? 'FACTURA RECTIFICATIVA' : 'FACTURA'}</h2>
                    <p style="margin: 5px 0; font-size: 16px; font-weight: bold; color: #1e293b;">Nº ${escaparHTML(numeroVisible(f))}</p>
                    <p style="margin: 0; font-size: 12px; color: #64748b;">Fecha: ${formatFechaES(f.fecha)}</p>
                </div>
            </div>
            ${bloqueRectificativa}

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 50px;">
                <div>
                    <h4 style="border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 10px; font-size: 12px; color: #94a3b8; text-transform: uppercase;">EMISOR</h4>
                    <p style="margin: 0; font-weight: bold;">Myl Express Log&#237;stica S.L.</p>
                    <p style="margin: 2px 0; font-size: 13px;">CIF: B26658302</p>
                    <p style="margin: 2px 0; font-size: 13px;">Calle Mercurio 5</p>
                    <p style="margin: 2px 0; font-size: 13px;">45200 Illescas (Toledo)</p>
                </div>
                <div>
                    <h4 style="border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 10px; font-size: 12px; color: #94a3b8; text-transform: uppercase;">CLIENTE</h4>
                    <p style="margin: 0; font-weight: bold;">${escaparHTML(f.cliente.nombre)}</p>
                    <p style="margin: 2px 0; font-size: 13px;">NIF/CIF: ${escaparHTML(f.cliente.nif)}</p>
                    <p style="margin: 2px 0; font-size: 13px;">${escaparHTML(f.cliente.dir)}</p>
                    <p style="margin: 2px 0; font-size: 13px;">${escaparHTML(f.cliente.cp)} ${escaparHTML(f.cliente.pob)}</p>
                </div>
            </div>

            <table style="width: 100%; border-collapse: collapse; margin-bottom: 50px;">
                <thead>
                    <tr style="background: #f8fafc; border-bottom: 2px solid #e2e8f0;">
                        <th style="padding: 12px; text-align: left; font-size: 12px; color: #64748b; text-transform: uppercase;">Descripción</th>
                        <th style="padding: 12px; text-align: right; font-size: 12px; color: #64748b; text-transform: uppercase;">Importe</th>
                    </tr>
                </thead>
                <tbody>
                    ${f.conceptos.map(l => `
                        <tr style="border-bottom: 1px solid #f1f5f9;">
                            <td style="padding: 15px 12px; font-size: 14px;">${escaparHTML(l.descripcion)}</td>
                            <td style="padding: 15px 12px; text-align: right; font-size: 14px; font-weight: bold;">${eur(l.importe)}€</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div style="display: flex; justify-content: flex-end;">
                <div style="width: 250px;">
                    <div style="display: flex; justify-content: space-between; padding: 5px 0;">
                        <span style="font-size: 14px; color: #64748b;">Base Imponible</span>
                        <span style="font-size: 14px; font-weight: bold;">${eur(f.subtotal)}€</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; padding: 5px 0;">
                        <span style="font-size: 14px; color: #64748b;">IVA (${f.ivaPorcentaje !== undefined ? f.ivaPorcentaje : 21}%)</span>
                        <span style="font-size: 14px; font-weight: bold;">${eur(f.iva)}€</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; padding: 15px 0; border-top: 2px solid #e2e8f0; margin-top: 10px;">
                        <span style="font-size: 18px; font-weight: bold; color: #1e293b;">TOTAL</span>
                        <span style="font-size: 22px; font-weight: 900; color: #7c3ae3;">${eur(f.total)}€</span>
                    </div>
                </div>
            </div>

            <div style="margin-top: 60px; padding-top: 20px; border-top: 1px solid #f1f5f9; font-size: 11px; color: #94a3b8; line-height: 1.8;">
                ${textoExencion}
                <p style="margin: ${textoExencion ? '8px' : '0'} 0 0 0;">Forma de pago: <strong style="color: #64748b;">${escaparHTML(f.cliente.pago)}</strong></p>
                <p style="margin: 4px 0 0 0;">N&#250;mero de cuenta (IBAN): <strong style="color: #1e293b; font-size: 12px; letter-spacing: 0.05em;">ES27 0049 3753 1120 1402 0292</strong></p>
                <p style="margin: 8px 0 0 0;">De acuerdo con la Ley Org&#225;nica 15/1999 de Protecci&#243;n de Datos de Car&#225;cter Personal, los datos del cliente ser&#225;n tratados con la debida confidencialidad.</p>
            </div>

        </div>
    `;
}

let previaTemporalIndex = null;

async function verVistaPrevia(index) {
    previaTemporalIndex = index;
    const f = facturas[index];
    const container = document.getElementById('preview-container');
    container.innerHTML = await generarHTMLFactura(f);
    document.getElementById('modal-preview-factura').classList.remove('hidden');
    document.getElementById('modal-preview-factura').classList.add('flex');
}

function cerrarPreviaFactura() {
    document.getElementById('modal-preview-factura').classList.add('hidden');
    document.getElementById('modal-preview-factura').classList.remove('flex');
}

function imprimirVistaPrevia() {
    if (previaTemporalIndex === null) return;
    imprimirFacturaDirecta(previaTemporalIndex);
}

async function imprimirFacturaDirecta(index) {
    const f = facturas[index];
    if (!f) return;
    const html = await generarHTMLFactura(f);

    const ventImpresion = window.open('', '_blank');
    ventImpresion.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Factura ${escaparHTML(numeroVisible(f))}</title>
            <style>
                body { margin: 0; padding: 0; background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                @media print {
                    @page { margin: 0; }
                    body { margin: 0; }
                }
            </style>
        </head>
        <body>
            <div style="width: 100%; max-width: 800px; margin: 0 auto;">
                ${html}
            </div>
            <script>
                window.onload = function() {
                    setTimeout(() => {
                        window.print();
                        setTimeout(() => { window.close(); }, 500);
                    }, 500);
                };
            </script>
        </body>
        </html>
    `);
    ventImpresion.document.close();
}

function descargarDesdePrevia() {
    if (previaTemporalIndex !== null) {
        cerrarPreviaFactura();
        descargarPDF(previaTemporalIndex);
    }
}

async function descargarPDF(index) {
    const f = facturas[index];
    if (!f) return;

    const html = await generarHTMLFactura(f);
    const filename = `Factura_${numeroVisible(f)}.pdf`;

    // Create a temporary container in the main document
    // It must be visible to html2canvas (not display:none) but positioned offscreen
    const tempDiv = document.createElement('div');
    tempDiv.id = 'temp-pdf-render';
    tempDiv.style.cssText = 'position:absolute; left:-9999px; top:0; width:800px; background:white; z-index:-1;';
    tempDiv.innerHTML = html;
    document.body.appendChild(tempDiv);

    // Wait for images inside to load
    const images = tempDiv.querySelectorAll('img');
    if (images.length > 0) {
        await Promise.all(Array.from(images).map(img => {
            if (img.complete) return Promise.resolve();
            return new Promise(resolve => {
                img.onload = resolve;
                img.onerror = resolve;
            });
        }));
    }

    // Extra wait for browser to paint the DOM
    await new Promise(r => setTimeout(r, 300));

    const element = tempDiv.querySelector('#invoice-render') || tempDiv;

    try {
        await html2pdf().set({
            margin: [5, 5, 5, 5],
            filename: filename,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { 
                scale: 2, 
                useCORS: true, 
                logging: false,
                backgroundColor: '#ffffff'
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        }).from(element).save();
    } catch (err) {
        console.error('PDF generation error:', err);
        Swal.fire('Error', 'No se pudo generar el PDF. Inténtalo de nuevo.', 'error');
    } finally {
        document.body.removeChild(tempDiv);
    }
}

// Las facturas emitidas no se editan ni se borran (el servidor lo impide).
// Para corregir una, se emite una rectificativa: ver rectificarFactura().

// --- MANEJO DEL TEMA (LIGHT/DARK MODE) ---

// Propaga la clase 'dark' al módulo de logística para que sus variables CSS cambien
function syncDarkToLogistica() {
    const liModule = document.getElementById('li-module');
    if (!liModule) return;
    if (document.documentElement.classList.contains('dark')) {
        liModule.classList.add('dark');
    } else {
        liModule.classList.remove('dark');
    }
}

function initTheme() {
    // Modo claro por defecto — el oscuro solo si se ha guardado explícitamente
    if (localStorage.theme === 'dark') {
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.classList.remove('dark');
        if (!('theme' in localStorage)) localStorage.theme = 'light';
    }
    syncDarkToLogistica();
    actualizarIconoTema();
}

function toggleTheme() {
    if (document.documentElement.classList.contains('dark')) {
        document.documentElement.classList.remove('dark');
        localStorage.theme = 'light';
    } else {
        document.documentElement.classList.add('dark');
        localStorage.theme = 'dark';
    }
    syncDarkToLogistica();
    actualizarIconoTema();
    actualizarGraficos();
}

function actualizarIconoTema() {
    const icon = document.getElementById('theme-icon');
    if (!icon) return;
    if (document.documentElement.classList.contains('dark')) {
        icon.className = 'fa-solid fa-moon text-lg w-6 text-center text-purple-400';
    } else {
        icon.className = 'fa-solid fa-sun text-lg w-6 text-center text-amber-500';
    }
}

// --- SISTEMA DE COPIAS DE SEGURIDAD (UI) ---

function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
}

function getTipoBackup(nombre) {
    if (nombre.includes('_manual_')) return { label: 'Manual', color: 'purple', icon: 'fa-hand' };
    if (nombre.includes('_auto_')) return { label: 'Automático', color: 'blue', icon: 'fa-robot' };
    if (nombre.includes('_inicio_')) return { label: 'Arranque', color: 'emerald', icon: 'fa-power-off' };
    if (nombre.includes('_pre-restauracion_')) return { label: 'Pre-Restauración', color: 'amber', icon: 'fa-shield' };
    if (nombre.includes('_pre-deploy_')) return { label: 'Pre-Despliegue', color: 'cyan', icon: 'fa-rocket' };
    if (nombre.includes('_pre-migracion')) return { label: 'Pre-Migración', color: 'amber', icon: 'fa-shield' };
    if (nombre.includes('_emergencia_')) return { label: 'Emergencia', color: 'red', icon: 'fa-triangle-exclamation' };
    if (nombre.includes('_externo_')) return { label: 'Externa', color: 'slate', icon: 'fa-upload' };
    return { label: 'Otro', color: 'slate', icon: 'fa-file' };
}

async function cargarBackups() {
    try {
        const res = await fetch('/api/backup/listar');
        const backups = await res.json();
        
        document.getElementById('bk-total').innerText = backups.length;
        
        if (backups.length > 0) {
            const ultima = new Date(backups[0].fecha);
            document.getElementById('bk-ultima').innerText = ultima.toLocaleString('es-ES', {
                day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
            });
        } else {
            document.getElementById('bk-ultima').innerText = 'Ninguna';
        }
        
        const tbody = document.getElementById('tabla-backups');
        if (backups.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="px-6 py-8 text-center text-slate-400 dark:text-slate-500 italic">No hay copias de seguridad todavía.</td></tr>';
            return;
        }
        
        tbody.innerHTML = backups.map(bk => {
            const tipo = getTipoBackup(bk.nombre);
            const fecha = new Date(bk.fecha).toLocaleString('es-ES', {
                day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit'
            });
            return `
                <tr class="group hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td class="px-6 py-4">
                        <span class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-${tipo.color}-50 dark:bg-${tipo.color}-900/20 text-${tipo.color}-600 dark:text-${tipo.color}-400 text-xs font-bold">
                            <i class="fa-solid ${tipo.icon}"></i> ${tipo.label}
                        </span>
                    </td>
                    <td class="px-6 py-4 text-sm font-medium text-slate-700 dark:text-slate-300">${fecha}</td>
                    <td class="px-6 py-4 text-center">
                        <span class="text-sm font-bold text-slate-900 dark:text-white">${bk.clientes}</span>
                    </td>
                    <td class="px-6 py-4 text-center">
                        <span class="text-sm font-bold text-slate-900 dark:text-white">${bk.facturas}</span>
                    </td>
                    <td class="px-6 py-4 text-right text-sm text-slate-500">${formatBytes(bk.tamano)}</td>
                    <td class="px-6 py-4 text-center">
                        <div class="flex justify-center gap-1">
                            <button onclick="restaurarBackup(${jsAttr(bk.nombre)})" title="Restaurar" class="p-2 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-all">
                                <i class="fa-solid fa-clock-rotate-left text-sm"></i>
                            </button>
                            <button onclick="descargarBackup(${jsAttr(bk.nombre)})" title="Descargar" class="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all">
                                <i class="fa-solid fa-download text-sm"></i>
                            </button>
                            <button onclick="eliminarBackup(${jsAttr(bk.nombre)})" title="Eliminar" class="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all">
                                <i class="fa-solid fa-trash text-sm"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (error) {
        console.error('Error cargando backups:', error);
        document.getElementById('tabla-backups').innerHTML = '<tr><td colspan="6" class="px-6 py-8 text-center text-red-400 italic">Error al cargar las copias de seguridad.</td></tr>';
    }
}

function subirBackup(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const contenido = JSON.parse(e.target.result);
            
            // Validar que sea un JSON básico de Logispro/MYL Express
            if (!contenido.clientes || !contenido.facturas) {
                Swal.fire('Error', 'El archivo no tiene el formato correcto.', 'error');
                return;
            }
            
            const result = await Swal.fire({
                title: '¿Cargar esta copia externa?',
                html: `<p class="text-sm text-gray-500 mb-2">Se reemplazarán <b>todos los datos actuales</b> con los del archivo subido.</p>
                       <p class="text-xs text-amber-600 bg-amber-50 p-2 rounded-lg mt-2">⚠️ Se creará un backup automático de los datos actuales antes de cargar, por seguridad.</p>`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#059669',
                cancelButtonColor: '#334155',
                confirmButtonText: 'Sí, cargar copia',
                cancelButtonText: 'Cancelar'
            });

            if (result.isConfirmed) {
                const res = await fetch('/api/backup/subir', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(contenido)
                });
                const data = await res.json();
                if (data.success) {
                    await Swal.fire({
                        icon: 'success',
                        title: '¡Datos cargados!',
                        text: 'La aplicación se recargará con los datos del archivo.',
                        confirmButtonColor: '#7c3ae3',
                        timer: 2500,
                        showConfirmButton: false
                    });
                    window.location.reload();
                } else {
                    Swal.fire('Error', 'Hubo un problema al procesar el archivo.', 'error');
                }
            }
        } catch (error) {
            Swal.fire('Error', 'El archivo no se pudo leer correctamente. Verifica que sea un archivo JSON válido.', 'error');
        }
        
        // Limpiar el input para permitir subir el mismo archivo de nuevo si se desea
        event.target.value = '';
    };
    reader.readAsText(file);
}

async function crearBackupManual() {
    try {
        const res = await fetch('/api/backup/crear', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo: 'manual' })
        });
        const data = await res.json();
        if (data.success) {
            Swal.fire({
                icon: 'success',
                title: '¡Copia creada!',
                html: `Se ha guardado la copia de seguridad correctamente.<br><code class="text-xs text-purple-600">${data.archivo}</code>`,
                confirmButtonColor: '#7c3ae3',
                timer: 3000,
                showConfirmButton: false
            });
            cargarBackups();
        }
    } catch (error) {
        Swal.fire('Error', 'No se pudo crear la copia de seguridad.', 'error');
    }
}

async function restaurarBackup(nombre) {
    const result = await Swal.fire({
        title: '¿Restaurar esta copia?',
        html: `<p class="text-sm text-gray-500 mb-2">Se reemplazarán <b>todos los datos actuales</b> (clientes y facturas) con los de esta copia de seguridad.</p>
               <p class="text-xs text-amber-600 bg-amber-50 p-2 rounded-lg mt-2">⚠️ Se creará un backup automático de los datos actuales antes de restaurar, por seguridad.</p>`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#059669',
        cancelButtonColor: '#334155',
        confirmButtonText: 'Sí, restaurar',
        cancelButtonText: 'Cancelar'
    });

    if (result.isConfirmed) {
        try {
            const res = await fetch('/api/backup/restaurar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nombre })
            });
            const data = await res.json();
            if (data.success) {
                await Swal.fire({
                    icon: 'success',
                    title: '¡Datos restaurados!',
                    text: 'La aplicación se recargará con los datos restaurados.',
                    confirmButtonColor: '#7c3ae3',
                    timer: 2500,
                    showConfirmButton: false
                });
                // Recargar toda la app para obtener los datos restaurados
                window.location.reload();
            }
        } catch (error) {
            Swal.fire('Error', 'No se pudo restaurar la copia.', 'error');
        }
    }
}

// La descarga va con el token en la cabecera (como el resto de peticiones). Antes iba
// en la URL (?token=…) y quedaba en el historial del navegador.
async function descargarBackup(nombre) {
    try {
        const res = await fetch(`/api/backup/descargar/${encodeURIComponent(nombre)}`);
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || `Error ${res.status}`);
        }
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
        Swal.fire('Error', 'No se pudo descargar la copia: ' + escaparHTML(e.message), 'error');
    }
}

async function eliminarBackup(nombre) {
    const result = await Swal.fire({
        title: '¿Eliminar esta copia?',
        text: 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#334155',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    });

    if (result.isConfirmed) {
        try {
            const res = await fetch(`/api/backup/eliminar/${encodeURIComponent(nombre)}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                Swal.fire({ icon: 'success', title: 'Eliminada', timer: 1500, showConfirmButton: false });
                cargarBackups();
            }
        } catch (error) {
            Swal.fire('Error', 'No se pudo eliminar la copia.', 'error');
        }
    }
}

// --- USUARIOS Y AUDITORÍA ---
async function cargarUsuarios() {
    try {
        const res = await fetch('/api/usuarios');
        const users = await res.json();
        const tbody = document.getElementById('tabla-usuarios');
        if (!tbody) return;

        // Actualizar stats
        const totalAdmins = users.filter(u => u.rol === 'admin' || u.rol === 'superadmin').length;
        const totalUsers  = users.filter(u => u.rol === 'user').length;
        const statTotal = document.getElementById('stat-total');
        const statAdmin = document.getElementById('stat-admin');
        const statUser  = document.getElementById('stat-user');
        const countLabel = document.getElementById('usr-count-label');
        if (statTotal)  statTotal.textContent  = users.length;
        if (statAdmin)  statAdmin.textContent  = totalAdmins;
        if (statUser)   statUser.textContent   = totalUsers;
        if (countLabel) countLabel.textContent = `${users.length} usuario${users.length !== 1 ? 's' : ''} registrado${users.length !== 1 ? 's' : ''}`;

        // Helper: iniciales del avatar (máx 2 letras)
        const initials = name => name.substring(0,2).toUpperCase();

        // Helper: clase avatar + badge según rol
        const rolClass = rol => rol === 'superadmin' ? 'super' : rol === 'admin' ? 'admin' : 'user';
        const rolLabel = rol => rol === 'superadmin' ? '<i class="fa-solid fa-crown"></i> Super' : rol === 'admin' ? '<i class="fa-solid fa-shield-halved"></i> Admin' : '<i class="fa-solid fa-user"></i> Regular';

        const yoUsername = localStorage.getItem('auth_username') || '';
        // Un admin no puede gestionar cuentas superadmin ni crearlas (el servidor también lo impide)
        const soySuperadmin = usuarioActualRol === 'superadmin';
        const cardSuper = document.getElementById('usr-role-card-super');
        if (cardSuper) cardSuper.style.display = soySuperadmin ? '' : 'none';

        tbody.innerHTML = users.map(u => {
            const rc = rolClass(u.rol);
            const isMe = u.username === yoUsername;
            const puedoGestionar = u.rol !== 'superadmin' || soySuperadmin;
            const isProtected = u.username === 'admin' || isMe || !puedoGestionar;
            const fecha = u.creado ? new Date(u.creado).toLocaleDateString('es-ES', {day:'numeric',month:'short',year:'numeric'}) : '—';
            return `
            <tr>
                <td>
                    <div class="usr-identity">
                        <div class="usr-avatar usr-avatar--${rc}">${escaparHTML(initials(u.username))}</div>
                        <div>
                            <p class="usr-username">${escaparHTML(u.username)}${isMe ? `<span class="usr-you-tag"><i class="fa-solid fa-circle-dot" style="font-size:7px"></i> Tú</span>` : ''}</p>
                            <p class="usr-since">Desde ${fecha} &nbsp;·&nbsp; <span style="color:#059669"><i class="fa-solid fa-lock" style="font-size:9px"></i> Cifrada</span></p>
                        </div>
                    </div>
                </td>
                <td><span class="usr-role-badge usr-role-badge--${rc}">${rolLabel(u.rol)}</span></td>
                <td>
                    <div class="usr-row-actions" style="justify-content:flex-end">
                        ${puedoGestionar ? `<button onclick="resetearPassword(${jsAttr(u.username)})" class="usr-action-btn" title="Restablecer contraseña"><i class="fa-solid fa-key"></i></button>` : ''}
                        ${!isProtected ? `<button onclick="borrarUsuario(${jsAttr(u.username)})" class="usr-action-btn danger" title="Eliminar usuario"><i class="fa-solid fa-trash-can"></i></button>` : `<span class="usr-action-btn disabled" title="Usuario protegido"><i class="fa-solid fa-shield"></i></span>`}
                    </div>
                </td>
            </tr>`;
        }).join('') || `<tr><td colspan="5" class="usr-loading">No hay usuarios registrados.</td></tr>`;

        staggerRows(tbody, 40);
    } catch (e) { console.error('Error cargando usuarios', e); }
}

const formUsuario = document.getElementById('form-nuevo-usuario');
if (formUsuario) {
    // Role card selection UX
    const roleHints = {
        // Deben coincidir con los permisos reales del servidor
        user:       'Facturas, clientes, presupuestos y logística.',
        admin:      'Todo lo anterior más usuarios (salvo superadmins), copias de seguridad y registro de actividad.',
        superadmin: 'Acceso total: además, actualizaciones del sistema y gestión de otros superadmins.'
    };
    formUsuario.querySelectorAll('.usr-role-card').forEach(card => {
        card.addEventListener('click', () => {
            formUsuario.querySelectorAll('.usr-role-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
            const val = card.querySelector('input[type="radio"]').value;
            const hint = document.getElementById('usr-role-hint');
            if (hint) hint.textContent = roleHints[val] || '';
        });
    });

    formUsuario.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('new-usr-name').value.trim();
        const password = document.getElementById('new-usr-pass').value;
        const rolRadio = formUsuario.querySelector('input[name="new-usr-rol"]:checked');
        const rol = rolRadio ? rolRadio.value : 'user';

        if (!username || !password) return;

        const res = await fetch('/api/usuarios', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password, rol })
        });
        const data = await res.json();
        if (data.success) {
            showToast('Usuario creado correctamente', 'success');
            formUsuario.reset();
            // Resetear selección visual de role cards al estado inicial
            formUsuario.querySelectorAll('.usr-role-card').forEach(c => c.classList.remove('selected'));
            const firstCard = formUsuario.querySelector('.usr-role-card');
            if (firstCard) firstCard.classList.add('selected');
            const hint = document.getElementById('usr-role-hint');
            if (hint) hint.textContent = roleHints['user'];
            cargarUsuarios();
        } else {
            Swal.fire('Error', data.error || 'No se pudo crear', 'error');
        }
    });
}

async function resetearPassword(username) {
    const { value: nueva } = await Swal.fire({
        title: `Restablecer contraseña`,
        html: `Define una nueva contraseña para <b>${escaparHTML(username)}</b>.<br><span class="text-xs text-slate-500">Mínimo 10 caracteres con mayúscula, minúscula, número y símbolo. Se le pedirá cambiarla al entrar.</span>`,
        input: 'password',
        inputplaceholder: 'Nueva contraseña',
        inputAttributes: { autocomplete: 'new-password' },
        showCancelButton: true,
        confirmButtonText: 'Guardar',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: '#7c3ae3',
        inputValidator: (v) => (!v || !v.trim()) ? 'La contraseña no puede estar vacía' : undefined
    });
    if (!nueva) return;
    try {
        const res = await fetch(`/api/usuarios/${encodeURIComponent(username)}/password`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: nueva })
        });
        const data = await res.json();
        if (data.success) {
            showToast('Contraseña restablecida correctamente', 'success');
        } else {
            Swal.fire('Error', data.error || 'No se pudo restablecer', 'error');
        }
    } catch (e) {
        Swal.fire('Error', 'Fallo de conexión', 'error');
    }
}

async function borrarUsuario(username) {
    const res = await Swal.fire({
        title: '¿Borrar usuario?', icon: 'warning', showCancelButton: true
    });
    if (res.isConfirmed) {
        const req = await fetch('/api/usuarios/' + encodeURIComponent(username), { method: 'DELETE' });
        const data = await req.json();
        if (data.success) cargarUsuarios();
        else Swal.fire('Error', data.error || 'Error al borrar', 'error');
    }
}

async function cargarEventos() {
    try {
        const res = await fetch('/api/eventos');
        const eventos = await res.json();
        const tbody = document.getElementById('tabla-eventos');
        if (!tbody) return;
        tbody.innerHTML = eventos.map(e => {
            const isDel = e.accion.includes('DELETE');
            const isAdd = e.accion.includes('ADD') || e.accion.includes('CREATE');
            let color = 'text-slate-600 dark:text-slate-400';
            if (isDel) color = 'text-red-500 font-bold';
            if (isAdd) color = 'text-emerald-500 font-bold';
            
            return `
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs">
                <td class="px-6 py-4 font-mono text-slate-500">${new Date(e.fecha).toLocaleString()}</td>
                <td class="px-6 py-4 font-bold text-slate-700 dark:text-slate-300">@${escaparHTML(e.usuario)}</td>
                <td class="px-6 py-4 ${color}">${escaparHTML(e.accion)}</td>
                <td class="px-6 py-4">${escaparHTML(e.info)}</td>
            </tr>
        `}).join('');
    } catch (e) {
        console.error('Error cargando eventos', e);
    }
}

// --- MANEJO PERFIL Y LOGOUT ---
function actualizarAvatarIndex() {
    const avatar = document.getElementById('nav-user-avatar');
    const icon = document.getElementById('nav-user-icon');
    if(avatar && icon) {
        if (usuarioActualFoto) {
            avatar.src = usuarioActualFoto;
            avatar.classList.remove('hidden');
            icon.classList.add('hidden');
        } else {
            avatar.src = '';
            avatar.classList.add('hidden');
            icon.classList.remove('hidden');
        }
    }
}

function toggleUserMenu() {
    const menu = document.getElementById('user-dropdown');
    if(menu) menu.classList.toggle('hidden');
}

// Cierra modal de perfil si se hace clic fuera del userMenu
document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[onclick="toggleUserMenu()"]');
    const dropdown = document.getElementById('user-dropdown');
    if (!btn && dropdown && !dropdown.contains(e.target)) {
        dropdown.classList.add('hidden');
    }
});

// ── Mi Perfil — sección completa (reemplaza el modal) ────────────────────────

let prfFotoTemporal = null;
let prfMustChange   = false;  // true si el usuario debe cambiar contraseña

function abrirModalPerfil() {
    // Redirige a la sección de perfil en lugar de abrir un modal
    const dropdown = document.getElementById('user-dropdown');
    if (dropdown) dropdown.classList.add('hidden');
    navigate('perfil');
}
// Alias para compatibilidad
function cerrarModalPerfil() { navigate('dashboard'); }

function initPerfilSection() {
    // Rellenar datos del usuario
    const username = localStorage.getItem('auth_username') || usuarioActualUsername || '—';
    const rol = localStorage.getItem('auth_rol') || usuarioActualRol || 'user';
    const foto = localStorage.getItem('auth_foto') || usuarioActualFoto || null;

    // Username display
    const unDisplay = document.getElementById('prf-username-display');
    if (unDisplay) unDisplay.textContent = username;

    // Role badge
    const rolBadge = document.getElementById('prf-rol-badge');
    if (rolBadge) {
        const rc = rol === 'superadmin' ? 'super' : rol === 'admin' ? 'admin' : 'user';
        const rl = rol === 'superadmin' ? '<i class="fa-solid fa-crown"></i> Super Admin' : rol === 'admin' ? '<i class="fa-solid fa-shield-halved"></i> Administrador' : '<i class="fa-solid fa-user"></i> Usuario Regular';
        rolBadge.innerHTML = `<span class="usr-role-badge usr-role-badge--${rc}" style="font-size:11px">${rl}</span>`;
    }

    // Avatar (foto o iniciales)
    const imgEl = document.getElementById('prf-preview-img');
    const initEl = document.getElementById('prf-avatar-initials');
    if (foto && imgEl && initEl) {
        imgEl.src = foto;
        imgEl.classList.remove('hidden');
        initEl.style.display = 'none';
    } else if (imgEl && initEl) {
        imgEl.classList.add('hidden');
        imgEl.src = '';
        initEl.style.display = 'flex';
        initEl.textContent = username.substring(0, 2).toUpperCase();
    }

    // Banner de cambio forzado
    const banner = document.getElementById('perfil-force-banner');
    if (banner) banner.classList.toggle('show', prfMustChange);

    // Reset form
    const form = document.getElementById('form-cambiar-pass');
    if (form) form.reset();
    updatePassStrength('');
    prfFotoTemporal = null;
    const saveFotoBtn = document.getElementById('prf-save-foto-btn');
    if (saveFotoBtn) saveFotoBtn.classList.add('hidden');
}

// Cambio de foto
document.getElementById('prf-input-foto')?.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
        prfFotoTemporal = ev.target.result;
        const imgEl = document.getElementById('prf-preview-img');
        const initEl = document.getElementById('prf-avatar-initials');
        if (imgEl && initEl) {
            imgEl.src = prfFotoTemporal;
            imgEl.classList.remove('hidden');
            initEl.style.display = 'none';
        }
        const saveFotoBtn = document.getElementById('prf-save-foto-btn');
        if (saveFotoBtn) saveFotoBtn.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
});

async function guardarFotoPerfil() {
    if (!prfFotoTemporal) return;
    try {
        const res = await fetch('/api/perfil', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
            body: JSON.stringify({ foto: prfFotoTemporal })
        });
        const data = await res.json();
        if (data.success) {
            usuarioActualFoto = data.foto;
            localStorage.setItem('auth_foto', data.foto || '');
            actualizarAvatarIndex();
            prfFotoTemporal = null;
            const saveFotoBtn = document.getElementById('prf-save-foto-btn');
            if (saveFotoBtn) saveFotoBtn.classList.add('hidden');
            showToast('Foto actualizada correctamente', 'success');
        } else {
            Swal.fire('Error', data.error || 'No se pudo guardar la foto', 'error');
        }
    } catch { Swal.fire('Error', 'Error de conexión', 'error'); }
}

// Indicador de fortaleza de contraseña — estándares modernos (OWASP 2024)
function updatePassStrength(val) {
    const fill  = document.getElementById('prf-strength-fill');
    const label = document.getElementById('prf-strength-label');
    if (!fill || !label) return;

    const actual  = document.getElementById('prf-pass-actual')?.value  || '';
    const confirm = document.getElementById('prf-pass-confirm')?.value || '';

    // ── Evaluación de cada requisito ─────────────────────────────────────
    const okLen   = val.length >= 10;
    const okUpper = /[A-Z]/.test(val);
    const okLower = /[a-z]/.test(val);
    const okNum   = /[0-9]/.test(val);
    const okSpec  = /[^a-zA-Z0-9]/.test(val);          // !@#$%^&*…
    const okDiff  = val.length > 0 && val !== actual;
    const okMatch = val.length > 0 && val === confirm;

    // ── Score 0–5 (solo los 5 requisitos de composición, no diff/match) ─
    const score = [okLen, okUpper, okLower, okNum, okSpec].filter(Boolean).length;

    const levels = [
        { pct:   0, color: '#e2e8f0', text: '' },
        { pct:  20, color: '#ef4444', text: 'Muy débil' },
        { pct:  40, color: '#f97316', text: 'Débil' },
        { pct:  60, color: '#eab308', text: 'Aceptable' },
        { pct:  80, color: '#3b82f6', text: 'Buena' },
        { pct: 100, color: '#10b981', text: '✓ Fuerte' },
    ];
    const lv = val.length === 0 ? levels[0] : levels[score];
    fill.style.width           = lv.pct + '%';
    fill.style.backgroundColor = lv.color;
    label.textContent          = lv.text;
    label.style.color          = lv.color;

    // ── Marcar cada requisito visualmente ────────────────────────────────
    const setReq = (id, ok) => {
        const el = document.getElementById(id);
        if (!el) return;
        const active = val.length > 0;
        el.classList.toggle('ok',   active && ok);
        el.classList.toggle('fail', active && !ok);
        if (!active) { el.classList.remove('ok', 'fail'); }
    };
    setReq('req-len',   okLen);
    setReq('req-upper', okUpper);
    setReq('req-lower', okLower);
    setReq('req-num',   okNum);
    setReq('req-spec',  okSpec);
    setReq('req-diff',  okDiff);
    setReq('req-match', okMatch);
}

// Alternar visibilidad de contraseña
function togglePassVis(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;
    const isText = input.type === 'text';
    input.type = isText ? 'password' : 'text';
    const icon = btn.querySelector('i');
    if (icon) { icon.className = isText ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash'; }
}

// Submit formulario cambio de contraseña
document.getElementById('form-cambiar-pass')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const actual   = document.getElementById('prf-pass-actual').value;
    const nueva    = document.getElementById('prf-pass-nueva').value;
    const confirma = document.getElementById('prf-pass-confirm').value;

    if (!actual) return Swal.fire('Campo requerido', 'Introduce tu contraseña actual.', 'warning');
    if (nueva.length < 10)         return Swal.fire('Contraseña débil', 'La nueva contraseña debe tener al menos 10 caracteres.', 'warning');
    if (!/[A-Z]/.test(nueva))      return Swal.fire('Contraseña débil', 'Incluye al menos una letra mayúscula (A–Z).', 'warning');
    if (!/[a-z]/.test(nueva))      return Swal.fire('Contraseña débil', 'Incluye al menos una letra minúscula (a–z).', 'warning');
    if (!/[0-9]/.test(nueva))      return Swal.fire('Contraseña débil', 'Incluye al menos un número (0–9).', 'warning');
    if (!/[^a-zA-Z0-9]/.test(nueva)) return Swal.fire('Contraseña débil', 'Incluye al menos un carácter especial (!@#$%…).', 'warning');
    if (nueva !== confirma)        return Swal.fire('No coinciden', 'La nueva contraseña y su confirmación no son iguales.', 'error');
    if (nueva === actual)          return Swal.fire('Sin cambios', 'La nueva contraseña debe ser diferente a la actual.', 'info');

    try {
        const res = await fetch('/api/perfil', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
            body: JSON.stringify({ currentPassword: actual, password: nueva })
        });
        const data = await res.json();
        if (data.success) {
            const eraObligatorio = prfMustChange;
            prfMustChange = false;
            showToast('Contraseña actualizada correctamente', 'success');
            document.getElementById('form-cambiar-pass').reset();
            updatePassStrength('');
            // Ocultar banner de primer login si estaba activo
            const banner = document.getElementById('perfil-force-banner');
            if (banner) banner.classList.remove('show');
            // Si el cambio era obligatorio, el servidor aún no había entregado los datos:
            // cargarlos ahora y pasar al panel
            if (eraObligatorio || !datosYaCargados) {
                await inicializarApp();
                conectarTiempoReal();
                setTimeout(() => navigate('dashboard'), 800);
            }
        } else {
            Swal.fire('Error', data.error || 'No se pudo cambiar la contraseña', 'error');
        }
    } catch { Swal.fire('Error', 'Error de conexión', 'error'); }
});

// Actualizar requisitos en tiempo real al escribir en confirmar
document.getElementById('prf-pass-confirm')?.addEventListener('input', function() {
    const nueva = document.getElementById('prf-pass-nueva')?.value || '';
    updatePassStrength(nueva);
});

async function cerrarSesion() {
    try {
        await fetch('/api/logout', { method: 'POST' });
    } catch(e) {}
    
    authToken = null;
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_rol');
    localStorage.removeItem('auth_username');
    localStorage.removeItem('auth_foto');
    clearTimeout(inactividadTimer);
    
    window.location.reload();
}

// ARRANQUE
initTheme();

// Comprobar si hay sesión activa por LocalStorage auto-login
// Se verifica con el servidor que el token sigue siendo válido antes de ocultar el login
async function verificarSesionAlArranque() {
    if (!authToken) return; // No hay token guardado, mostrar login normalmente
    
    try {
        // 1. ¿Sigue viva la sesión? Usuario, rol y cambio de contraseña pendiente se
        //    toman del servidor, no de localStorage (que cualquiera puede modificar).
        const ses = await originalFetch('/api/sesion', {
            headers: { 'Authorization': 'Bearer ' + authToken }
        });
        if (ses.status === 401) {
            // Sesión caducada o cerrada — limpiar y mostrar login
            console.log('[Arranque] La sesión guardada ya no es válida. Solicitando nueva sesión.');
            authToken = null;
            localStorage.removeItem('auth_token');
            localStorage.removeItem('auth_rol');
            localStorage.removeItem('auth_username');
            localStorage.removeItem('auth_foto');
            // El login ya es visible por defecto, no hacer nada más
            return;
        }
        if (!ses.ok) return;
        const infoSesion = await ses.json();
        usuarioActualUsername = infoSesion.username;
        usuarioActualRol = infoSesion.rol;
        usuarioActualFoto = infoSesion.foto || null;
        localStorage.setItem('auth_username', usuarioActualUsername);
        localStorage.setItem('auth_rol', usuarioActualRol);
        prfMustChange = infoSesion.mustChangePassword === true;

        if (prfMustChange) {
            // Cambio de contraseña pendiente: solo el perfil hasta que la cambie
            document.getElementById('auth-overlay').classList.add('hidden');
            const dropUser = document.getElementById('dropdown-username');
            if (dropUser) dropUser.innerText = usuarioActualUsername;
            actualizarAvatarIndex();
            resetInactividad();
            aplicarRestriccionesRol();
            navigate('perfil');
            return;
        }

        // 2. Cargar los datos
        const test = await originalFetch('/api/datos', {
            headers: { 'Authorization': 'Bearer ' + authToken }
        });

        if (test.ok) {
            // Sesión válida, cargar la app
            const data = await test.json();
            clientes = data.clientes || [];
            facturas = data.facturas || [];
            migrarFechasAISO(facturas); // Migrar fechas antiguas d/m/aaaa → ISO
            // Versión para el control de concurrencia (antes no se guardaba aquí y, tras
            // recargar la página, los guardados se aceptaban aunque pisaran a otro usuario)
            datosVersion = data.version ?? datosVersion;
            datosYaCargados = true; // ✅ Datos cargados, ya es seguro guardar
            cargarPresupuestosDelServidor();

            document.getElementById('auth-overlay').classList.add('hidden');
            
            const dropUser = document.getElementById('dropdown-username');
            const dropRole = document.getElementById('dropdown-role');
            if (dropUser) dropUser.innerText = usuarioActualUsername;
            if (dropRole) dropRole.innerText = usuarioActualRol;
            actualizarAvatarIndex();
            
            resetInactividad();
            aplicarRestriccionesRol();
            
            // Cargar UI con los datos ya obtenidos
            actualizarTablas();
            actualizarDashboard();
            agregarLinea();
            conectarTiempoReal();
        }
    } catch(e) {
        // Error de red — el servidor puede estar arrancando aún
        console.warn('[Arranque] No se pudo contactar con el servidor. Mostrando login.');
        authToken = null;
        localStorage.removeItem('auth_token');
    }
}

verificarSesionAlArranque();

// ============================================================
// --- EXPORTACIÓN MASIVA DE FACTURAS (ZIP con PDFs) ---
// ============================================================

function togglePanelExportacion() {
    const panel = document.getElementById('panel-exportacion');
    const btn = document.getElementById('btn-toggle-exportacion');
    const oculto = panel.classList.contains('hidden');

    if (oculto) {
        panel.classList.remove('hidden');
        btn.classList.add('bg-emerald-700');
        btn.innerHTML = '<i class="fa-solid fa-xmark"></i> Cerrar';
        inicializarSelectoresExportacion();
    } else {
        panel.classList.add('hidden');
        btn.classList.remove('bg-emerald-700');
        btn.innerHTML = '<i class="fa-solid fa-file-zipper"></i> Exportar lote';
    }
}

function inicializarSelectoresExportacion() {
    // Años disponibles (de las facturas existentes)
    const aniosSet = new Set();
    facturas.forEach(f => {
        const s = String(f.fecha || '').trim();
        // ISO: YYYY-MM-DD → año = parte[0]
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            aniosSet.add(s.split('-')[0]);
        } else {
            // Retro-compatibilidad: d/m/aaaa → año = parte[2]
            const p = s.split('/');
            if (p.length === 3) aniosSet.add(p[2]);
        }
    });
    const aniosOrdenados = [...aniosSet].sort((a, b) => b - a);

    const selMesAnio = document.getElementById('export-mes-anio');
    const selAnio = document.getElementById('export-anio');
    const anioActual = new Date().getFullYear();

    // Si no hay facturas, poner el año actual como opción mínima
    const opcionesAnio = aniosOrdenados.length > 0 ? aniosOrdenados : [String(anioActual)];
    const optionsHtml = opcionesAnio.map(a => `<option value="${a}">${a}</option>`).join('');
    selMesAnio.innerHTML = optionsHtml;
    selAnio.innerHTML = optionsHtml;

    // Mes actual por defecto
    const mesActual = new Date().getMonth() + 1;
    document.getElementById('export-mes').value = mesActual;

    // Clientes disponibles
    const selCliente = document.getElementById('export-cliente');
    // Solo clientes que tienen facturas
    const nifConFacturas = new Set(facturas.map(f => f.cliente.nif));
    const clientesConFacturas = clientes.filter(c => nifConFacturas.has(c.nif));
    selCliente.innerHTML = clientesConFacturas.length > 0
        ? clientesConFacturas.map(c => `<option value="${escaparHTML(c.nif)}">${escaparHTML(c.nombre)} (${escaparHTML(c.nif)})</option>`).join('')
        : '<option value="">— Sin clientes con facturas —</option>';

    // Actualizar contador al cambiar selects
    ['export-mes', 'export-mes-anio', 'export-anio', 'export-cliente'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('change', actualizarContadorExport);
    });
    actualizarContadorExport();
}

let tabExportActual = 'mes';

function seleccionarTabExport(tab) {
    tabExportActual = tab;
    document.querySelectorAll('.tab-export-btn').forEach(btn => {
        btn.classList.remove('bg-purple-600', 'text-white', 'shadow-md');
        btn.classList.add('bg-slate-100', 'dark:bg-slate-800', 'text-slate-500');
    });
    document.getElementById(`tab-export-${tab}`).classList.add('bg-purple-600', 'text-white', 'shadow-md');
    document.getElementById(`tab-export-${tab}`).classList.remove('bg-slate-100', 'dark:bg-slate-800', 'text-slate-500');

    document.querySelectorAll('.panel-export-content').forEach(p => p.classList.add('hidden'));
    document.getElementById(`panel-export-${tab}`).classList.remove('hidden');

    actualizarContadorExport();
}

function obtenerFacturasFiltradas() {
    if (tabExportActual === 'mes') {
        const mes = parseInt(document.getElementById('export-mes').value);
        const anio = document.getElementById('export-mes-anio').value;
        return facturas.filter(f => {
            const s = String(f.fecha || '').trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
                // ISO: YYYY-MM-DD
                return parseInt(s.split('-')[1], 10) === mes && s.split('-')[0] === anio;
            }
            // Retro-compatibilidad
            const p = s.split('/');
            return p.length === 3 && parseInt(p[1]) === mes && p[2] === anio;
        });
    }
    if (tabExportActual === 'anio') {
        const anio = document.getElementById('export-anio').value;
        return facturas.filter(f => {
            const s = String(f.fecha || '').trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split('-')[0] === anio;
            // Retro-compatibilidad
            const p = s.split('/');
            return p.length === 3 && p[2] === anio;
        });
    }
    if (tabExportActual === 'cliente') {
        const nif = document.getElementById('export-cliente').value;
        return facturas.filter(f => f.cliente.nif === nif);
    }
    return [];
}

function actualizarContadorExport() {
    const filtradas = obtenerFacturasFiltradas();
    const cont = document.getElementById('export-contador');
    const txt = document.getElementById('export-contador-txt');
    cont.classList.remove('hidden');
    if (filtradas.length === 0) {
        txt.innerHTML = '<span class="text-amber-500 font-semibold">No hay facturas para los filtros seleccionados.</span>';
    } else {
        txt.innerHTML = `Se exportarán <strong class="text-emerald-600">${filtradas.length} factura${filtradas.length !== 1 ? 's' : ''}</strong> en un archivo ZIP.`;
    }
}

async function lanzarExportacion(modo) {
    const facturasFiltradas = obtenerFacturasFiltradas();

    if (facturasFiltradas.length === 0) {
        Swal.fire({
            title: 'Sin resultados',
            text: 'No hay facturas para los filtros seleccionados.',
            icon: 'warning',
            confirmButtonColor: '#059669'
        });
        return;
    }

    // Nombre del ZIP
    let nombreZip = 'Facturas';
    if (modo === 'mes') {
        const mesesNombres = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
        const mes = parseInt(document.getElementById('export-mes').value);
        const anio = document.getElementById('export-mes-anio').value;
        nombreZip = `Facturas_${mesesNombres[mes-1]}_${anio}`;
    } else if (modo === 'anio') {
        const anio = document.getElementById('export-anio').value;
        nombreZip = `Facturas_${anio}`;
    } else if (modo === 'cliente') {
        const nif = document.getElementById('export-cliente').value;
        const cli = clientes.find(c => c.nif === nif);
        nombreZip = `Facturas_${cli ? cli.nombre.replace(/[^a-zA-Z0-9_\-]/g, '_') : nif}`;
    }

    // Mostrar progreso
    Swal.fire({
        title: 'Generando ZIP...',
        html: `<p class="text-slate-500">Procesando <strong>${facturasFiltradas.length}</strong> factura(s). Por favor espera.</p>
               <div id="swal-progress-bar" style="height:6px;background:#d1fae5;border-radius:9999px;margin-top:12px;overflow:hidden;">
                 <div id="swal-progress-fill" style="height:100%;width:0%;background:#059669;border-radius:9999px;transition:width 0.3s;"></div>
               </div>`,
        allowOutsideClick: false,
        showConfirmButton: false,
        didOpen: () => Swal.showLoading()
    });

    const zip = new JSZip();
    const carpeta = zip.folder('Facturas_MYL');

    for (let i = 0; i < facturasFiltradas.length; i++) {
        const f = facturasFiltradas[i];

        // Actualizar barra de progreso
        const pct = Math.round(((i) / facturasFiltradas.length) * 100);
        const fill = document.getElementById('swal-progress-fill');
        if (fill) fill.style.width = pct + '%';

        const html = await generarHTMLFactura(f);
        const tempDiv = document.createElement('div');
        tempDiv.style.cssText = 'position:absolute;left:-9999px;top:0;width:800px;background:white;z-index:-1;';
        tempDiv.innerHTML = html;
        document.body.appendChild(tempDiv);

        // Esperar a que carguen imágenes
        const imgs = tempDiv.querySelectorAll('img');
        if (imgs.length > 0) {
            await Promise.all(Array.from(imgs).map(img => {
                if (img.complete) return Promise.resolve();
                return new Promise(r => { img.onload = r; img.onerror = r; });
            }));
        }
        await new Promise(r => setTimeout(r, 200));

        const element = tempDiv.querySelector('#invoice-render') || tempDiv;
        try {
            const pdfBlob = await html2pdf().set({
                margin: [5, 5, 5, 5],
                filename: `Factura_${numeroVisible(f)}.pdf`,
                image: { type: 'jpeg', quality: 0.95 },
                html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff' },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
            }).from(element).outputPdf('blob');

            carpeta.file(`Factura_${numeroVisible(f)}_${f.cliente.nombre.replace(/[^a-zA-Z0-9_\-]/g, '_')}.pdf`, pdfBlob);
        } catch(err) {
            console.error(`Error generando PDF para factura ${numeroVisible(f)}:`, err);
        } finally {
            document.body.removeChild(tempDiv);
        }
    }

    // Barra al 100%
    const fill = document.getElementById('swal-progress-fill');
    if (fill) fill.style.width = '100%';
    await new Promise(r => setTimeout(r, 300));

    // Generar y descargar el ZIP
    try {
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${nombreZip}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        Swal.fire({
            title: '¡ZIP descargado!',
            html: `Se han exportado <strong>${facturasFiltradas.length}</strong> factura(s) correctamente.`,
            icon: 'success',
            confirmButtonColor: '#059669',
            timer: 3500,
            showConfirmButton: false
        });
    } catch(err) {
        console.error('Error generando ZIP:', err);
        Swal.fire('Error', 'No se pudo generar el archivo ZIP.', 'error');
    }
}

// ═══════════════════════════════════════════════
// MÓDULO DE PRESUPUESTOS
// ═══════════════════════════════════════════════

// Cargar presupuestos desde el servidor
async function cargarPresupuestosDelServidor() {
    try {
        const res = await fetch('/api/presupuestos');
        if (res.ok) {
            const data = await res.json();
            // Solo actualizar si la respuesta es un array válido — nunca borrar con un error
            if (Array.isArray(data)) { presupuestos = data; migrarFechasAISO(presupuestos); presupuestosCargados = true; }
        }
        // Si la respuesta no es ok (401, 500…) conservar los presupuestos que ya hay en memoria
    } catch(e) {
        // Error de red: NO tocar presupuestos — mantener lo que haya en memoria
        console.warn('[Presupuestos] Fallo de carga (manteniendo datos en memoria):', e.message);
    }
}

// Devuelve { ok, error }
async function guardarPresupuestosEnServidor() {
    if (!authToken) return { ok: false, error: 'No hay sesión activa. Vuelve a iniciar sesión.' };
    if (!presupuestosCargados) {
        return { ok: false, error: 'Los presupuestos aún no se han cargado del servidor. Recarga la página e inténtalo de nuevo.' };
    }
    try {
        const res = await fetch('/api/presupuestos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(presupuestos)
        });
        if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            return { ok: false, error: data.error || `El servidor rechazó el guardado (error ${res.status}).` };
        }
        return { ok: true };
    } catch(e) {
        console.error('[Presupuestos] Error guardando:', e.message);
        return { ok: false, error: 'No se pudo conectar con el servidor. Comprueba la red e inténtalo de nuevo.' };
    }
}

// Líneas del formulario de presupuesto
let lineasPresupuestoCount = 0;
let presupuestoEnEdicionIndex = null;

function agregarLineaPresupuesto() {
    lineasPresupuestoCount++;
    const tbody = document.getElementById('lineas-presupuesto');
    const tr = document.createElement('tr');
    tr.id = `linea-pres-${lineasPresupuestoCount}`;
    tr.className = 'group animate-in fade-in';
    tr.innerHTML = `
        <td class="py-4">
            <input type="text" class="desc-linea-pres w-full bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-200 placeholder-slate-600 font-medium" placeholder="Descripción del servicio..." required>
        </td>
        <td class="py-4 text-right">
            <div class="flex items-center justify-end gap-1">
                <input type="number" step="0.01" class="imp-linea-pres w-24 bg-transparent border-none text-right focus:ring-0 text-slate-900 dark:text-white font-bold" placeholder="0.00" oninput="calcularTotalesPresupuesto()" required>
                <span class="text-slate-400 dark:text-slate-500 font-bold">€</span>
            </div>
        </td>
        <td class="py-4 text-center">
            <button type="button" onclick="eliminarLineaPresupuesto(${lineasPresupuestoCount})" class="text-slate-600 hover:text-red-500 transition-all opacity-0 group-hover:opacity-100">
                <i class="fa-solid fa-trash-can"></i>
            </button>
        </td>
    `;
    tbody.appendChild(tr);
}

function eliminarLineaPresupuesto(id) {
    const el = document.getElementById(`linea-pres-${id}`);
    if (el) el.remove();
    calcularTotalesPresupuesto();
}

function calcularTotalesPresupuesto() {
    let subtotal = 0;
    document.querySelectorAll('.imp-linea-pres').forEach(input => subtotal += parseFloat(input.value) || 0);
    const ivaPorcentaje = parseFloat(document.getElementById('pres-iva-porcentaje').value) || 0;
    const iva = subtotal * (ivaPorcentaje / 100);
    const total = subtotal + iva;
    document.getElementById('pres-subtotal').innerText = subtotal.toFixed(2) + ' €';
    document.getElementById('pres-iva').innerText = iva.toFixed(2) + ' €';
    document.getElementById('pres-total').innerText = total.toFixed(2) + ' €';
    return { subtotal, iva, total };
}

function renderSelectClientesPresupuesto() {
    const select = document.getElementById('pres-cliente');
    const valorActual = select.value;
    select.innerHTML = '<option value="">-- Elige un cliente --</option>' +
        clientes.map((c, i) => `<option value="${i}">${escaparHTML(c.nombre)} (${escaparHTML(c.nif)})</option>`).join('');
    select.value = valorActual;
}

// Submit del formulario de presupuesto
document.getElementById('form-presupuesto').addEventListener('submit', async function(e) {
    e.preventDefault();
    // Asegurar que trabajamos sobre la lista real (si no, el id y el guardado partirían de una lista vacía)
    if (!presupuestosCargados) await cargarPresupuestosDelServidor();
    if (!presupuestosCargados) return avisarErrorGuardado('No se ha guardado el presupuesto', 'No se pudieron cargar los presupuestos del servidor.');
    const indexCli = document.getElementById('pres-cliente').value;
    if (!indexCli && indexCli !== 0) return Swal.fire('Error', 'Debes seleccionar un cliente.', 'warning');

    const conceptos = [];
    const descs = document.querySelectorAll('.desc-linea-pres');
    const imps = document.querySelectorAll('.imp-linea-pres');
    if (descs.length === 0) return Swal.fire('Sin líneas', 'Añade al menos un concepto al presupuesto.', 'info');
    for (let i = 0; i < descs.length; i++) {
        conceptos.push({ descripcion: descs[i].value, importe: parseFloat(imps[i].value) || 0 });
    }

    const { subtotal, iva, total } = calcularTotalesPresupuesto();
    const ivaPorcentaje = parseFloat(document.getElementById('pres-iva-porcentaje').value) || 0;

    if (presupuestoEnEdicionIndex !== null) {
        presupuestos[presupuestoEnEdicionIndex].cliente = { ...clientes[indexCli] };
        presupuestos[presupuestoEnEdicionIndex].conceptos = conceptos;
        presupuestos[presupuestoEnEdicionIndex].subtotal = subtotal;
        presupuestos[presupuestoEnEdicionIndex].iva = iva;
        presupuestos[presupuestoEnEdicionIndex].ivaPorcentaje = ivaPorcentaje;
        presupuestos[presupuestoEnEdicionIndex].total = total;
    } else {
        presupuestos.push({
            id: presupuestos.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1,
            fecha: new Date().toISOString().split('T')[0], // ISO YYYY-MM-DD
            cliente: { ...clientes[indexCli] },
            conceptos, subtotal, iva, ivaPorcentaje, total
        });
    }

    const rp = await guardarPresupuestosEnServidor();
    if (!rp.ok) {
        // Volver a la lista del servidor; el formulario conserva lo escrito para reintentar
        await cargarPresupuestosDelServidor();
        return avisarErrorGuardado('No se ha guardado el presupuesto', rp.error);
    }

    Swal.fire({
        title: presupuestoEnEdicionIndex !== null ? 'Presupuesto Actualizado' : 'Presupuesto Guardado',
        text: 'El presupuesto se ha guardado correctamente.',
        icon: 'success',
        confirmButtonColor: '#7c3ae3'
    }).then(() => {
        this.reset();
        document.getElementById('lineas-presupuesto').innerHTML = '';
        lineasPresupuestoCount = 0;
        presupuestoEnEdicionIndex = null;
        document.getElementById('btn-emitir-presupuesto').innerHTML = 'GUARDAR PRESUPUESTO <i class="fa-solid fa-paper-plane ml-2"></i>';
        navigate('presupuestos', document.querySelectorAll('.nav-btn')[3]);
    });
});

function cancelarPresupuesto() {
    document.getElementById('form-presupuesto').reset();
    document.getElementById('lineas-presupuesto').innerHTML = '';
    lineasPresupuestoCount = 0;
    presupuestoEnEdicionIndex = null;
    document.getElementById('btn-emitir-presupuesto').innerHTML = 'GUARDAR PRESUPUESTO <i class="fa-solid fa-paper-plane ml-2"></i>';
    navigate('presupuestos', document.querySelectorAll('.nav-btn')[3]);
}

// Renderizar tabla de presupuestos
function renderTablaPresupuestos() {
    const tbody = document.getElementById('tabla-presupuestos');
    if (!tbody) return;
    const ordenados = [...presupuestos].reverse();

    // Helper para el badge de estado
    const badgeEstado = (estado) => {
        const cfg = {
            'pendiente':  { cls: 'bg-amber-500/10  text-amber-400  border-amber-500/30',  icon: 'fa-clock',         label: 'Pendiente'  },
            'aceptado':   { cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30', icon: 'fa-circle-check', label: 'Aceptado'   },
            'rechazado':  { cls: 'bg-red-500/10     text-red-400     border-red-500/30',     icon: 'fa-circle-xmark', label: 'Rechazado'  }
        };
        const b = cfg[estado] || cfg['pendiente'];
        return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${b.cls}"><i class="fa-solid ${b.icon}"></i>${b.label}</span>`;
    };

    tbody.innerHTML = ordenados.map((p, i) => {
        const indexReal = presupuestos.length - 1 - i;
        const estado = p.estado || 'pendiente';
        const isPendiente = estado === 'pendiente';

        // Botones de acción — máximo 3 visibles + dropdown "···" para secundarios
        // PENDIENTE: [Aceptar] [Vista previa] [···→ Editar, PDF, Rechazar, Borrar]
        // NO PENDIENTE: [Vista previa] [PDF] [···→ Borrar]
        const menuId = `pres-menu-${indexReal}`;
        if (isPendiente) {
            const dropItems = `
                <button class="pm-item" onclick="editarPresupuesto(${indexReal});closePresMenu()"><i class="fa-solid fa-pen"></i>Editar</button>
                <button class="pm-item" onclick="descargarPDFPresupuesto(${indexReal});closePresMenu()"><i class="fa-solid fa-file-pdf"></i>Descargar PDF</button>
                <hr class="pm-sep">
                <button class="pm-item warn" onclick="rechazarPresupuesto(${indexReal});closePresMenu()"><i class="fa-solid fa-circle-xmark"></i>Rechazar</button>
                <button class="pm-item danger" onclick="borrarPresupuesto(${indexReal});closePresMenu()"><i class="fa-solid fa-trash-can"></i>Eliminar</button>`;
            return `
            <tr class="group hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                <td class="px-4 py-3 font-mono text-purple-500 dark:text-purple-400 font-bold text-xs whitespace-nowrap">P-${String(p.id).padStart(3, '0')}</td>
                <td class="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">${formatFechaES(p.fecha)}</td>
                <td class="px-4 py-3 min-w-0">
                    <p class="font-semibold text-slate-900 dark:text-white text-sm truncate">${escaparHTML(p.cliente.nombre)}</p>
                    <p class="text-[10px] text-slate-400 font-mono truncate">${escaparHTML(p.cliente.nif)}</p>
                </td>
                <td class="px-4 py-3 text-right">
                    <p class="font-bold text-slate-900 dark:text-white text-sm whitespace-nowrap">${p.total.toFixed(2)}€</p>
                    <p class="text-[10px] text-slate-400">Base ${p.subtotal.toFixed(2)}€</p>
                </td>
                <td class="px-4 py-3 text-center">${badgeEstado(estado)}</td>
                <td class="px-4 py-3">
                    <div class="flex justify-center gap-1 items-center">
                        <button onclick="aceptarPresupuesto(${indexReal})" class="btn-icon success" title="Aceptar — convertir en factura"><i class="fa-solid fa-circle-check"></i></button>
                        <button onclick="verVistaPreviaPresupuesto(${indexReal})" class="btn-icon" title="Vista Previa"><i class="fa-solid fa-eye"></i></button>
                        <div class="pres-menu-wrap" id="${menuId}-wrap">
                            <button class="btn-icon pm-trigger" onclick="togglePresMenu('${menuId}')" title="Más acciones"><i class="fa-solid fa-ellipsis-vertical"></i></button>
                            <div class="pres-menu" id="${menuId}">${dropItems}</div>
                        </div>
                    </div>
                </td>
            </tr>
            `;
        } else {
            const dropItems = `
                <button class="pm-item danger" onclick="borrarPresupuesto(${indexReal});closePresMenu()"><i class="fa-solid fa-trash-can"></i>Eliminar</button>`;
            return `
            <tr class="group hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${estado === 'rechazado' ? 'opacity-60' : ''}">
                <td class="px-4 py-3 font-mono text-purple-500 dark:text-purple-400 font-bold text-xs whitespace-nowrap">P-${String(p.id).padStart(3, '0')}</td>
                <td class="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">${formatFechaES(p.fecha)}</td>
                <td class="px-4 py-3 min-w-0">
                    <p class="font-semibold text-slate-900 dark:text-white text-sm truncate">${escaparHTML(p.cliente.nombre)}</p>
                    <p class="text-[10px] text-slate-400 font-mono truncate">${escaparHTML(p.cliente.nif)}</p>
                </td>
                <td class="px-4 py-3 text-right">
                    <p class="font-bold text-slate-900 dark:text-white text-sm whitespace-nowrap">${p.total.toFixed(2)}€</p>
                    <p class="text-[10px] text-slate-400">Base ${p.subtotal.toFixed(2)}€</p>
                </td>
                <td class="px-4 py-3 text-center">${badgeEstado(estado)}</td>
                <td class="px-4 py-3">
                    <div class="flex justify-center gap-1 items-center">
                        <button onclick="verVistaPreviaPresupuesto(${indexReal})" class="btn-icon" title="Vista Previa"><i class="fa-solid fa-eye"></i></button>
                        <button onclick="descargarPDFPresupuesto(${indexReal})" class="btn-icon" title="Descargar PDF"><i class="fa-solid fa-file-pdf"></i></button>
                        <div class="pres-menu-wrap" id="${menuId}-wrap">
                            <button class="btn-icon pm-trigger" onclick="togglePresMenu('${menuId}')" title="Más acciones"><i class="fa-solid fa-ellipsis-vertical"></i></button>
                            <div class="pres-menu" id="${menuId}">${dropItems}</div>
                        </div>
                    </div>
                </td>
            </tr>
            `;
        }
    }).join('') || '<tr><td colspan="6" class="p-8 text-center text-slate-600 italic">Aún no hay presupuestos registrados.</td></tr>';
    staggerRows(tbody, 30);
}

// ── Dropdown menu helpers para tabla de presupuestos (portal en body) ────────
// El portal vive directamente en <body> para escapar de cualquier
// transform/stacking-context creado por staggerRows o fade-in.
let _presMenuPortal = null;
function _getPresMenuPortal() {
    if (!_presMenuPortal) {
        _presMenuPortal = document.createElement('div');
        _presMenuPortal.id = 'pres-menu-portal';
        _presMenuPortal.className = 'pres-menu';
        document.body.appendChild(_presMenuPortal);
    }
    return _presMenuPortal;
}

function togglePresMenu(id) {
    const sourceMenu = document.getElementById(id);
    if (!sourceMenu) return;
    const portal = _getPresMenuPortal();
    const isOpen = portal.style.display === 'flex' && portal.dataset.sourceId === id;
    closePresMenu();
    if (!isOpen) {
        portal.innerHTML = sourceMenu.innerHTML;
        portal.dataset.sourceId = id;
        const trigger = document.getElementById(id + '-wrap')?.querySelector('.pm-trigger');
        if (trigger) {
            const tr = trigger.getBoundingClientRect();
            portal.style.top = (tr.bottom + 6) + 'px';
            portal.style.right = (window.innerWidth - tr.right) + 'px';
            portal.style.left = 'auto';
            portal.style.display = 'flex';
            requestAnimationFrame(() => {
                const mr = portal.getBoundingClientRect();
                if (mr.bottom > window.innerHeight - 8) {
                    portal.style.top = (tr.top - mr.height - 6) + 'px';
                }
            });
        }
    }
}
function closePresMenu() {
    const p = document.getElementById('pres-menu-portal');
    if (p) { p.style.display = 'none'; p.dataset.sourceId = ''; }
}
// cerrar al hacer click fuera
document.addEventListener('click', (e) => {
    if (!e.target.closest('.pres-menu-wrap') && !e.target.closest('#pres-menu-portal')) closePresMenu();
});

// Búsqueda en tiempo real en tabla de presupuestos
const busquedaPresupuestoInput = document.getElementById('busqueda-presupuesto');
if (busquedaPresupuestoInput) {
    busquedaPresupuestoInput.addEventListener('input', function(e) {
        const query = e.target.value.toLowerCase();
        document.querySelectorAll('#tabla-presupuestos tr').forEach(f => {
            f.style.display = f.innerText.toLowerCase().includes(query) ? '' : 'none';
        });
    });
}

// Generar HTML de presupuesto (reutiliza la misma plantilla de factura con etiqueta PRESUPUESTO)
function generarHTMLPresupuesto(p) {
    // Reutiliza la función de factura pero pasando un objeto con tipo sobreescrito
    const doc = Object.assign({}, p, { _tipo: 'PRESUPUESTO', _ref: `PRES-${String(p.id).padStart(3, '0')}` });
    return `
        <div id="presupuesto-render" style="padding: 40px; background: white; color: #334155; font-family: sans-serif; width: 800px; max-width: 100%; box-sizing: border-box; margin: 0 auto;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 50px;">
                <div style="flex-grow: 1;">
                    <img src="logo-myl.png" style="height: 60px; margin-bottom: 10px;">
                    <p style="margin: 0; font-size: 14px; color: #64748b; font-weight: bold; letter-spacing: 0.05em;">EXPRESS LOGíSTICA</p>
                </div>
                <div style="text-align: right;">
                    <h2 style="margin: 0; font-size: 20px;">PRESUPUESTO</h2>
                    <p style="margin: 5px 0; font-size: 16px; font-weight: bold; color: #1e293b;">#PRES-${String(p.id).padStart(3, '0')}</p>
                    <p style="margin: 0; font-size: 12px; color: #64748b;">Fecha: ${formatFechaES(p.fecha)}</p>
                </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 50px;">
                <div>
                    <h4 style="border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 10px; font-size: 12px; color: #94a3b8; text-transform: uppercase;">EMISOR</h4>
                    <p style="margin: 0; font-weight: bold;">Myl Express Log&#237;stica S.L.</p>
                    <p style="margin: 2px 0; font-size: 13px;">CIF: B26658302</p>
                    <p style="margin: 2px 0; font-size: 13px;">Calle Mercurio 5</p>
                    <p style="margin: 2px 0; font-size: 13px;">45200 Illescas (Toledo)</p>
                </div>
                <div>
                    <h4 style="border-bottom: 1px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 10px; font-size: 12px; color: #94a3b8; text-transform: uppercase;">CLIENTE</h4>
                    <p style="margin: 0; font-weight: bold;">${escaparHTML(p.cliente.nombre)}</p>
                    <p style="margin: 2px 0; font-size: 13px;">NIF/CIF: ${escaparHTML(p.cliente.nif)}</p>
                    <p style="margin: 2px 0; font-size: 13px;">${escaparHTML(p.cliente.dir)}</p>
                    <p style="margin: 2px 0; font-size: 13px;">${escaparHTML(p.cliente.cp)} ${escaparHTML(p.cliente.pob)}</p>
                </div>
            </div>

            <table style="width: 100%; border-collapse: collapse; margin-bottom: 50px;">
                <thead>
                    <tr style="background: #f8fafc; border-bottom: 2px solid #e2e8f0;">
                        <th style="padding: 12px; text-align: left; font-size: 12px; color: #64748b; text-transform: uppercase;">Descripción</th>
                        <th style="padding: 12px; text-align: right; font-size: 12px; color: #64748b; text-transform: uppercase;">Importe</th>
                    </tr>
                </thead>
                <tbody>
                    ${p.conceptos.map(l => `
                        <tr style="border-bottom: 1px solid #f1f5f9;">
                            <td style="padding: 15px 12px; font-size: 14px;">${escaparHTML(l.descripcion)}</td>
                            <td style="padding: 15px 12px; text-align: right; font-size: 14px; font-weight: bold;">${l.importe.toFixed(2)}€</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div style="display: flex; justify-content: flex-end;">
                <div style="width: 250px;">
                    <div style="display: flex; justify-content: space-between; padding: 5px 0;">
                        <span style="font-size: 14px; color: #64748b;">Base Imponible</span>
                        <span style="font-size: 14px; font-weight: bold;">${p.subtotal.toFixed(2)}€</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; padding: 5px 0;">
                        <span style="font-size: 14px; color: #64748b;">IVA (${p.ivaPorcentaje !== undefined ? p.ivaPorcentaje : 21}%)</span>
                        <span style="font-size: 14px; font-weight: bold;">${p.iva.toFixed(2)}€</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; padding: 15px 0; border-top: 2px solid #e2e8f0; margin-top: 10px;">
                        <span style="font-size: 18px; font-weight: bold; color: #1e293b;">TOTAL</span>
                        <span style="font-size: 22px; font-weight: 900; color: #7c3ae3;">${p.total.toFixed(2)}€</span>
                    </div>
                </div>
            </div>

            <div style="margin-top: 60px; padding-top: 20px; border-top: 1px solid #f1f5f9; font-size: 11px; color: #94a3b8; line-height: 1.8;">
                <p style="margin: 0;">Este presupuesto tiene una validez de <strong style="color: #64748b;">30 días</strong> desde su fecha de emisión.</p>
                <p style="margin: 4px 0 0 0;">Forma de pago: <strong style="color: #64748b;">${escaparHTML(p.cliente.pago || 'Transferencia')}</strong></p>
                <p style="margin: 4px 0 0 0;">N&#250;mero de cuenta (IBAN): <strong style="color: #1e293b; font-size: 12px; letter-spacing: 0.05em;">ES27 0049 3753 1120 1402 0292</strong></p>
                <p style="margin: 8px 0 0 0;">De acuerdo con la Ley Org&#225;nica 15/1999 de Protecci&#243;n de Datos de Car&#225;cter Personal, los datos del cliente ser&#225;n tratados con la debida confidencialidad.</p>
            </div>
        </div>
    `;
}

// Vista previa del presupuesto
let previaPresupuestoIndex = null;

function verVistaPreviaPresupuesto(index) {
    previaPresupuestoIndex = index;
    const p = presupuestos[index];
    document.getElementById('preview-presupuesto-container').innerHTML = generarHTMLPresupuesto(p);
    const modal = document.getElementById('modal-preview-presupuesto');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function cerrarPreviaPresupuesto() {
    const modal = document.getElementById('modal-preview-presupuesto');
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function imprimirVistaPreviaPresupuesto() {
    if (previaPresupuestoIndex === null) return;
    const p = presupuestos[previaPresupuestoIndex];
    const html = generarHTMLPresupuesto(p);
    const ventImpresion = window.open('', '_blank');
    ventImpresion.document.write(`
        <!DOCTYPE html><html><head>
        <title>Presupuesto ${String(p.id).padStart(3, '0')}</title>
        <style>body { margin: 0; padding: 0; background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        @media print { @page { margin: 0; } body { margin: 0; } }</style>
        </head><body><div style="width:100%;max-width:800px;margin:0 auto;">${html}</div>
        <script>window.onload=function(){setTimeout(()=>{window.print();setTimeout(()=>{window.close();},500);},500);};<\/script>
        </body></html>`);
    ventImpresion.document.close();
}

function descargarDesdeVistaPreviaPresupuesto() {
    if (previaPresupuestoIndex !== null) {
        cerrarPreviaPresupuesto();
        descargarPDFPresupuesto(previaPresupuestoIndex);
    }
}

async function descargarPDFPresupuesto(index) {
    const p = presupuestos[index];
    if (!p) return;
    const html = generarHTMLPresupuesto(p);
    const filename = `Presupuesto_${String(p.id).padStart(3, '0')}_${p.cliente.nombre.replace(/\s+/g, '_')}.pdf`;

    const tempDiv = document.createElement('div');
    tempDiv.style.cssText = 'position:absolute; left:-9999px; top:0; width:800px; background:white; z-index:-1;';
    tempDiv.innerHTML = html;
    document.body.appendChild(tempDiv);

    const images = tempDiv.querySelectorAll('img');
    if (images.length > 0) {
        await Promise.all(Array.from(images).map(img => {
            if (img.complete) return Promise.resolve();
            return new Promise(resolve => { img.onload = resolve; img.onerror = resolve; });
        }));
    }
    await new Promise(r => setTimeout(r, 300));

    const element = tempDiv.querySelector('#presupuesto-render') || tempDiv;
    try {
        await html2pdf().set({
            margin: [5, 5, 5, 5],
            filename: filename,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff' },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        }).from(element).save();
    } catch (err) {
        console.error('Error PDF presupuesto:', err);
        Swal.fire('Error', 'No se pudo generar el PDF.', 'error');
    } finally {
        document.body.removeChild(tempDiv);
    }
}

// Editar presupuesto existente
function editarPresupuesto(index) {
    const p = presupuestos[index];
    presupuestoEnEdicionIndex = index;
    renderSelectClientesPresupuesto();
    const clienteIndex = clientes.findIndex(c => c.nif === p.cliente.nif);
    if (clienteIndex !== -1) document.getElementById('pres-cliente').value = clienteIndex;
    document.getElementById('next-presupuesto-id').innerText = `PRES-${String(p.id).padStart(3, '0')}`;
    document.getElementById('lineas-presupuesto').innerHTML = '';
    lineasPresupuestoCount = 0;
    p.conceptos.forEach(c => {
        agregarLineaPresupuesto();
        const descs = document.querySelectorAll('.desc-linea-pres');
        const imps = document.querySelectorAll('.imp-linea-pres');
        descs[descs.length - 1].value = c.descripcion;
        imps[imps.length - 1].value = c.importe;
    });
    document.getElementById('pres-iva-porcentaje').value = p.ivaPorcentaje || 21;
    calcularTotalesPresupuesto();
    document.getElementById('btn-emitir-presupuesto').innerHTML = 'ACTUALIZAR PRESUPUESTO <i class="fa-solid fa-floppy-disk ml-2"></i>';
    navigate('nuevo-presupuesto', null);
    // Quitar resaltado de nav al editar (no corresponde a ningún botón)
    document.querySelectorAll('.nav-btn').forEach(el => {
        el.classList.remove('bg-purple-600', 'text-white', 'shadow-lg', 'shadow-purple-900/20', 'active');
        el.classList.add('text-slate-500', 'hover:bg-slate-100', 'dark:hover:bg-slate-800', 'hover:text-slate-900', 'dark:text-slate-400', 'dark:hover:text-white');
    });
}

// Aceptar presupuesto → cambia estado a 'aceptado' y crea factura automáticamente
function aceptarPresupuesto(index) {
    const p = presupuestos[index];
    if (!p || p.estado === 'aceptado') return;

    Swal.fire({
        title: '¿Aceptar presupuesto?',
        html: `El presupuesto <strong>PRES-${String(p.id).padStart(3, '0')}</strong> se marcará como <span class="text-emerald-500 font-bold">Aceptado</span> y se generará automáticamente una factura para <strong>${escaparHTML(p.cliente.nombre)}</strong>.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#059669',
        cancelButtonColor: '#334155',
        confirmButtonText: '<i class="fa-solid fa-circle-check mr-2"></i>Sí, aceptar',
        cancelButtonText: 'Cancelar'
    }).then(async result => {
        if (!result.isConfirmed) return;

        // La factura se emite con los datos ACTUALES del cliente (los que haya en su ficha)
        const cli = clientes.find(c => p.cliente?.id && c.id === p.cliente.id)
            || clientes.find(c => c.nif && c.nif === p.cliente?.nif);
        if (!cli) {
            return Swal.fire({ icon: 'warning', title: 'Cliente no encontrado', confirmButtonColor: '#7c3ae3',
                text: 'El cliente de este presupuesto ya no está en el directorio. Vuelve a crearlo y edita el presupuesto antes de aceptarlo.' });
        }
        const ivaPorcentaje = Number(p.ivaPorcentaje ?? 21);
        if (![21, 10, 4, 0].includes(ivaPorcentaje)) {
            return Swal.fire({ icon: 'warning', title: 'Tipo de IVA no válido', confirmButtonColor: '#7c3ae3',
                text: `El presupuesto lleva un IVA del ${ivaPorcentaje} %. Edítalo con 21, 10, 4 o 0 % antes de aceptarlo.` });
        }
        // Sin IVA: pedir el motivo, que se imprime en la factura
        let exencion = null;
        if (ivaPorcentaje === 0) {
            const { value: codigo } = await Swal.fire({
                title: 'Motivo de la factura sin IVA',
                input: 'select',
                inputOptions: opcionesExencion(),
                inputPlaceholder: '-- Elige el motivo --',
                inputValidator: v => (!v ? 'Elige un motivo' : undefined),
                showCancelButton: true,
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#7c3ae3'
            });
            if (!codigo) return;
            let texto = '';
            if (codigo === 'otra') {
                const { value } = await Swal.fire({
                    title: 'Escribe el motivo',
                    input: 'text',
                    inputPlaceholder: 'Motivo y artículo de la ley',
                    inputValidator: v => ((v || '').trim().length < 5 ? 'Escribe el motivo' : undefined),
                    showCancelButton: true,
                    cancelButtonText: 'Cancelar',
                    confirmButtonColor: '#7c3ae3'
                });
                if (!value) return;
                texto = value.trim();
            }
            exencion = { codigo, texto };
        }

        // 1. Emitir la factura primero (la numera el servidor). Si falla, el presupuesto no se toca.
        const r = await emitirEnServidor('/api/facturas', {
            clienteId: cli.id,
            conceptos: (p.conceptos || []).map(c => ({ descripcion: c.descripcion, importe: c.importe })),
            ivaPorcentaje,
            exencion,
            origenPresupuesto: `PRES-${String(p.id).padStart(3, '0')}` // referencia al presupuesto original
        });
        if (!r.ok) return avisarErrorGuardado('No se ha creado la factura', r.error);
        const nuevaFactura = r.factura;

        // 2. Marcar el presupuesto como aceptado y vincularlo a la factura
        const pres = presupuestos.find(x => x.id === p.id) || p;
        pres.estado = 'aceptado';
        pres.facturaId = nuevaFactura.id;
        const rp = await guardarPresupuestosEnServidor();

        // 3. Refrescar UI
        renderTablaPresupuestos();
        actualizarTablas();
        actualizarDashboard();

        if (!rp.ok) {
            Swal.fire({
                icon: 'warning',
                title: 'Factura creada, presupuesto sin actualizar',
                html: `Se creó la factura <strong>${escaparHTML(numeroVisible(nuevaFactura))}</strong>, pero no se pudo marcar el presupuesto como aceptado:<br>${escaparHTML(rp.error)}<br><br>No vuelvas a aceptarlo para no duplicar la factura.`,
                confirmButtonColor: '#7c3ae3'
            });
            return;
        }

        Swal.fire({
            title: '¡Presupuesto Aceptado!',
            html: `Se ha creado la factura <strong>${escaparHTML(numeroVisible(nuevaFactura))}</strong> para <strong>${escaparHTML(p.cliente.nombre)}</strong> correctamente.`,
            icon: 'success',
            confirmButtonColor: '#059669',
            confirmButtonText: 'Ver Facturas'
        }).then(r => {
            if (r.isConfirmed) {
                // Navegar a la lista de facturas
                navigate('facturas', document.querySelectorAll('.nav-btn')[2]);
            }
        });
    });
}

// Rechazar presupuesto → cambia estado a 'rechazado'
function rechazarPresupuesto(index) {
    const p = presupuestos[index];
    if (!p || p.estado === 'rechazado') return;

    Swal.fire({
        title: '¿Rechazar presupuesto?',
        html: `El presupuesto <strong>PRES-${String(p.id).padStart(3, '0')}</strong> quedará marcado como <span class="text-red-500 font-bold">Rechazado</span>.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#334155',
        confirmButtonText: '<i class="fa-solid fa-circle-xmark mr-2"></i>Sí, rechazar',
        cancelButtonText: 'Cancelar'
    }).then(async result => {
        if (!result.isConfirmed) return;
        presupuestos[index].estado = 'rechazado';
        const rp = await guardarPresupuestosEnServidor();
        if (!rp.ok) {
            await cargarPresupuestosDelServidor();
            renderTablaPresupuestos();
            return avisarErrorGuardado('No se ha rechazado el presupuesto', rp.error);
        }
        renderTablaPresupuestos();
        Swal.fire({
            title: 'Presupuesto Rechazado',
            text: 'El presupuesto ha quedado marcado como rechazado.',
            icon: 'info',
            timer: 2000,
            showConfirmButton: false
        });
    });
}

// Borrar presupuesto
function borrarPresupuesto(index) {
    Swal.fire({
        title: '¿Eliminar Presupuesto?',
        text: 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#334155',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then(async result => {
        if (!result.isConfirmed) return;
        presupuestos.splice(index, 1);
        const rp = await guardarPresupuestosEnServidor();
        if (!rp.ok) {
            await cargarPresupuestosDelServidor();
            renderTablaPresupuestos();
            return avisarErrorGuardado('No se ha eliminado el presupuesto', rp.error);
        }
        renderTablaPresupuestos();
        Swal.fire({ title: 'Eliminado', icon: 'success', timer: 1500, showConfirmButton: false });
    });
}
// ══════════════════════════════════════════════════════════════════════════════
//  MÓDULO ACTUALIZACIONES OTA
// ══════════════════════════════════════════════════════════════════════════════

let actPaqueteCargado = null; // paquete .myl parseado actualmente en memoria

// ── Carga historial al entrar en la sección ─────────────────────────────────
async function actCargarHistorial() {
    try {
        const res = await fetch('/api/actualizacion/historial', {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const data = await res.json();

        // Versión actual
        const elVer = document.getElementById('act-version-actual');
        if (elVer) elVer.textContent = `v${data.versionActual || '1.0.0'}`;

        // Total
        const historial = data.historial || [];
        const elTotal = document.getElementById('act-total');
        if (elTotal) elTotal.textContent = historial.length;

        // Última
        const elUlt = document.getElementById('act-ultima');
        if (elUlt) {
            if (historial.length > 0) {
                const ul = historial[0];
                elUlt.textContent = `v${ul.version} · ${new Date(ul.fecha).toLocaleDateString('es-ES')}`;
            } else {
                elUlt.textContent = 'Ninguna';
            }
        }

        // Tabla historial
        const wrap = document.getElementById('act-historial-wrap');
        if (!wrap) return;

        if (historial.length === 0) {
            wrap.innerHTML = `<div class="flex items-center justify-center py-12 gap-3 text-slate-300 dark:text-slate-600">
                <i class="fa-solid fa-clock-rotate-left text-2xl"></i>
                <span class="text-sm font-medium">Sin actualizaciones registradas</span>
            </div>`;
            return;
        }

        wrap.innerHTML = `<div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead class="bg-slate-50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <tr>
                        <th class="px-6 py-3">Versión</th>
                        <th class="px-6 py-3">Fecha</th>
                        <th class="px-6 py-3">Archivos</th>
                        <th class="px-6 py-3">Aplicada por</th>
                        <th class="px-6 py-3">Cambios</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                    ${historial.map((h, i) => `
                    <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td class="px-6 py-4">
                            <span class="font-mono font-bold text-purple-600 dark:text-purple-400 text-sm">v${h.version}</span>
                            ${i === 0 ? '<span class="ml-2 text-[9px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded-full">ACTUAL</span>' : ''}
                        </td>
                        <td class="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">${new Date(h.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}</td>
                        <td class="px-6 py-4">
                            <div class="flex flex-wrap gap-1">
                                ${(h.archivos || []).map(a => `<span class="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded">${a.split('/').pop()}</span>`).join('')}
                            </div>
                        </td>
                        <td class="px-6 py-4 text-sm text-slate-500 dark:text-slate-400">${escaparHTML(h.aplicadoPor || h.autor || '-')}</td>
                        <td class="px-6 py-4 text-sm text-slate-600 dark:text-slate-400">
                            <ul class="list-disc list-inside space-y-0.5">
                                ${(h.changelog || []).map(c => `<li>${escaparHTML(c)}</li>`).join('')}
                            </ul>
                        </td>
                    </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
    } catch(e) {
        console.error('[Actualizaciones] Error cargando historial:', e);
    }
}

// ── Manejo del drop de archivo ──────────────────────────────────────────────
function actHandleDrop(event) {
    event.preventDefault();
    document.getElementById('act-dropzone').classList.remove('act-dz-over');
    const file = event.dataTransfer.files[0];
    if (file) actProcesarArchivo(file);
}

function actCargarArchivo(event) {
    const file = event.target.files[0];
    if (file) actProcesarArchivo(file);
    // Limpiar el input para permitir cargar el mismo archivo de nuevo
    event.target.value = '';
}

async function actProcesarArchivo(file) {
    // Leer el archivo
    const texto = await file.text();
    let paquete;
    try {
        paquete = JSON.parse(texto);
    } catch(e) {
        Swal.fire({ icon: 'error', title: 'Archivo inválido', text: 'El archivo no es un JSON válido.', confirmButtonColor: '#7c3ae3' });
        return;
    }

    // Preview en servidor (valida + checksum)
    let preview;
    try {
        const res = await fetch('/api/actualizacion/preview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify(paquete)
        });
        preview = await res.json();
        if (!preview.success) {
            Swal.fire({ icon: 'error', title: 'Paquete rechazado', text: preview.error, confirmButtonColor: '#7c3ae3' });
            return;
        }
    } catch(e) {
        Swal.fire({ icon: 'error', title: 'Error de red', text: 'No se pudo conectar con el servidor.', confirmButtonColor: '#7c3ae3' });
        return;
    }

    // Guardar en memoria
    actPaqueteCargado = paquete;

    // Mostrar info del archivo cargado
    document.getElementById('act-dropzone').classList.add('hidden');
    const infoEl = document.getElementById('act-archivo-info');
    infoEl.classList.remove('hidden');
    document.getElementById('act-archivo-nombre').textContent = file.name;
    document.getElementById('act-archivo-meta').textContent =
        `v${preview.version} · ${preview.archivos.length} archivos · ${(file.size / 1024).toFixed(1)} KB`;

    // Habilitar botón aplicar
    const btnAplicar = document.getElementById('act-btn-aplicar');
    if (btnAplicar) btnAplicar.disabled = false;

    // Rellenar preview panel
    document.getElementById('act-preview-empty').classList.add('hidden');
    const content = document.getElementById('act-preview-content');
    content.classList.remove('hidden');

    document.getElementById('act-prev-version').textContent = `v${preview.versionBase} → v${preview.version}`;
    document.getElementById('act-prev-fecha').textContent =
        preview.fecha ? `· ${new Date(preview.fecha).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}` : '';
    document.getElementById('act-prev-autor').textContent = preview.autor ? `· ${preview.autor}` : '';
    document.getElementById('act-prev-checksum').textContent = preview.checksum || '-';

    // Changelog
    const clEl = document.getElementById('act-prev-changelog');
    clEl.innerHTML = (preview.changelog || []).map(c =>
        `<li class="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
            <i class="fa-solid fa-circle-check text-emerald-500 text-xs mt-0.5 shrink-0"></i>
            ${c}
        </li>`
    ).join('');

    // Archivos
    const archEl = document.getElementById('act-prev-archivos');
    archEl.innerHTML = (preview.archivos || []).map(a =>
        `<div class="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 rounded-lg px-3 py-2">
            <span class="font-mono text-xs text-slate-600 dark:text-slate-300">${a.ruta}</span>
            <span class="text-xs text-slate-400 shrink-0">${(a.tamano / 1024).toFixed(1)} KB</span>
        </div>`
    ).join('');
}

// ── Resetear estado ─────────────────────────────────────────────────────────
function actResetear() {
    actPaqueteCargado = null;
    document.getElementById('act-dropzone').classList.remove('hidden');
    document.getElementById('act-archivo-info').classList.add('hidden');
    document.getElementById('act-preview-empty').classList.remove('hidden');
    document.getElementById('act-preview-content').classList.add('hidden');
    const btnAplicar = document.getElementById('act-btn-aplicar');
    if (btnAplicar) btnAplicar.disabled = true;
}

// ── Aplicar actualización ───────────────────────────────────────────────────
async function actAplicar() {
    if (!actPaqueteCargado) return;

    const confirm = await Swal.fire({
        title: `¿Aplicar v${actPaqueteCargado.version}?`,
        html: `Se actualizarán <strong>${actPaqueteCargado.archivos.length} archivo(s)</strong>.<br>
               Se creará un rollback automático de los archivos actuales.<br><br>
               <span class="text-sm text-gray-500">Si incluye cambios en servidor.js, reinicia el servidor después.</span>`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#7c3ae3',
        cancelButtonColor: '#94a3b8',
        confirmButtonText: '<i class="fa-solid fa-rocket mr-1"></i>Aplicar ahora',
        cancelButtonText: 'Cancelar'
    });

    if (!confirm.isConfirmed) return;

    // Mostrar carga
    Swal.fire({
        title: 'Aplicando actualización...',
        html: 'Escribiendo archivos y creando rollback...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        const res = await fetch('/api/actualizacion/aplicar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
            body: JSON.stringify(actPaqueteCargado)
        });
        const data = await res.json();

        if (!data.success) {
            Swal.fire({ icon: 'error', title: 'Error al aplicar', text: data.error, confirmButtonColor: '#7c3ae3' });
            return;
        }

        // Éxito
        const necesitaReinicio = actPaqueteCargado.archivos.some(a =>
            a.ruta === 'servidor.js' || a.ruta === 'db_sqlite.js'
        );

        await Swal.fire({
            icon: 'success',
            title: `¡Actualización v${data.version} aplicada!`,
            html: `${data.archivos} archivo(s) actualizados correctamente.${necesitaReinicio
                ? '<br><br><span class="text-amber-600 font-semibold"><i class="fa-solid fa-triangle-exclamation mr-1"></i>Reinicia el servidor para que los cambios en servidor.js surtan efecto.</span>'
                : ''}`,
            confirmButtonColor: '#7c3ae3',
            confirmButtonText: 'Entendido'
        });

        actResetear();
        actCargarHistorial();

        // Si solo son archivos de frontend, recargar la página automáticamente
        if (!necesitaReinicio) {
            showToast('Recargando interfaz...', 'info');
            setTimeout(() => location.reload(), 1500);
        }

    } catch(e) {
        Swal.fire({ icon: 'error', title: 'Error de red', text: 'No se pudo conectar con el servidor.', confirmButtonColor: '#7c3ae3' });
    }
}

// ── Reiniciar servidor ──────────────────────────────────────────────────────
async function actReiniciar() {
    const confirm = await Swal.fire({
        title: '¿Reiniciar el servidor?',
        text: 'La app quedará inaccesible unos segundos mientras el servicio Windows la relanza.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#94a3b8',
        confirmButtonText: 'Sí, reiniciar',
        cancelButtonText: 'Cancelar'
    });
    if (!confirm.isConfirmed) return;

    try {
        await fetch('/api/actualizacion/reiniciar', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        Swal.fire({
            icon: 'info',
            title: 'Servidor reiniciando...',
            html: 'La página se recargará automáticamente en unos segundos.',
            timer: 6000,
            timerProgressBar: true,
            showConfirmButton: false,
            didClose: () => location.reload()
        });
    } catch(e) {
        // Es normal que la fetch falle si el servidor ya cerró
        setTimeout(() => location.reload(), 4000);
    }
}
