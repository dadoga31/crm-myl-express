// Genera la documentación del proyecto MYL Facturación en Word (.docx)
//
// Uso (desde la raíz del proyecto de desarrollo):
//   npm install --no-save docx
//   node docs/generar-documentacion.js
// Escribe docs/MYL_Facturacion_Documentacion.docx. El contenido está más abajo:
// actualízalo aquí y vuelve a generar, en lugar de editar el .docx a mano.
const fs = require('fs');
const path = require('path');
const {
    Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
    BorderStyle, AlignmentType, HeadingLevel, LevelFormat, PageBreak, Header, Footer, PageNumber,
    TabStopType, VerticalAlign, TableLayoutType,
} = require('docx');

const SALIDA = process.argv[2] || path.join(__dirname, 'MYL_Facturacion_Documentacion.docx');

// ── Estilo ────────────────────────────────────────────────────────────────────
const FUENTE = 'Calibri';
const C = {
    morado: '5B21B6', moradoClaro: 'EDE9FE', moradoMedio: '7C3AED',
    texto: '1F2937', gris: '6B7280', borde: 'CBD5E1', filaAlt: 'F8FAFC',
    verde: '047857', verdeFondo: 'ECFDF5', ambar: 'B45309', ambarFondo: 'FFFBEB',
    rojo: 'B91C1C', rojoFondo: 'FEF2F2', azul: '1D4ED8', azulFondo: 'EFF6FF',
};
const ANCHO = 9638; // A4 (11906) - márgenes 2 × 1134

// ── Texto enriquecido: **negrita** y `código` ─────────────────────────────────
function runs(texto, base = {}) {
    if (Array.isArray(texto)) return texto;
    const partes = String(texto).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
    return partes.flatMap(p => {
        // La negrita puede contener `código`: se procesa su interior con bold activado
        if (p.startsWith('**')) return runs(p.slice(2, -2), { ...base, bold: true });
        if (p.startsWith('`')) return [new TextRun({ ...base, text: p.slice(1, -1), font: 'Consolas', size: (base.size || 21) - 2, color: base.color || '374151' })];
        return [new TextRun({ ...base, text: p })];
    });
}

const P = (texto, opts = {}) => new Paragraph({
    children: runs(texto, opts.run || {}),
    spacing: { after: opts.after ?? 120, before: opts.before ?? 0, line: 276 },
    alignment: opts.align,
    keepNext: opts.keepNext,
});
const H1 = t => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)], pageBreakBefore: true });
const H1sinSalto = t => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = t => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });

const VINETA = 'vineta';
const bullets = (items, nivel = 0) => items.map(t => new Paragraph({
    numbering: { reference: VINETA, level: nivel },
    children: runs(t),
    spacing: { after: 60, line: 276 },
}));

let numListas = 0;
const configsNumeradas = [];
function numerada(items) {
    const ref = 'num' + (++numListas);
    configsNumeradas.push({
        reference: ref,
        levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 400, hanging: 300 } } } }],
    });
    return items.map(t => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t), spacing: { after: 80, line: 276 } }));
}

// Recuadro destacado (aviso / nota)
function recuadro(titulo, lineas, tipo = 'info') {
    const col = { info: [C.azul, C.azulFondo], aviso: [C.ambar, C.ambarFondo], peligro: [C.rojo, C.rojoFondo], ok: [C.verde, C.verdeFondo] }[tipo];
    const borde = { style: BorderStyle.SINGLE, size: 4, color: col[0] };
    const parrafos = [
        new Paragraph({ children: [new TextRun({ text: titulo, bold: true, color: col[0] })], spacing: { after: 80 } }),
        ...lineas.map(l => typeof l === 'string' ? new Paragraph({ children: runs(l), spacing: { after: 60, line: 276 } }) : l),
    ];
    return new Table({
        width: { size: ANCHO, type: WidthType.DXA },
        columnWidths: [ANCHO],
        rows: [new TableRow({ children: [new TableCell({
            width: { size: ANCHO, type: WidthType.DXA },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: col[1] },
            margins: { top: 140, bottom: 120, left: 200, right: 200 },
            borders: { top: borde, bottom: borde, right: borde, left: { style: BorderStyle.SINGLE, size: 24, color: col[0] } },
            children: parrafos,
        })] })],
    });
}
const espacio = (after = 120) => new Paragraph({ children: [], spacing: { after } });

// Celda con texto, opcionalmente coloreado
function celda(contenido, ancho, { cabecera = false, fill, color, bold, align } = {}) {
    const borde = { style: BorderStyle.SINGLE, size: 4, color: C.borde };
    const textos = Array.isArray(contenido) ? contenido : [contenido];
    return new TableCell({
        width: { size: ancho, type: WidthType.DXA },
        shading: fill ? { type: ShadingType.CLEAR, color: 'auto', fill } : undefined,
        margins: { top: 70, bottom: 70, left: 100, right: 100 },
        verticalAlign: VerticalAlign.TOP,
        borders: { top: borde, bottom: borde, left: borde, right: borde },
        children: textos.map(t => new Paragraph({
            alignment: align,
            spacing: { after: 30, line: 252 },
            children: runs(String(t), { size: cabecera ? 19 : 19, bold: cabecera || bold, color: cabecera ? C.morado : (color || C.texto) }),
        })),
    });
}

// Estados y prioridades con color
const ESTADO = {
    'Corregido': [C.verde, C.verdeFondo], 'Corregido (desarrollo)': [C.verde, C.verdeFondo], 'Hecho': [C.verde, C.verdeFondo], 'Parcial': [C.azul, C.azulFondo], 'Pendiente': [C.ambar, C.ambarFondo],
    'Operativo': [C.verde, C.verdeFondo], 'Riesgo': [C.rojo, C.rojoFondo], 'No conforme': [C.rojo, C.rojoFondo], 'Mejorable': [C.ambar, C.ambarFondo],
    'Crítica': [C.rojo, C.rojoFondo], 'Alta': [C.rojo, C.rojoFondo], 'Media': [C.ambar, C.ambarFondo], 'Baja': [C.gris, 'F3F4F6'],
    'OK': [C.verde, C.verdeFondo],
};

// Tabla genérica. `colorear`: índices de columna cuyo valor se pinta según ESTADO
function tabla(cabeceras, filas, anchos, { colorear = [], negritaCol0 = false } = {}) {
    const total = anchos.reduce((a, b) => a + b, 0);
    if (total !== ANCHO) throw new Error(`Anchos suman ${total}, deben sumar ${ANCHO}: ${cabeceras.join('|')}`);
    return new Table({
        width: { size: ANCHO, type: WidthType.DXA },
        columnWidths: anchos,
        layout: TableLayoutType.FIXED,
        rows: [
            new TableRow({ tableHeader: true, cantSplit: true, children: cabeceras.map((h, i) => celda(h, anchos[i], { cabecera: true, fill: C.moradoClaro })) }),
            ...filas.map((fila, r) => new TableRow({
                cantSplit: true,
                children: fila.map((v, i) => {
                    const est = colorear.includes(i) && ESTADO[v];
                    return celda(v, anchos[i], {
                        fill: est ? est[1] : (r % 2 ? C.filaAlt : undefined),
                        color: est ? est[0] : undefined,
                        bold: !!est || (negritaCol0 && i === 0),
                    });
                }),
            })),
        ],
    });
}

// ══════════════════════════════════════════════════════════════════════════════
//  CONTENIDO
// ══════════════════════════════════════════════════════════════════════════════
const cuerpo = [];
const add = (...xs) => xs.flat().forEach(x => cuerpo.push(x));

// ── PORTADA ──────────────────────────────────────────────────────────────────
add(
    espacio(1800),
    new Paragraph({ children: [new TextRun({ text: 'MYL FACTURACIÓN', bold: true, size: 56, color: C.morado, font: FUENTE })], spacing: { after: 120 } }),
    new Paragraph({ children: [new TextRun({ text: 'Documentación del proyecto, estado actual y hoja de ruta', size: 30, color: C.texto, font: FUENTE })], spacing: { after: 80 } }),
    new Paragraph({ children: [new TextRun({ text: 'Myl Express Logística S.L.', size: 24, color: C.gris, font: FUENTE })],
        border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: C.moradoMedio, space: 8 } }, spacing: { after: 600 } }),
    tabla(['Dato', 'Valor'], [
        ['Documento', 'Documentación técnica y funcional del sistema MYL Facturación'],
        ['Versión del documento', '1.2'],
        ['Fecha', '8 de diciembre de 2026'],
        ['Código en producción', 'Commit `87d4df6` (rama `main`), desplegado el 8 de diciembre de 2026: correcciones críticas, separación de entornos y bloque de usuarios y seguridad'],
        ['En desarrollo', 'Carpeta de desarrollo, rama `main`: bloque fiscal (emisión en el servidor, facturas inmutables, rectificativas, céntimos y tipos de IVA), probado, **sin commit y sin desplegar**'],
        ['Repositorio', '`github.com/dadoga31/crm-myl-express`'],
        ['Alcance', 'Revisión completa de la aplicación (7-nov-2026), corrección de las incidencias críticas (9-nov-2026), separación de desarrollo y producción y bloque de usuarios y seguridad (29-nov-2026), despliegue de todo ello y bloque fiscal (8-dic-2026), y trabajo pendiente'],
    ], [2600, 7038], { negritaCol0: true }),
);

// ── ÍNDICE ───────────────────────────────────────────────────────────────────
const SECCIONES = [
    ['1', 'Resumen ejecutivo'], ['2', 'Descripción funcional'], ['3', 'Arquitectura técnica'],
    ['4', 'Instalación, despliegue y operación'], ['5', 'Motor VeriFactu'], ['6', 'Historial de cambios'],
    ['7', 'Revisión de la aplicación: todos los hallazgos'], ['8', 'Correcciones realizadas'],
    ['9', 'Despliegue del bloque fiscal'], ['10', 'Pendiente de implementar: hoja de ruta'],
    ['11', 'Anexos: configuración y glosario'],
];
add(
    H1('Índice'),
    ...SECCIONES.map(([n, t]) => new Paragraph({
        children: [new TextRun({ text: n + '.', bold: true, color: C.morado, size: 24 }), new TextRun({ text: '\t' + t, size: 24 })],
        tabStops: [{ type: TabStopType.LEFT, position: 600 }],
        spacing: { after: 140 },
    })),
    espacio(200),
    recuadro('Cómo usar este documento', [
        'La **sección 7** es la lista maestra de todos los problemas detectados, numerados del 1 al 30, con su estado. El resto del documento usa esa misma numeración.',
        'La **sección 10** es la hoja de ruta: qué falta por hacer, en qué orden y con qué tamaño aproximado.',
        'Estados usados: **Corregido** = hecho, probado y en producción · **Corregido (desarrollo)** = hecho y probado en la carpeta de desarrollo, pendiente de desplegar · **Parcial** = mejorado pero no resuelto del todo · **Pendiente** = sin hacer.',
    ], 'info'),
);

// ── 1. RESUMEN EJECUTIVO ─────────────────────────────────────────────────────
add(
    H1('1. Resumen ejecutivo'),
    P('**MYL Facturación** es la aplicación web interna de Myl Express Logística S.L. Sirve para emitir facturas y presupuestos, gestionar clientes y llevar la logística (envíos, almacén de palets, empresas colaboradoras y etiquetas). Se ejecuta en un PC de la oficina como servicio de Windows y los empleados la usan desde el navegador dentro de la red local.'),
    H2('1.1 Situación a 8 de diciembre de 2026'),
    bullets([
        '**En producción** está el commit `87d4df6`, desplegado el 8 de diciembre: las 4 incidencias críticas y 7 fallos relacionados, la separación de desarrollo y producción con el `deploy.bat` nuevo y el bloque de usuarios y seguridad (secciones 8.1 a 8.8). La migración asignó id a los 788 clientes y actualizó las 734 referencias de logística.',
        '**Hecho y probado en desarrollo, sin commit ni desplegar: el bloque fiscal** (sección 8.9). El servidor numera y guarda cada factura; las facturas emitidas ya no se pueden modificar ni borrar; hay rectificativas (serie R-), un único formato de número, importes en céntimos y tipos de IVA 21/10/4/0 con motivo obligatorio sin IVA. Se han quitado el QR y el texto de cumplimiento que la factura no cumplía. Supera 59 comprobaciones automáticas y las pruebas en el navegador.',
        '**VeriFactu, aplazado:** el Real Decreto-ley 43/2026, de 24 de noviembre (BOE del 25), retrasa la obligación al **6 de octubre de 2028**, para las sociedades y para el resto de obligados. El motor (`verifactu.js`) está hecho y validado, pero sigue sin conectar: se integrará en 2028 (sección 10.4). **Conviene confirmarlo con la gestoría.**',
        '**Desarrollo y producción están separados:** se programa en `MYL-FACTURACION-dev` (puerto 3001, solo este PC) y producción solo se actualiza con `deploy.bat` (sección 4).',
    ]),
    espacio(80),
    recuadro('Próximos pasos inmediatos', numerada([
        'Revisar el bloque fiscal, hacer commit, subirlo a GitHub y desplegarlo con `deploy.bat` (sección 9).',
        'Enseñar a la gestoría los textos de exención y las causas de rectificación que se imprimen (sección 8.9).',
        'Sacar las copias de seguridad fuera del PC servidor (hallazgo 11).',
        'Corregir el texto de protección de datos de la factura (hallazgo 10) y decidir cómo activar HTTPS en la red local (hallazgo 26).',
    ]), 'aviso'),
    espacio(),
    H2('1.2 Estado por área'),
    tabla(['Área', 'Estado', 'Comentario'], [
        ['Facturación (emisión, PDF, exportación)', 'Operativo', 'En producción: guardado seguro y numeración sin duplicados. En desarrollo: emisión en el servidor, facturas inmutables, rectificativas, céntimos y tipos de IVA'],
        ['Presupuestos', 'Operativo', 'Protegidos contra el borrado al recargar la lista'],
        ['Clientes', 'Operativo', 'IDs fijos y comprobación antes de borrar'],
        ['Logística', 'Operativo', 'Referencias a clientes por id'],
        ['Usuarios y seguridad', 'Mejorable', 'Corregidos la escalada de privilegios, las contraseñas de fábrica, las sesiones, el XSS, Socket.IO y el cambio obligatorio de contraseña. Falta HTTPS'],
        ['Copias de seguridad', 'Riesgo', 'Copia semanal poco fiable y guardada en el mismo disco'],
        ['Cumplimiento fiscal', 'Mejorable', 'Base fiscal lista en desarrollo (numeración, inmutabilidad, rectificativas, exenciones), sin desplegar. La factura aún cita la LO 15/1999'],
        ['VeriFactu', 'Pendiente', 'Motor listo pero sin integrar ni enviar a la AEAT. Obligatorio desde el 6 de octubre de 2028'],
        ['Actualizaciones y despliegue', 'Mejorable', 'Entornos separados y `deploy.bat` nuevo en producción; falta unificar con el .myl, que no puede actualizar `facturacion.js`'],
        ['Rendimiento', 'Mejorable', 'Correcto con el volumen actual; se recarga todo en cada apertura'],
    ], [3100, 1500, 5038], { colorear: [1] }),
);

// ── 2. DESCRIPCIÓN FUNCIONAL ─────────────────────────────────────────────────
add(
    H1('2. Descripción funcional'),
    H2('2.1 Empresa y datos del emisor'),
    tabla(['Dato', 'Valor'], [
        ['Razón social', 'Myl Express Logística S.L.'],
        ['NIF', 'B26658302'],
        ['Domicilio', 'Calle Mercurio 5, 45200 Illescas (Toledo)'],
        ['Dónde está en el código', 'Escrito directamente en `public/app.js` (plantilla de factura, incluido el IBAN) y en `verifactu.js`. No es configurable desde la aplicación.'],
    ], [2600, 7038], { negritaCol0: true }),
    espacio(),
    H2('2.2 Módulos y funciones'),
    tabla(['Módulo', 'Qué permite hacer'], [
        ['Panel de control', 'Indicadores (total facturado, IVA, clientes, facturas), gráfico de facturación mensual, últimas facturas y clientes recientes.'],
        ['Clientes', 'Directorio de empresas y particulares, ficha con historial de facturas, alta, edición y borrado.'],
        ['Facturas', 'Emisión con líneas (descripción + importe) y un único tipo de IVA por factura; vista previa, impresión y PDF; búsqueda y filtro por fechas; exportación masiva a ZIP con PDFs. Cada factura se sella con una huella SHA-256 encadenada. Con el bloque fiscal (en desarrollo, sección 8.9): el servidor asigna el número (INV-029, INV-030…), la fecha y los importes; IVA al 21, 10, 4 o 0 % (sin IVA hay que indicar el motivo, que se imprime); una factura emitida no se puede modificar ni borrar y se corrige con una **rectificativa** (R-001, R-002…).'],
        ['Presupuestos', 'Alta y edición, estados (pendiente, aceptado, rechazado) y PDF. Al aceptar uno se emite la factura automáticamente (si su IVA es 0 %, se pide el motivo).'],
        ['Logística · Envíos', 'Alta con cliente, colaboradora, peso, medidas, bultos, origen y destino; número de seguimiento LOG-…; estados (Recogido, Entregado…); ficha de detalle.'],
        ['Logística · Almacén', 'Palets y paquetes con ubicación (zona, fila, posición), cantidad, tarifa y fechas de entrada y salida; reubicación y retirada; lector de código de barras.'],
        ['Logística · Colaboradoras', 'Empresas subcontratadas con zonas de servicio, tarifa base y estado.'],
        ['Logística · Documentos', 'Etiquetas con código de barras (JsBarcode) e impresión.'],
        ['Copias de seguridad', 'Crear, listar, descargar, restaurar, subir una copia externa y borrar.'],
        ['Usuarios', 'Alta con rol, restablecer contraseña y borrar.'],
        ['Registro de eventos', 'Últimas 1.000 acciones: inicios de sesión, facturas, copias, usuarios, etc.'],
        ['Actualizaciones', 'Subir un paquete .myl, ver su contenido, aplicarlo (guarda copia de los ficheros sustituidos) y reiniciar.'],
        ['Mi perfil', 'Foto y cambio de contraseña. Política: mínimo 10 caracteres con mayúscula, minúscula, número y símbolo. Cambio obligatorio en el primer acceso.'],
        ['Tiempo real', 'Cuando alguien guarda, los demás navegadores se actualizan solos (Socket.IO).'],
        ['Sesión', 'Cierre automático tras 10 minutos sin actividad en el navegador; la sesión del servidor caduca a las 12 horas.'],
    ], [2400, 7238], { negritaCol0: true }),
    espacio(),
    H2('2.3 Roles y permisos'),
    P('Permisos reales según el código:'),
    tabla(['Función', 'user', 'admin', 'superadmin'], [
        ['Facturas (emitir y rectificar), clientes y presupuestos', 'Sí', 'Sí', 'Sí'],
        ['Logística', 'Sí', 'Sí', 'Sí'],
        ['Copias de seguridad', 'No', 'Sí', 'Sí'],
        ['Gestionar usuarios normales y admin', 'No', 'Sí', 'Sí'],
        ['Crear, cambiar contraseña o borrar un superadmin', 'No', 'No', 'Sí'],
        ['Restaurar usuarios desde una copia', 'No', 'No', 'Sí'],
        ['Registro de eventos', 'No', 'Sí', 'Sí'],
        ['Actualizaciones del sistema', 'No', 'No', 'Sí'],
    ], [4438, 1500, 1900, 1800], { negritaCol0: true }),
    P('Los textos que describen cada rol en el alta de usuarios coinciden con esta tabla (hallazgo 24). Un usuario con el cambio de contraseña pendiente solo puede cambiarla hasta que lo haga (hallazgo 23). Con el bloque fiscal, nadie, ni siquiera el superadmin, puede modificar ni borrar una factura emitida.', { before: 100, run: { color: C.gris, italics: true } }),
    H2('2.4 Volumen de datos en producción (8 de diciembre de 2026)'),
    tabla(['Elemento', 'Cantidad', 'Notas'], [
        ['Clientes', '788', 'Todos con id propio desde el despliegue del 8 de diciembre'],
        ['Facturas', '28', 'INV-001 a INV-028, emitidas entre el 7 de abril y el 30 de noviembre de 2026'],
        ['Presupuestos', '3', ''],
        ['Envíos', '8', ''],
        ['Palets y paquetes', '726', 'Envíos y palets suman 734 referencias a clientes'],
        ['Colaboradoras', '15', ''],
        ['Usuarios', '5', '1 superadmin, 2 admin, 2 user'],
        ['Eventos registrados', '1.000', 'Es el máximo: los más antiguos se descartan'],
        ['Copias de seguridad', '36', 'En `copias_seguridad/`, en el mismo disco'],
    ], [2600, 1400, 5638], { negritaCol0: true }),
);

// ── 3. ARQUITECTURA ──────────────────────────────────────────────────────────
add(
    H1('3. Arquitectura técnica'),
    H2('3.1 Visión general'),
    bullets([
        '**Servidor:** Node.js con Express (`servidor.js`). En producción, puerto 3000 en todas las interfaces de red (0.0.0.0) por HTTP sin cifrar. En desarrollo, `entorno.json` lo cambia a puerto 3001 y solo localhost.',
        '**Almacenamiento:** la fuente principal es SQLite (`datos.sqlite`, módulo `node:sqlite` integrado en Node, modo WAL). Cada colección es una tabla que guarda documentos JSON (`db_sqlite.js`). Además, en cada guardado se reescribe un espejo completo en `base_de_datos.json`, que es el que usan las copias de seguridad.',
        '**Memoria:** el servidor mantiene todos los datos en memoria (`dbData`). Cada guardado reescribe todas las tablas dentro de una transacción.',
        '**Frontend:** una sola página (`public/index.html`) con `app.js` (facturación y administración) y `logistica.js`. Usa Tailwind (compilado en el navegador), SweetAlert2, Chart.js, html2pdf, JSZip, QRCode, JsBarcode y Font Awesome, todos servidos localmente desde `public/vendor` (sin CDN).',
        '**Sincronización:** el navegador descarga todos los clientes y facturas. Los clientes se guardan enviando la lista completa con un número de versión, que detecta si otro usuario guardó antes. Con el bloque fiscal (en desarrollo), las facturas ya no viajan en esa lista: cada emisión es una petición propia y el servidor rechaza cualquier cambio en las ya emitidas. Socket.IO avisa al resto de navegadores y solo acepta conexiones con sesión iniciada.',
        '**Reglas fiscales (bloque fiscal):** `facturacion.js` reúne la numeración por series, el cálculo en céntimos, los tipos de IVA y las exenciones, las rectificativas y la huella interna. Lo usa el servidor; el navegador repite el cálculo solo para mostrar los totales mientras se escribe.',
        '**Sesiones:** un token aleatorio de 256 bits que el navegador guarda en `localStorage` y envía siempre en la cabecera. El servidor guarda solo su huella SHA-256 en `sesiones.json`, así que las sesiones sobreviven a reinicios y despliegues. Caducan a las 12 horas. Al recargar, el usuario y el rol se piden al servidor (`/api/sesion`).',
        '**Cabeceras de seguridad:** `X-Content-Type-Options`, `X-Frame-Options` y `Referrer-Policy`; sin `X-Powered-By`. Todos los textos introducidos por usuarios se escapan antes de insertarse en la página (`escaparHTML`).',
        '**Contraseñas:** scrypt con sal. Las antiguas en texto plano se convierten automáticamente en el primer inicio de sesión.',
        '**Servicio de Windows:** node-windows (winsw), servicio `mylfacturacion.exe` («MYL Facturacion»), cuenta LocalSystem, registros en `daemon/`.',
    ]),
    H2('3.2 Tecnologías y versiones'),
    tabla(['Componente', 'Versión', 'Observaciones'], [
        ['Node.js', '24.14.0', 'Necesario 22.5 o superior por `node:sqlite`'],
        ['Express', '4.22.1', ''],
        ['Socket.IO', '4.8.3', 'Solo con sesión y sin CORS abierto (antes `origin: *` y sin autenticación)'],
        ['node-windows', '1.0.0-beta.8', 'Instalación como servicio'],
        ['SQLite (`node:sqlite`)', 'Integrado en Node', 'Marcado como experimental: muestra un aviso en el log'],
        ['SweetAlert2', '11.26.25', 'Diálogos'],
        ['Chart.js, html2pdf, JSZip, QRCode, JsBarcode, Tailwind, Font Awesome', 'Incluidas en `public/vendor`', 'Tailwind en modo «Play CDN» (compila el CSS en el navegador)'],
    ], [3600, 2000, 4038], { negritaCol0: true }),
    espacio(),
    H2('3.3 Modelo de datos'),
    tabla(['Entidad', 'Campos', 'Notas'], [
        ['Cliente', 'id, tipo, nombre, nif, pago, email, tlf, dir, cp, pob, prov', '`id` (cli-…) desde el 8-dic-2026. `tipo`: Empresa o Particular. `pago`: forma de pago.'],
        ['Factura', 'id, serie, numero, numSerie, tipo, fecha, cliente, conceptos[], subtotal, iva, ivaPorcentaje, total, exencion, rectifica, origenPresupuesto, emitidaPor, emitidaEn, hash_anterior, hashVersion, hash', 'Campos del bloque fiscal (en desarrollo). `id` = clave interna; `numSerie` = número impreso (INV-029, R-001). `tipo`: ordinaria o rectificativa. `cliente` = copia de los datos al emitir. `exencion` = motivo si el IVA es 0 %. `rectifica` = factura original, causa y motivo. Las 28 facturas anteriores no tienen serie: se muestran como «INV-» + id con 3 cifras.'],
        ['Presupuesto', 'id, fecha, cliente, conceptos[], subtotal, iva, ivaPorcentaje, total, estado, facturaId', '`facturaId` enlaza con la factura generada al aceptarlo.'],
        ['Envío', 'id, tracking, client_id, partner_id, status, weight, dims, units, type, contents, origin, dest, dest_phone, dest_address, created', '`client_id` = id del cliente (antes, su posición «fac-N»).'],
        ['Palet / paquete', 'id, code, type, status, client_id, partner_id, zone, row, pos, qty, contents, rate, entry, exit', '`status`: almacenado o retirado.'],
        ['Colaboradora', 'id, company_name, contact_email, phone, service_zones, base_rate, active', ''],
        ['Usuario', 'id, username, password, rol, creado, foto, must_change_password', 'Contraseña con scrypt. Roles: user, admin, superadmin.'],
        ['Evento', 'id, fecha, usuario, accion, info', 'Se guardan como máximo 1.000.'],
    ], [1700, 4300, 3638], { negritaCol0: true }),
    espacio(),
    H2('3.4 Guardado, emisión de facturas y control de conflictos'),
    numerada([
        'Al entrar, el navegador descarga clientes, facturas y la **versión** de los datos.',
        'Cada cambio se aplica en memoria y se envía la lista completa junto con la versión de partida. Los guardados van en cola, uno detrás de otro.',
        'Si la versión ya no coincide porque otro usuario guardó antes, el servidor responde «conflicto». El navegador recarga, **vuelve a aplicar el cambio** sobre los datos actuales y reintenta, hasta 3 veces. Si aun así no se puede guardar, el cambio se deshace en memoria, se muestra un aviso claro y el formulario conserva lo escrito.',
        'El servidor guarda en SQLite y en el espejo JSON, genera una nueva versión y avisa a los demás por Socket.IO.',
        '**Emisión de una factura con el bloque fiscal (en desarrollo):** el navegador envía solo el cliente, los conceptos, el tipo de IVA y, si es 0 %, el motivo. El servidor valida, asigna número, fecha e importes, copia los datos del cliente, sella la factura, la guarda y responde con la factura definitiva. El aviso de «emitida» solo aparece entonces; si falla, el formulario conserva lo escrito.',
    ]),
    P('**Protecciones del servidor:** rechaza listas vacías cuando ya hay datos; hace una copia de emergencia si un guardado reduce los datos más de un 50 %; exige la versión. Con el bloque fiscal, `POST /api/datos` solo guarda clientes: si la lista de facturas que envía el navegador no coincide con la del servidor, responde 409 y pide recargar, de modo que una pestaña antigua no puede modificar ni borrar facturas.'),
    P('**Limitación actual:** logística y presupuestos todavía no tienen control de versión: si dos personas guardan a la vez, la última pisa a la otra (hallazgo 13).', { run: { color: C.ambar } }),
    H2('3.5 API del servidor'),
    tabla(['Método', 'Ruta', 'Permiso', 'Función'], [
        ['GET', '/api/entorno', 'Público', 'Dice si es producción o desarrollo'],
        ['POST', '/api/login', 'Público', 'Iniciar sesión (con límite de intentos)'],
        ['POST', '/api/logout', 'Sesión', 'Cerrar sesión'],
        ['GET', '/api/sesion', 'Sesión', 'Usuario, rol y cambio de contraseña pendiente'],
        ['PUT', '/api/perfil', 'Sesión', 'Cambiar contraseña o foto propias'],
        ['GET', '/api/usuarios', 'admin', 'Listar usuarios (sin contraseñas)'],
        ['POST', '/api/usuarios', 'admin', 'Crear usuario'],
        ['PUT', '/api/usuarios/:usuario/password', 'admin', 'Restablecer contraseña de otro usuario'],
        ['DELETE', '/api/usuarios/:usuario', 'admin', 'Borrar usuario'],
        ['GET', '/api/eventos', 'admin', 'Registro de actividad'],
        ['GET', '/api/datos', 'Sesión', 'Clientes, facturas y versión'],
        ['POST', '/api/datos', 'Sesión', 'Guardar clientes (lista completa). En producción también guarda facturas; con el bloque fiscal rechaza cualquier cambio en ellas'],
        ['POST', '/api/facturas', 'Sesión', 'Emitir una factura: el servidor asigna número, fecha e importes (bloque fiscal)'],
        ['POST', '/api/facturas/:id/rectificar', 'Sesión', 'Emitir una rectificativa de la factura :id (bloque fiscal)'],
        ['GET / POST', '/api/presupuestos', 'Sesión', 'Leer / guardar presupuestos (lista completa)'],
        ['GET / POST', '/api/logistica/datos', 'Sesión', 'Leer / guardar envíos, palets y colaboradoras'],
        ['POST', '/api/backup/crear', 'admin', 'Crear copia manual'],
        ['GET', '/api/backup/listar', 'admin', 'Listar copias (máximo 100)'],
        ['POST', '/api/backup/restaurar', 'admin', 'Restaurar una copia del servidor'],
        ['POST', '/api/backup/subir', 'admin', 'Restaurar desde un fichero subido'],
        ['GET', '/api/backup/descargar/:nombre', 'admin', 'Descargar copia'],
        ['DELETE', '/api/backup/eliminar/:nombre', 'admin', 'Borrar copia'],
        ['GET', '/api/actualizacion/historial', 'superadmin', 'Versión e historial de actualizaciones'],
        ['POST', '/api/actualizacion/preview', 'superadmin', 'Validar un paquete .myl'],
        ['POST', '/api/actualizacion/aplicar', 'superadmin', 'Aplicar un paquete .myl'],
        ['POST', '/api/actualizacion/reiniciar', 'superadmin', 'Reiniciar el proceso del servidor'],
    ], [1300, 3300, 1300, 3738]),
    espacio(),
    H2('3.6 Ficheros del proyecto'),
    tabla(['Fichero / carpeta', 'Función'], [
        ['`servidor.js`', 'Servidor Express: API, autenticación, copias, actualizaciones, migraciones'],
        ['`db_sqlite.js`', 'Capa de almacenamiento SQLite (lectura y guardado completo en transacción)'],
        ['`facturacion.js`', 'Reglas fiscales: series y numeración, importes en céntimos, tipos de IVA y exenciones, rectificativas y huella interna (bloque fiscal)'],
        ['`verifactu.js` · `verifactu.test.js`', 'Motor VeriFactu y su prueba (`node verifactu.test.js`)'],
        ['`public/index.html`', 'Toda la interfaz (una sola página)'],
        ['`public/app.js`', 'Facturación, clientes, presupuestos, administración, guardado'],
        ['`public/logistica.js`', 'Módulo de logística'],
        ['`public/index.css` · `logistica.css`', 'Estilos'],
        ['`public/vendor/`', 'Librerías, iconos y fuente servidos en local'],
        ['`crear-actualizacion.js`', 'Genera paquetes de actualización .myl'],
        ['`instalar_servicio.js` · `desinstalar_servicio.js`', 'Alta y baja del servicio de Windows'],
        ['`*.bat`', 'Scripts de servicio, despliegue y desarrollo (sección 4.2)'],
        ['`scripts/`', 'Lógica de `deploy.bat` y de la copia de datos a desarrollo (PowerShell)'],
        ['`entorno.ejemplo.json` · `entorno.json`', 'Configuración de desarrollo. `entorno.json` solo existe en desarrollo y no está en git'],
        ['`CLAUDE.md` · `docs/DESARROLLO_Y_DESPLIEGUE.md`', 'Reglas para Claude y guía de trabajo desarrollo → producción'],
        ['`docs/generar-documentacion.js`', 'Genera este documento (`node docs/generar-documentacion.js`)'],
        ['`datos.sqlite` (+ `-wal`, `-shm`)', 'Base de datos principal. No está en git.'],
        ['`base_de_datos.json`', 'Espejo JSON de los datos. No está en git.'],
        ['`sesiones.json`', 'Huellas de las sesiones abiertas. No está en git.'],
        ['`copias_seguridad/` · `actualizaciones/` · `daemon/`', 'Copias, historial y copias previas de actualizaciones, y registros del servicio. No están en git.'],
        ['`missing.js`, `_li_*.html`, `restore*.py/js`, `qc`, `query`, `start`, `stop`, `_sqlite_viejo/`', '**Sin uso.** Restos de versiones anteriores (hallazgo 19)'],
    ], [4200, 5438]),
);

// ── 4. OPERACIÓN ─────────────────────────────────────────────────────────────
add(
    H1('4. Instalación, despliegue y operación'),
    H2('4.1 Servicio de Windows'),
    tabla(['Dato', 'Valor'], [
        ['Nombre del servicio', '`mylfacturacion.exe` (se muestra como «MYL Facturacion»)'],
        ['Qué ejecuta', '`node servidor.js` desde `C:\\Users\\docas\\Documents\\MYL-FACTURACION copia`'],
        ['Cuenta', 'LocalSystem · inicio automático · hasta 3 reinicios automáticos si falla'],
        ['Registros', '`daemon/mylfacturacion.out.log`, `.err.log` y `.wrapper.log`'],
        ['Acceso', '`http://localhost:3000` en el propio PC, o `http://<IP del PC>:3000` desde la red'],
    ], [2600, 7038], { negritaCol0: true }),
    espacio(),
    H2('4.2 Scripts'),
    tabla(['Script', 'Qué hace'], [
        ['`INSTALAR_SERVICIO_ADMIN.bat`', 'Para y elimina el servicio anterior y lo vuelve a instalar (como administrador)'],
        ['`GESTIONAR_SERVICIO.bat`', 'Menú para ver el estado, iniciar o detener el servicio'],
        ['`REINICIAR_SERVICIO.bat`', 'Reinicia el servicio para que cargue el código nuevo'],
        ['`OPTIMIZAR_ARRANQUE.bat`', 'Configura inicio automático retrasado y dependencia de la red (Tcpip)'],
        ['`deploy.bat`', 'Despliega en producción lo que hay en GitHub (ver 4.3): comprueba, hace copia, actualiza solo con avance directo, arranca y vuelve atrás solo si algo falla. `deploy.bat simular` solo muestra qué se desplegaría. (El anterior usaba un nombre de servicio incorrecto y no reiniciaba nada: hallazgo 27.)'],
        ['`INICIAR_DESARROLLO.bat`', 'Arranca el servidor de desarrollo. Se niega a funcionar si no hay `entorno.json`'],
        ['`COPIAR_DATOS_PRODUCCION.bat`', 'Copia los datos de producción a desarrollo para probar con datos reales; en producción solo lee'],
        ['`npm start` / `npm run dev`', 'Arrancar a mano / con recarga automática (nodemon) para desarrollo'],
    ], [3200, 6438]),
    espacio(),
    H2('4.3 Actualizaciones'),
    P('Hay **dos mecanismos** distintos (hallazgo 18):'),
    bullets([
        '**Git + `deploy.bat` (el recomendado):** `deploy.bat` comprueba que es la carpeta del servicio y que nadie ha tocado el código, enseña los cambios y pide confirmación. Después para el servicio, copia los datos (`backup_pre-deploy_…`), actualiza solo con avance directo (`git merge --ff-only`), ejecuta `npm install` si cambian las dependencias, arranca y comprueba que la aplicación responde. Si no responde, vuelve solo a la versión anterior. Lo apunta todo en `actualizaciones\\despliegues.log`. El despliegue del 8 de diciembre se hizo a mano, porque producción aún tenía el `deploy.bat` antiguo; el del bloque fiscal será el primero con el nuevo (sección 9).',
        '**Paquete .myl:** se genera con `node crear-actualizacion.js` y lo sube el superadmin desde Administración → Actualizaciones. Guarda una copia de los ficheros sustituidos en `actualizaciones/rollback-…`. Solo admite `index.html`, `index.css`, `app.js`, `logistica.css`, `servidor.js` y `db_sqlite.js`: **no puede actualizar `logistica.js`, `verifactu.js` ni `facturacion.js`** (y el `servidor.js` del bloque fiscal no arranca sin `facturacion.js`, así que ese bloque solo se puede desplegar con git). El checksum detecta errores de transmisión, pero no es una firma: no garantiza el origen del paquete.',
    ]),
    H2('4.4 Copias de seguridad'),
    tabla(['Tipo', 'Cuándo se crea', 'Retención'], [
        ['backup_auto_…', 'Cada 7 días si el servidor no se reinicia en ese tiempo', 'Últimas 52'],
        ['backup_manual_…', 'Botón «Crear copia» (admin)', 'Sin límite'],
        ['backup_externo_…', 'Al subir una copia desde el ordenador', 'Sin límite'],
        ['backup_pre-restauracion_…', 'Automática antes de cada restauración', 'Sin límite'],
        ['backup_emergencia_…', 'Si un guardado reduce los datos más de un 50 %', 'Sin límite'],
        ['backup_pre-migracion-ids_…', 'Una vez, en el despliegue del 8-dic-2026 (antes de asignar ids a clientes)', 'Sin límite'],
        ['backup_pre-deploy_… (+ carpeta pre-deploy_…)', 'En cada despliegue con `deploy.bat` (JSON + copia de SQLite)', 'JSON sin límite; SQLite, las 10 últimas'],
    ], [3000, 4638, 2000], { negritaCol0: true }),
    P('Todas son ficheros JSON con todos los datos en `copias_seguridad/`, **en el mismo disco que la aplicación**. El reloj semanal vuelve a empezar con cada reinicio: en el historial hay huecos de casi dos meses (del 6 de mayo al 5 de julio de 2026). En noviembre sí se han hecho copias el 18 y el 25.', { before: 100 }),
    espacio(),
    H2('4.5 Desarrollo y producción'),
    tabla(['', 'Desarrollo', 'Producción'], [
        ['Carpeta', '`C:\\Users\\docas\\Documents\\MYL-FACTURACION-dev`', '`C:\\Users\\docas\\Documents\\MYL-FACTURACION copia`'],
        ['Cómo se ejecuta', '`INICIAR_DESARROLLO.bat` (a mano)', 'Servicio de Windows `mylfacturacion.exe`'],
        ['Dirección', 'http://localhost:3001 (solo este PC)', 'http://<IP del PC>:3000 (toda la red)'],
        ['Datos', 'Propios; se copian de producción con `COPIAR_DATOS_PRODUCCION.bat`', 'Los reales'],
        ['¿Se edita el código?', 'Sí', '**Nunca**: solo se actualiza con `deploy.bat`'],
        ['Aviso en pantalla', 'Franja naranja «ENTORNO DE DESARROLLO» y `[DESARROLLO]` en el título', 'Ninguno'],
    ], [2200, 3719, 3719], { negritaCol0: true }),
    P('Flujo: rama en desarrollo → probar → fusionar en `main` → `git push origin main` → `deploy.bat` en producción. Guía paso a paso: `docs/DESARROLLO_Y_DESPLIEGUE.md`.', { before: 100 }),
    espacio(),
    recuadro('Historia: por qué se separaron', [
        'Hasta el 29 de noviembre se programaba en la misma carpeta desde la que el servicio ejecuta producción, y el navegador recibe `public/` directamente del disco. Cualquier cambio guardado allí llegaba al instante a los usuarios.',
        'El 9 de noviembre, mientras se corregían las incidencias críticas, los cambios llegaron a servirse unos minutos. Se sacaron enseguida a una copia aparte y se comprobó que no se guardó ningún dato en ese intervalo. El 29 de noviembre se creó la carpeta de desarrollo independiente y producción quedó limpia, idéntica a GitHub (hallazgo 22).',
    ], 'info'),
);

// ── 5. VERIFACTU ─────────────────────────────────────────────────────────────
add(
    H1('5. Motor VeriFactu'),
    P('`verifactu.js` implementa la parte técnica del Reglamento de sistemas de facturación (RD 1007/2023 y Orden HAC/1177/2024). Es un módulo independiente: **ninguna otra parte de la aplicación lo usa todavía**. Con el aplazamiento a octubre de 2028 (recuadro final), se integrará en 2028 (sección 10.4).'),
    H2('5.1 Lo que ya está hecho'),
    bullets([
        'Huella SHA-256 encadenada del registro de alta, **validada contra el ejemplo oficial de la AEAT** (`node verifactu.test.js` → correcto, comprobado de nuevo el 7-nov-2026).',
        'Huella del registro de anulación.',
        'Registro de alta completo: emisor, número, fecha, tipo F1, desglose de IVA, destinatario, encadenamiento y datos del sistema informático.',
        'Contenido del QR con la URL oficial de cotejo de la AEAT (preproducción y producción).',
        'XML del registro y del sobre de envío.',
        'Configuración: datos del emisor, del sistema informático y entorno (ahora en **preproducción**).',
        'Número de serie igual al impreso (bloque fiscal, en desarrollo): usa `numSerie` (INV-029, R-001…) y, en las facturas antiguas, «INV-» + id con 3 cifras (INV-013), como la factura. Antes generaba INV-0013 (hallazgo 8).',
    ]),
    H2('5.2 Lo que falta'),
    tabla(['Pendiente', 'Detalle'], [
        ['Integrarlo en la emisión', 'Llamar al motor desde el servidor al emitir cada factura (`facturacion.js`) y guardar en ella el registro, la huella, el QR y el estado de envío. La huella interna actual (versión 2) sirve para detectar alteraciones, pero no sigue el formato de la AEAT.'],
        ['Factura impresa', 'Imprimir el QR oficial con la leyenda «VERI*FACTU». El QR que apuntaba a `dadoga31.github.io` y el texto que afirmaba cumplir la normativa ya están retirados (bloque fiscal).'],
        ['Rectificativas y anulaciones', 'Las facturas rectificativas ya existen (serie R-, causas R1 y R4, por diferencias). Falta generar su registro VeriFactu (tipo R1 a R5, con la factura rectificada) y el registro de anulación.'],
        ['Exentas y no sujetas', 'Ya se pueden emitir facturas al 10 %, al 4 % y al 0 % con motivo (exenta, no sujeta, inversión del sujeto pasivo). Falta traducir cada motivo a la calificación de la AEAT (S1, S2, N1, N2 y E1 a E6) en el registro.'],
        ['Envío a la AEAT', 'Servicio SOAP con TLS mutuo. **Requiere el certificado electrónico de representante de la empresa.** Además: cola de envíos, reintentos, guardar el CSV y el estado de cada registro, y pruebas en preproducción.'],
        ['Validación', 'Comprobar el XML con los XSD oficiales y revisar los espacios de nombres.'],
        ['Datos del sistema y declaración responsable', 'Revisar `SISTEMA_INFORMATICO` (nombre, id, versión, nº de instalación) y preparar la declaración responsable del software propio.'],
        ['Paso a producción', 'Cambiar `ENTORNO.actual` a «produccion» cuando todo lo anterior funcione.'],
    ], [2800, 6838], { negritaCol0: true }),
    espacio(),
    recuadro('Plazo: 6 de octubre de 2028', [
        'El **Real Decreto-ley 43/2026, de 24 de noviembre** (BOE del 25 de noviembre), sustituye las fechas anteriores (1 de enero de 2027 para las sociedades y 1 de julio de 2027 para el resto, según el RD-ley 15/2025) por el **6 de octubre de 2028** para todos. **Confirmadlo con la gestoría**, porque el calendario ya se ha aplazado antes.',
        'Hasta entonces la factura no lleva QR ni menciones a VeriFactu: solo tienen sentido cuando el registro se genera de verdad.',
        'Antes del plazo hay que decidir con la gestoría la modalidad: VERI*FACTU (envío de cada registro a la AEAT; necesita el certificado) o «no VERI*FACTU», que exige firmar electrónicamente los registros y llevar un registro de eventos. Ahora el motor está configurado como «solo VeriFactu».',
    ], 'aviso'),
);

// ── 6. HISTORIAL ─────────────────────────────────────────────────────────────
add(
    H1('6. Historial de cambios'),
    H2('6.1 Commits en git'),
    tabla(['Fecha', 'Commit', 'Descripción'], [
        ['12-jun-2026', '`6ef0036`', 'Commit inicial — MYL Express Logística v2'],
        ['17-jul-2026', '`5eb3e98`', 'Rediseño de la interfaz: login, detalles de envío y almacén, formularios de cliente y arreglo de la vista previa'],
        ['17-jul-2026', '`eec08d4`', 'Motor VeriFactu (huella, registro, QR y XML) validado contra el ejemplo de la AEAT. También en la rama remota `origin/dev`'],
        ['18-jul-2026', '`3d04847`', 'Factura: Enter añade otra línea y se pide confirmación antes de emitir'],
        ['18-jul-2026', '`405c184`', 'Rendimiento: librerías, iconos y fuente servidos en local (sin CDN)'],
        ['2-sep-2026', '`b79f8df`', 'Rendimiento: eliminado un bloqueo de unos 2,6 s al cargar los datos tras el login'],
        ['29-nov-2026', '`d0ae4a7`', 'Incidencias críticas: no perder facturas, permisos por rol, copias seguras e ids de cliente (secciones 8.1 a 8.6)'],
        ['29-nov-2026', '`15cb9fa`', 'Separación de desarrollo y producción, `deploy.bat` nuevo y documentación (8.7)'],
        ['29-nov-2026', '`87d4df6`', 'Usuarios y seguridad: sesiones persistentes, rol del servidor y escapado XSS (8.8). Subido a GitHub y desplegado el 8-dic-2026. **Versión en producción.**'],
    ], [1500, 1300, 6838]),
    espacio(),
    H2('6.2 Trabajo de noviembre y diciembre de 2026'),
    tabla(['Fecha', 'Trabajo', 'Resultado'], [
        ['7-nov', 'Revisión completa del código: servidor, SQLite, VeriFactu, facturación, logística y administración', '20 hallazgos priorizados (sección 7). Sin cambios en el código.'],
        ['9-nov', 'Corrección de las incidencias críticas 1 a 4 y de 7 fallos relacionados', 'Rama `fix/incidencias-criticas` en `.claude/worktrees/criticos`. 4 ficheros: +694 / −302 líneas.'],
        ['9-nov', 'Pruebas en una copia aislada (puertos 3997 y 3998) con una copia de los datos reales y con una instalación vacía', '53 comprobaciones automáticas y 9 escenarios en el navegador: todo correcto (sección 8.6).'],
        ['9-nov', 'Detección de que desarrollo y producción comparten carpeta', 'Producción restaurada al commit `b79f8df`; sin datos afectados.'],
        ['29-nov', 'Documento v1.0; comprobación del nombre real del servicio', 'Nuevos hallazgos 21 a 27.'],
        ['29-nov', 'Separación de desarrollo y producción; `deploy.bat` reescrito; scripts de desarrollo', 'Carpeta `MYL-FACTURACION-dev`, rama `mejoras/criticos-y-entornos`. Producción limpia. Probado sin tocar producción.'],
        ['29-nov', 'Bloque de usuarios y seguridad (hallazgos 14, 17, 23, 24, 28, 29, 30)', '23 comprobaciones automáticas y pruebas en el navegador correctas (sección 8.8). Documento v1.1.'],
        ['29-nov', 'Commit del trabajo en 3 commits (críticos, entornos, seguridad)', '`d0ae4a7`, `15cb9fa` y `87d4df6`.'],
        ['8-dic', 'Fusión en `main`, subida a GitHub y primer despliegue, a mano, en producción', 'Migración correcta: 788 clientes con id y 734 referencias de logística. Copia `backup_pre-migracion-ids_…` creada.'],
        ['8-dic', 'Comprobación del calendario de VeriFactu', 'RD-ley 43/2026: obligatorio desde el 6-oct-2028. Hoja de ruta replanteada (sección 10).'],
        ['8-dic', 'Bloque fiscal (hallazgos 6, 7, 8, 9, 21 y parte del 5)', '59 comprobaciones automáticas y pruebas en el navegador correctas (sección 8.9). Sin commit. Documento v1.2.'],
    ], [1100, 4500, 4038]),
);

// ── 7. HALLAZGOS ─────────────────────────────────────────────────────────────
const HALLAZGOS = [
    ['1', 'Crítica', 'Datos', 'Se podían perder facturas sin aviso: «Factura emitida» aparecía antes de guardar; con un conflicto se recargaban los datos y la factura desaparecía; los demás errores solo iban a la consola.', 'Corregido'],
    ['2', 'Crítica', 'Seguridad', 'Escalada de privilegios: un admin podía crear superadmins, cambiarles la contraseña o borrarlos (al reiniciar se recreaba con «superadmin123»). Sin límite de intentos de login. Se podían crear usuarios sin contraseña.', 'Corregido'],
    ['3', 'Crítica', 'Seguridad', 'Path traversal en las copias: con nombres como «..%2Fservidor.js» se podía descargar, borrar o «restaurar» cualquier fichero de la aplicación.', 'Corregido'],
    ['4', 'Crítica', 'Datos', 'Los clientes no tenían id: logística los referenciaba por su posición, y al borrar un cliente sus envíos y palets pasaban a otro.', 'Corregido'],
    ['5', 'Alta', 'Fiscal', 'VeriFactu sin integrar: la huella no es la de la AEAT, el QR no es el oficial, no se envía nada y la factura afirmaba cumplir la normativa. En desarrollo se han quitado ese QR y ese texto; la integración queda para 2028 (obligatoria desde el 6-oct-2028, RD-ley 43/2026).', 'Parcial'],
    ['6', 'Alta', 'Fiscal', 'Las facturas emitidas solo estaban protegidas en el navegador: el servidor aceptaba modificaciones y borrados. Ahora el servidor las emite una a una y rechaza cualquier cambio.', 'Corregido (desarrollo)'],
    ['7', 'Alta', 'Fiscal', 'No existían facturas rectificativas, aunque los avisos pedían emitirlas. Ahora se emiten en la serie R- (causas R1 y R4), con referencia a la original.', 'Corregido (desarrollo)'],
    ['8', 'Alta', 'Fiscal', 'Numeración: el número lo asignaba el navegador y aparecía con formatos distintos (INV-013, #0013, Factura_00013, INV-0013). Ahora lo asigna el servidor y es el mismo en pantalla, PDF, ZIP y VeriFactu.', 'Corregido (desarrollo)'],
    ['9', 'Alta', 'Fiscal', 'El IVA y el total se guardaban sin redondear a céntimos; base + cuota podía no cuadrar con el total. Ahora se calcula en céntimos (las 28 facturas anteriores conservan sus importes).', 'Corregido (desarrollo)'],
    ['10', 'Media', 'Legal', 'La factura cita la LO 15/1999, derogada; debe remitir al RGPD y a la LOPDGDD 3/2018.', 'Pendiente'],
    ['11', 'Alta', 'Operación', 'Copia semanal poco fiable (su reloj vuelve a empezar con cada reinicio), hecha desde el espejo JSON y guardada en el mismo disco.', 'Pendiente'],
    ['12', 'Media', 'Seguridad', 'Restaurar una copia sobrescribía los usuarios y el registro de eventos.', 'Corregido'],
    ['13', 'Media', 'Datos', 'Logística y presupuestos no detectan conflictos: el último que guarda pisa al otro.', 'Parcial'],
    ['14', 'Media', 'Seguridad', 'Los textos se insertaban en el HTML sin escapar: un «<» rompía la factura o el PDF y permitía inyectar código (XSS). Ahora se escapan en toda la interfaz.', 'Corregido'],
    ['15', 'Media', 'Rendimiento', 'Cada cambio (incluido cada login) reescribe toda la base de datos y un JSON de unos 640 KB, de forma síncrona.', 'Pendiente'],
    ['16', 'Media', 'Rendimiento', 'Tailwind se compila en el navegador y el servidor prohíbe la caché: unos 1,8 MB de JS en cada apertura.', 'Pendiente'],
    ['17', 'Media', 'Seguridad', 'Las sesiones solo estaban en memoria (cada reinicio cerraba la de todos) y el token iba en la URL al descargar copias. Ahora persisten (solo su huella) y el token va siempre en la cabecera.', 'Corregido'],
    ['18', 'Media', 'Operación', 'Dos sistemas de actualización; el .myl no puede actualizar logística, VeriFactu ni `facturacion.js`; el checksum no es una firma.', 'Pendiente'],
    ['19', 'Baja', 'Mantenimiento', 'Ficheros y código sin uso, incluido un sistema de usuarios ficticio dentro de logística (admin123, operario123).', 'Pendiente'],
    ['20', 'Baja', 'Mantenimiento', 'Logística usa alert() nativos; no hay tests en el repositorio salvo el de VeriFactu.', 'Pendiente'],
    ['21', 'Alta', 'Fiscal', 'Editar un cliente cambiaba también sus datos en las facturas ya emitidas y selladas. Ahora cada factura guarda una copia fija de los datos del cliente.', 'Corregido (desarrollo)'],
    ['22', 'Alta', 'Operación', 'Desarrollo y producción compartían carpeta: los cambios de frontend llegaban a los usuarios al instante. Ahora hay una carpeta de desarrollo independiente.', 'Corregido'],
    ['23', 'Media', 'Seguridad', 'El cambio obligatorio de contraseña solo lo exige el navegador; el servidor no lo comprueba.', 'Corregido'],
    ['24', 'Baja', 'Usabilidad', 'Los textos de los roles en el alta de usuarios no coinciden con los permisos reales.', 'Corregido'],
    ['25', 'Baja', 'Datos', 'Los clientes creados desde logística no tienen tipo ni forma de pago y aparecen como «undefined».', 'Pendiente'],
    ['26', 'Media', 'Seguridad', 'HTTP sin cifrar: usuarios y contraseñas viajan en claro por la red local. (La pantalla de login ya no afirma un «cifrado SSL» que no existe.)', 'Pendiente'],
    ['27', 'Alta', 'Operación', '`deploy.bat` usa el nombre de servicio «mylfacturacion» en vez de «mylfacturacion.exe»: no para ni reinicia el servicio.', 'Corregido'],
    ['28', 'Media', 'Seguridad', 'Socket.IO aceptaba conexiones sin sesión y desde cualquier web (CORS abierto): cualquiera en la red podía escuchar los avisos.', 'Corregido'],
    ['29', 'Media', 'Seguridad', 'Al recargar la página, el rol se tomaba de localStorage (modificable por el usuario) en vez de preguntarlo al servidor.', 'Corregido'],
    ['30', 'Baja', 'Datos', 'Logística no recibía los avisos en tiempo real (registraba el aviso antes de que existiera la conexión).', 'Corregido'],
];
add(
    H1('7. Revisión de la aplicación: todos los hallazgos'),
    P('Lista maestra. Los hallazgos 1 a 20 salen de la revisión del 7 de noviembre; los 21 a 30 se detectaron mientras se corregían los críticos, al preparar este documento y en el bloque de seguridad.'),
    tabla(['Nº', 'Prioridad', 'Área', 'Hallazgo', 'Estado'], HALLAZGOS, [500, 1050, 1250, 5288, 1550], { colorear: [1, 4] }),
    espacio(),
    tabla(['Resumen', 'Crítica', 'Alta', 'Media', 'Baja', 'Total'], (() => {
        const cuenta = (est) => ['Crítica', 'Alta', 'Media', 'Baja'].map(p => HALLAZGOS.filter(h => h[1] === p && (!est || h[4] === est)).length);
        const fila = (nombre, est) => { const c = cuenta(est); return [nombre, ...c.map(String), String(c.reduce((a, b) => a + b, 0))]; };
        return [fila('Corregido', 'Corregido'), fila('Corregido (desarrollo)', 'Corregido (desarrollo)'), fila('Parcial', 'Parcial'), fila('Pendiente', 'Pendiente'), fila('Total', null)];
    })(), [2638, 1400, 1400, 1400, 1400, 1400], { negritaCol0: true }),
);

// ── 8. CRÍTICAS CORREGIDAS ───────────────────────────────────────────────────
const detalle = (n, titulo, problema, solucion, ficheros) => [
    H2(`8.${n} ${titulo}`),
    P('**Problema.** ' + problema),
    P('**Solución.**', { after: 60, keepNext: true }),
    ...bullets(solucion),
    P('**Ficheros:** ' + ficheros, { before: 80, run: { color: C.gris } }),
];
add(
    H1('8. Correcciones realizadas'),
    P('Las secciones 8.1 a 8.6 son las incidencias críticas (9-nov); la 8.7, la separación de entornos, y la 8.8, el bloque de usuarios y seguridad (29-nov). Todo ello está **en producción desde el 8 de diciembre** (commit `87d4df6`). La 8.9 es el bloque fiscal: está en la carpeta de desarrollo (`C:\\Users\\docas\\Documents\\MYL-FACTURACION-dev`), **sin commit y sin desplegar**.'),
    detalle(1, 'Pérdida silenciosa de facturas (hallazgo 1)',
        'El mensaje «Factura emitida» aparecía antes de saber si se había guardado. Si otro usuario había guardado antes, se recargaban los datos y la factura nueva desaparecía. Cualquier otro error solo se veía en la consola.',
        [
            'Nuevo sistema de guardado (`guardarCambio`): aplica el cambio, lo envía y, si hay conflicto, recarga, vuelve a aplicar el cambio sobre los datos actuales y reintenta (hasta 3 veces). Los guardados van en cola.',
            'La factura se guarda dentro de la confirmación y el éxito solo aparece cuando el servidor lo confirma, con el número definitivo.',
            'Si falla, se deshace el cambio en memoria, se avisa con el motivo y **el formulario conserva lo escrito**.',
            'El número de factura se calcula como el mayor existente + 1, sobre los datos frescos. (Con el bloque fiscal lo asigna el servidor: 8.9.)',
            'Aceptar un presupuesto primero guarda la factura y solo después marca el presupuesto.',
            'Clientes, presupuestos y borrados de factura usan el mismo guardado seguro y avisan si fallan.',
            'Servidor: la versión de los datos es obligatoria y se rechazan números de factura duplicados.',
        ], '`public/app.js`, `servidor.js`'),
    detalle(2, 'Escalada de privilegios y credenciales (hallazgo 2)',
        'Un admin podía crear superadmins, cambiar su contraseña o borrarlos; al reiniciar se recreaba el superadmin con «superadmin123». Un superadmin puede subir código al servidor, así que eso daba control total del PC. No había límite de intentos de login y se podían crear usuarios sin contraseña.',
        [
            'Un admin ya no puede crear, modificar ni borrar cuentas superadmin. No se puede borrar el último superadmin.',
            'Se validan el rol y el nombre de usuario (letras, números y . _ - @), y se aplica la política de contraseñas al crear usuarios y al restablecer contraseñas.',
            'Tras un restablecimiento, se pide al usuario cambiar la contraseña al entrar y se cierran sus sesiones abiertas. Al borrar un usuario también se cierran.',
            'Límite de intentos: 5 fallos por usuario y equipo → bloqueo de 15 minutos, que queda en el registro de eventos.',
            'Si falta el superadmin, se crea con una **contraseña aleatoria** que solo aparece en el log del servicio. Las cuentas con la contraseña de fábrica deben cambiarla al entrar (hoy ninguna la usa).',
            'Interfaz: la opción «Super» y las acciones sobre superadmins se ocultan a los admins.',
        ], '`servidor.js`, `public/app.js`, `public/index.html`'),
    detalle(3, 'Path traversal en copias de seguridad (hallazgos 3 y 12)',
        'El nombre de la copia se usaba tal cual para construir la ruta, así que «..%2Fservidor.js» permitía leer, borrar o restaurar cualquier fichero de la carpeta de la aplicación.',
        [
            'Solo se aceptan nombres simples `*.json` dentro de `copias_seguridad/`; se rechazan «..», las barras y las rutas.',
            'Antes de restaurar se comprueba que el fichero sea una copia válida (con listas de clientes y facturas).',
            'Al restaurar, solo un superadmin puede traer los usuarios de la copia, y el registro de eventos nunca se sustituye.',
            'La copia previa a una restauración se hace desde la memoria del servidor, que siempre refleja el estado real.',
        ], '`servidor.js`'),
    detalle(4, 'IDs estables de clientes (hallazgo 4)',
        'Los clientes no tenían identificador. Logística los referenciaba como «fac-<posición en la lista>», de modo que al borrar un cliente sus envíos y palets pasaban a otro.',
        [
            'Cada cliente tiene un id fijo (`cli-` + 16 caracteres hexadecimales) generado en el navegador o en el servidor.',
            'Migración automática al arrancar: asigna ids y traduce las referencias «fac-N» de envíos y palets al id real, **después de guardar** una copia `backup_pre-migracion-ids_…`. Solo se ejecuta una vez.',
            'El servidor traduce también las referencias «fac-N» que envíe un navegador con la versión antigua.',
            'Logística crea, edita y borra clientes con el mismo guardado seguro que facturación, y siempre ve la lista actual.',
            'Un cliente con envíos o palets no se puede borrar; si tiene facturas, se avisa (las facturas conservan sus datos).',
        ], '`servidor.js`, `public/app.js`, `public/logistica.js`'),
    H2('8.5 Otros fallos corregidos y mejoras añadidas'),
    P('**Fallos corregidos de paso (7):**', { after: 60, keepNext: true }),
    bullets([
        'Al recargar la página no se guardaba la versión de los datos, así que el control de conflictos no actuaba.',
        'Al recargar la página no se cargaban los presupuestos: guardar uno nuevo podía **borrar todos los demás**.',
        'Un error 401 durante la sincronización vaciaba en memoria los clientes y las facturas.',
        'Tras sincronizar, logística trabajaba con una copia vieja de la lista de clientes.',
        'El «próximo número de factura» se calculaba con la cantidad de facturas en vez de con el número más alto.',
        'Aceptar un presupuesto podía dejarlo aceptado apuntando a una factura que no llegó a guardarse.',
        'Al editar un cliente, los campos vacíos se guardaban como el texto «undefined» (y un email «undefined» impedía guardar), y se perdía la provincia.',
    ]),
    P('**Mejoras añadidas:**', { before: 80, after: 60, keepNext: true }),
    bullets([
        'Al cambiar la contraseña propia se cierran las demás sesiones abiertas de ese usuario.',
        'Aviso claro si se intenta editar o borrar un cliente sin id antes de reiniciar el servidor.',
        'Los nombres de cliente y de usuario se escapan en los diálogos modificados (confirmar factura, borrar cliente, restablecer contraseña).',
        'El puerto se puede cambiar con la variable de entorno `PORT` (útil para pruebas).',
    ]),
    H2('8.6 Pruebas realizadas'),
    tabla(['Prueba', 'Qué se comprobó', 'Resultado'], [
        ['Migración de ids (copia de los datos reales)', 'Se conservan los 785 clientes y los demás datos; ids únicos; las 734 referencias de logística apuntan al mismo cliente que antes; se crea la copia previa; un segundo arranque no repite nada (13 comprobaciones).', 'OK'],
        ['API (instalación vacía)', 'Usuarios y roles, límite de intentos, guardado con versión y conflicto, duplicados, traducción «fac-N», rutas de copias bloqueadas, restauración sin cambiar usuarios (40 comprobaciones).', 'OK'],
        ['Navegador: cambio obligatorio de contraseña', 'Entrar con admin/admin obliga a cambiarla; después se cargan los datos.', 'OK'],
        ['Navegador: otro usuario emite a la vez', 'Con tiempo real: sale el número siguiente correcto. Sin tiempo real: conflicto, reintento y número recalculado (INV-005); no se pierde ninguna factura.', 'OK'],
        ['Navegador: servidor caído', 'Aviso «La factura NO se ha emitido», formulario intacto y ninguna factura fantasma en memoria.', 'OK'],
        ['Navegador: recargar la página', 'Se cargan la versión y los presupuestos.', 'OK'],
        ['Navegador: borrar y editar clientes', 'Un cliente con un palet no se puede borrar; uno sin uso se borra (el correcto); la edición conserva el id.', 'OK'],
        ['Navegador: pantalla de usuarios como admin', 'La opción «Super» está oculta y las filas de superadmin no tienen acciones.', 'OK'],
    ], [2800, 5638, 1200], { colorear: [2] }),
    P('Los scripts de prueba estaban en una carpeta temporal y no forman parte del repositorio. Incorporarlos es parte del hallazgo 20.', { before: 100, run: { color: C.gris, italics: true } }),

    H2('8.7 Separación de desarrollo y producción (hallazgos 22 y 27)'),
    P('**Problema.** Se programaba en la misma carpeta desde la que el servicio ejecuta producción, así que los cambios llegaban a los usuarios al instante. Además, `deploy.bat` usaba un nombre de servicio incorrecto y no reiniciaba nada.'),
    P('**Solución.**', { after: 60, keepNext: true }),
    ...bullets([
        'Carpeta de desarrollo independiente (clon de GitHub) con `entorno.json`, que está fuera de git: puerto 3001, solo accesible desde el propio PC y franja naranja «ENTORNO DE DESARROLLO».',
        'Producción queda sin cambios locales e idéntica a GitHub. Sin `entorno.json` funciona como siempre (puerto 3000, toda la red).',
        '`deploy.bat` reescrito (lógica en `scripts\\deploy.ps1`): solo se ejecuta en la carpeta del servicio, se niega si hay código tocado a mano, enseña los cambios y pide confirmación, hace copia de datos, actualiza solo con avance directo, instala dependencias si cambian, arranca, comprueba que responde y vuelve atrás solo si falla. Lo registra todo en un log.',
        '`INICIAR_DESARROLLO.bat` y `COPIAR_DATOS_PRODUCCION.bat`; guía `docs/DESARROLLO_Y_DESPLIEGUE.md` y `CLAUDE.md` con las reglas.',
    ]),
    P('**Pruebas:** se niega en desarrollo; la simulación contra la producción real detecta el servicio, el estado del código y GitHub sin cambiar nada; las simulaciones en una producción falsa cubren conflicto de ficheros, cambios con `npm install` y código tocado a mano; la copia de datos funciona y deja producción intacta; desarrollo arranca aislado y la migración de ids funciona con datos reales (785 clientes, 734 referencias). **Sin probar todavía:** un despliegue real con `deploy.bat` (parada y arranque del servicio), porque solo puede hacerse en producción. El del 8 de diciembre se hizo a mano; el primero con `deploy.bat` será el del bloque fiscal.', { before: 80 }),

    H2('8.8 Bloque de usuarios y seguridad (hallazgos 14, 17, 23, 24, 28, 29, 30)'),
    bullets([
        '**Cambio de contraseña obligatorio en el servidor (23):** mientras esté pendiente, el servidor solo permite ver la sesión, cambiar la contraseña y salir. Los datos se cargan cuando se cambia.',
        '**Sesiones (17):** tokens de 256 bits. El servidor guarda solo su huella SHA-256 en `sesiones.json`, así que sobreviven a reinicios y despliegues. Cerrar sesión, borrar un usuario o restablecer su contraseña las revoca también tras reiniciar.',
        '**Token fuera de la URL (17):** la descarga de copias se hace con el token en la cabecera; el servidor ya no acepta `?token=`.',
        '**Rol desde el servidor (29):** al recargar, el usuario, el rol y el cambio pendiente se piden a `/api/sesion`; modificar `localStorage` no da más permisos ni muestra más menús.',
        '**Socket.IO (28, 30):** solo acepta conexiones con sesión válida y desde la propia aplicación. Se desconecta al cerrar sesión y se reconecta solo tras un reinicio. Logística vuelve a recibir los avisos en tiempo real.',
        '**XSS (14):** los datos introducidos por usuarios se escapan en todas las plantillas de facturación, presupuestos, factura/PDF, clientes, usuarios, eventos, copias y logística (unos 95 puntos). Un «<» o «&» en una descripción ya no rompe la factura.',
        '**Cabeceras:** `X-Content-Type-Options`, `X-Frame-Options` y `Referrer-Policy`; sin `X-Powered-By`.',
        '**Textos (24):** los roles del alta de usuarios describen los permisos reales, y la pantalla de login ya no anuncia un «cifrado SSL» inexistente (relacionado con el 26).',
    ]),
    tabla(['Prueba', 'Qué se comprobó', 'Resultado'], [
        ['API (23 comprobaciones)', 'Cambio obligatorio (403 hasta cambiarla), token en URL rechazado, sesiones guardadas sin el token real, recuperadas tras reiniciar, revocadas y cerradas también tras reiniciar, Socket.IO con y sin sesión, CORS y cabeceras.', 'OK'],
        ['Navegador: cambio obligatorio', 'Usuario con contraseña restablecida: solo ve su perfil, sin datos ni errores; al cambiarla se cargan los datos y se conecta el tiempo real.', 'OK'],
        ['Navegador: XSS', 'Cliente con `<img onerror>` y `<script>` en nombre, NIF y dirección: se ve como texto en el directorio, la factura, la vista previa y logística; no se ejecuta nada.', 'OK'],
        ['Navegador: sesiones y rol', 'Recargar y reiniciar el servidor sin perder la sesión; el tiempo real se reconecta; el rol modificado en localStorage se corrige desde el servidor.', 'OK'],
        ['Navegador: descarga de copias', 'Descarga como admin sin token en la URL (200).', 'OK'],
    ], [2800, 5638, 1200], { colorear: [2] }),
);

// ── 8.9 BLOQUE FISCAL ────────────────────────────────────────────────────────
add(
    H2('8.9 Bloque fiscal (hallazgos 6, 7, 8, 9, 21 y parte del 5)'),
    P('Decisiones tomadas: seguir la numeración actual (la próxima factura será la **INV-029**), llevar las rectificativas en una serie aparte (**R-001**, R-002…) y permitir otros tipos de IVA y facturas sin IVA con su motivo. Está en la carpeta de desarrollo, **sin commit y sin desplegar**.'),
    bullets([
        '**Emisión en el servidor (6, 8):** el navegador solo envía el cliente, los conceptos, el tipo de IVA y, si es 0 %, el motivo. El servidor asigna el número, la fecha (hora de España) y los importes, y sella la factura. Diez emisiones simultáneas reciben diez números seguidos, sin huecos ni repetidos.',
        '**Facturas inmutables (6):** ya no hay botones de editar ni borrar, y el servidor rechaza cualquier cambio en las facturas que llegue con la lista completa (responde 409 y pide recargar la página). Así tampoco puede tocarlas una pestaña abierta con la versión anterior.',
        '**Un solo formato de número (8):** INV-029 en pantalla, vista previa, PDF, nombre del fichero, ZIP y `verifactu.js`. Las facturas antiguas se muestran como «INV-» + id con 3 cifras, igual que antes.',
        '**Céntimos (9):** cada línea y la cuota se redondean a céntimos (redondeo comercial) y total = base + cuota. Las 28 facturas anteriores conservan los importes con que se emitieron, porque no se pueden modificar.',
        '**Datos del cliente congelados (21):** cada factura guarda una copia de los datos del cliente al emitirla; editar el cliente después no cambia sus facturas. La ficha del cliente las sigue encontrando por id o por NIF.',
        '**Rectificativas (7):** botón «Rectificar» en cada factura ordinaria. Se elige la causa (R1: error fundado en derecho o art. 80 Uno, Dos y Seis LIVA; R4: otras causas), se escribe el motivo y se indican las diferencias; un botón rellena la anulación completa con los importes en negativo. Se imprimen la factura rectificada, su fecha, la causa y el motivo. Por defecto usa los datos del cliente de la factura original, pero se pueden elegir los actuales. Una rectificativa no se puede rectificar a su vez.',
        '**Tipos de IVA y exenciones:** 21, 10, 4 o 0 %. Sin IVA es obligatorio indicar el motivo, que se imprime: exenta (art. 20, 21 o 25 LIVA), no sujeta (art. 69, o 69 y 70), inversión del sujeto pasivo (art. 84) u otro motivo escrito a mano. Al aceptar un presupuesto al 0 % también se pide.',
        '**Texto engañoso retirado (parte del 5):** la factura ya no muestra el QR que apuntaba a `dadoga31.github.io` ni la frase de cumplimiento de la Ley 11/2021 y el RD 1007/2023.',
        '**Huella interna (versión 2):** SHA-256 del contenido fiscal (número, fecha, cliente, conceptos, importes, IVA, exención y rectificación), encadenada con la factura anterior. Sirve para detectar alteraciones; **no es la huella de VeriFactu**.',
        '**Registro de eventos:** «Factura INV-xxx emitida a … por … €» y las rectificaciones, con el usuario que las emitió.',
        '**Código:** las reglas están en el módulo nuevo `facturacion.js`; el servidor añade `POST /api/facturas` y `POST /api/facturas/:id/rectificar`.',
    ]),
    tabla(['Prueba', 'Qué se comprobó', 'Resultado'], [
        ['API (59 comprobaciones)', 'Redondeo; número, fecha, importes y cliente asignados por el servidor (los que manda el navegador se ignoran); IVA al 0 % con y sin motivo; validaciones; facturas inmutables (modificar, borrar o añadir por `/api/datos` → 409); copia de los datos del cliente; rectificativas R-001 a R-003, también de una factura antigua; 10 emisiones simultáneas; cadena de huellas; usuario sin privilegios; eventos; reinicio y espejo JSON.', 'OK'],
        ['Navegador (copia de prueba)', 'Número previsto; emisión al 21 % y al 0 % con motivo; rectificativa R-001 con la referencia a la original, la causa y el motivo; aceptar presupuestos (al 0 % pide el motivo); vista previa y PDF sin el QR ni el texto antiguos; renombrar un cliente no cambia sus 4 facturas; sin errores en la consola.', 'OK'],
    ], [2800, 5638, 1200], { colorear: [2] }),
    espacio(),
    recuadro('A revisar con la gestoría', [
        'Los textos de exención y no sujeción que se imprimen (constante `EXENCIONES` de `facturacion.js`) y las dos causas de rectificación.',
        'Si conviene una serie por año (por ejemplo, 2027-0001) a partir del 1 de enero. Ahora la serie INV- continúa sin reiniciarse.',
        'El texto de protección de datos de la factura, que aún cita la LO 15/1999 (hallazgo 10).',
    ], 'info'),
);

// ── 9. DESPLIEGUE ────────────────────────────────────────────────────────────
add(
    H1('9. Despliegue del bloque fiscal'),
    P('Las correcciones de las secciones 8.1 a 8.8 ya están en producción: se desplegaron a mano el 8 de diciembre de 2026 y la migración de ids terminó bien (788 clientes y 734 referencias de logística). Queda desplegar el bloque fiscal (8.9), que será **el primer despliegue con el `deploy.bat` nuevo**.'),
    recuadro('Antes de empezar', [
        'Hazlo cuando **nadie esté usando la aplicación** ni tenga una factura a medio escribir. Las sesiones se conservan, pero todos tendrán que recargar la página.',
        '**No emitas facturas de prueba en producción:** desde este bloque no se pueden modificar ni borrar. La primera factura real será la **INV-029**.',
    ], 'aviso'),
    espacio(),
    H2('9.1 Pasos'),
    P('En la **carpeta de desarrollo**:', { after: 60, keepNext: true }),
    numerada([
        'Revisar los cambios (`git diff`) y hacer commit en `main` (o en una rama y fusionarla).',
        'Subirlo a GitHub: `git push origin main`.',
    ]),
    P('En **producción**, con la aplicación sin usar:', { before: 100, after: 60, keepNext: true }),
    numerada([
        'Crear una copia manual desde Administración → Copias de seguridad y **descargarla fuera del PC**.',
        'Doble clic en `deploy.bat` (pide permisos de administrador; `deploy.bat simular` enseña antes qué se desplegaría). Comprueba, hace copia, actualiza, arranca y vuelve atrás solo si algo falla.',
        'Pedir a todos que recarguen el navegador (F5).',
        'Comprobar **sin emitir nada**: el listado muestra las facturas INV-001 a INV-028; la vista previa de una factura antigua ya no lleva el QR ni el texto de VeriFactu; en «Nueva factura» el número previsto es INV-029 y el IVA ofrece 21, 10, 4 y 0 %.',
    ]),
    H2('9.2 Qué cambia para los usuarios'),
    bullets([
        'Las facturas emitidas **no se pueden editar ni borrar**. Para corregir una se usa el botón **Rectificar**, que emite una rectificativa (R-001, R-002…).',
        'El número que aparece al preparar una factura es el **previsto**: el definitivo lo asigna el servidor al emitirla.',
        'Se puede elegir el tipo de IVA (21, 10, 4 o 0 %). Sin IVA hay que elegir el motivo, que se imprime en la factura.',
        'Quien tenga la página abierta desde antes del despliegue verá «Recarga la página (F5)» al guardar: no se pierde nada, solo hay que recargar.',
        'Editar un cliente ya no cambia sus facturas emitidas.',
    ]),
    H2('9.3 Marcha atrás'),
    P('`deploy.bat` vuelve solo a la versión anterior si la aplicación no responde tras el despliegue. Para volver atrás a mano más tarde, hay que restaurar el código del commit `87d4df6` y reiniciar el servicio; los datos son compatibles, así que no hace falta restaurar ninguna copia. **Atención:** la versión anterior permitiría editar o borrar las facturas emitidas con el bloque fiscal y mostraría las rectificativas con un número «INV-» que no es el suyo. No conviene volver atrás después de emitir rectificativas.'),
);

// ── 10. HOJA DE RUTA ─────────────────────────────────────────────────────────
const TAM = 'Tamaño orientativo: Pequeño = menos de 1 día · Medio = 1 a 3 días · Grande = más de 3 días.';
add(
    H1('10. Pendiente de implementar: hoja de ruta'),
    P('Ordenado por fases. Los números entre paréntesis remiten a la sección 7. ' + TAM, { run: { color: C.gris } }),
    P('Con el aplazamiento de VeriFactu al 6 de octubre de 2028 (RD-ley 43/2026), la hoja de ruta se ha replanteado: primero la base fiscal, ya hecha en desarrollo, y la integración con la AEAT pasa a una fase propia en 2028 (10.4).'),
    H2('10.1 Fase 1 — Despliegue, operación y base fiscal (diciembre de 2026)'),
    tabla(['Tarea', 'Qué hay que hacer', 'Tamaño'], [
        ['F1. Desplegar lo corregido', 'Correcciones críticas, separación de entornos y bloque de seguridad. Desplegado a mano el 8-dic-2026.', 'Hecho'],
        ['F2. Separar desarrollo y producción (22, 27)', 'Carpeta de desarrollo aparte; producción solo recibe cambios por git con el `deploy.bat` nuevo.', 'Hecho'],
        ['F3. Copias fuera del equipo (11)', 'Copia diaria (al arrancar y cada 24 h, comprobando la fecha de la última), hecha desde SQLite, y copia a un USB, NAS o nube. Probar una restauración.', 'Pequeño'],
        ['F4. Emisión controlada por el servidor (6, 8)', 'El servidor asigna número, fecha e importes y sella; no se pueden modificar ni borrar facturas emitidas; un único formato de número (INV-029).', 'Corregido (desarrollo)'],
        ['F5. Importes en céntimos (9)', 'Cuota redondeada a céntimos y total = base + cuota.', 'Corregido (desarrollo)'],
        ['F6. No modificar facturas emitidas (21)', 'Cada factura guarda una copia fija de los datos del cliente.', 'Corregido (desarrollo)'],
        ['F8. Rectificativas (7)', 'Serie R-, causas R1 y R4, referencia a la factura original, motivo impreso y PDF.', 'Corregido (desarrollo)'],
        ['F11. Desplegar el bloque fiscal', 'Commit, subida a GitHub y primer despliegue con `deploy.bat` (sección 9).', 'Pequeño'],
        ['F12. Textos legales (10)', 'Sustituir la cita a la LO 15/1999 por el RGPD y la LOPDGDD 3/2018. Revisar con la gestoría los textos de exención y las causas de rectificación (8.9).', 'Pequeño'],
    ], [3000, 5338, 1300], { negritaCol0: true, colorear: [2] }),
    espacio(),
    H2('10.2 Fase 2 — Robustez y seguridad'),
    tabla(['Tarea', 'Qué hay que hacer', 'Tamaño'], [
        ['R1. Conflictos en logística y presupuestos (13)', 'El mismo control de versión y reintento que en clientes.', 'Medio'],
        ['R2. Escapar todos los textos (14)', 'Usar `escaparHTML` en tablas, factura, PDF, presupuestos y logística.', 'Corregido'],
        ['R3. Cambio de contraseña exigido por el servidor (23)', 'Bloquear la API, salvo el perfil, mientras la contraseña no se cambie, y recargar los datos después.', 'Corregido'],
        ['R4. Sesiones persistentes (17)', 'Que sobrevivan a los reinicios del servicio; descargar copias sin el token en la URL.', 'Corregido'],
        ['R5. Un solo sistema de actualización (18)', 'Elegir git + `deploy.bat` o el .myl; si es el .myl, que incluya todos los ficheros (también `facturacion.js`) y vaya firmado.', 'Medio'],
        ['R6. HTTPS en la red local (26)', 'Certificado local o proxy (por ejemplo Caddy) para cifrar el tráfico.', 'Pequeño–Medio'],
        ['R7. Guardado por registro (15)', 'Guardar solo lo que cambia, en vez de reescribir toda la base de datos y el JSON.', 'Grande'],
        ['R8. Carga más rápida (16)', 'Compilar Tailwind a un .css y permitir que el navegador guarde en caché `/vendor`.', 'Pequeño'],
    ], [3200, 5138, 1300], { negritaCol0: true, colorear: [2] }),
    espacio(),
    H2('10.3 Fase 3 — Limpieza y calidad'),
    tabla(['Tarea', 'Qué hay que hacer', 'Tamaño'], [
        ['L1. Eliminar código sin uso (19)', 'Borrar ficheros sueltos y el sistema de usuarios ficticio de logística.', 'Pequeño'],
        ['L2. Tests en el repositorio (20)', 'Incorporar las pruebas de API, de migración y del bloque fiscal usadas en noviembre y diciembre, y añadir `npm test`.', 'Pequeño–Medio'],
        ['L3. Coherencia de la interfaz (20, 24, 25)', 'Sustituir los alert() por SweetAlert; dar tipo y forma de pago a los clientes creados desde logística. (Los textos de los roles ya están corregidos.)', 'Pequeño'],
    ], [3200, 5138, 1300], { negritaCol0: true, colorear: [2] }),
    espacio(),
    H2('10.4 Fase 4 — VeriFactu (antes del 6 de octubre de 2028)'),
    tabla(['Tarea', 'Qué hay que hacer', 'Tamaño'], [
        ['F7. Integrar VeriFactu (5)', 'Llamar a `procesarFacturaNueva` al emitir, desde `facturacion.js`; guardar registro, huella, QR y estado; imprimir el QR oficial con la leyenda «VERI*FACTU»; registros de las rectificativas (R1–R5) y de anulación; calificación de las operaciones exentas y no sujetas (5.2).', 'Medio–Grande'],
        ['F9. Envío a la AEAT (5)', 'Conseguir el certificado; envío SOAP con TLS mutuo; cola, reintentos y estados; pruebas en preproducción; paso a producción.', 'Grande'],
        ['F10. Revisión legal de VeriFactu (5)', 'Elegir la modalidad (VERI*FACTU o no); datos del sistema informático; declaración responsable; validar el XML contra los XSD. Con la gestoría.', 'Pequeño–Medio'],
    ], [3000, 5338, 1300], { negritaCol0: true }),
    P('Conviene empezar con margen y comprobar antes si la normativa (Reglamento, Orden y esquemas de la AEAT) ha cambiado desde que se escribió `verifactu.js`.', { before: 100, run: { color: C.gris, italics: true } }),
    espacio(),
    H2('10.5 Mejoras funcionales (opcionales)'),
    bullets([
        'Líneas de factura con cantidad × precio unitario.',
        'Varios tipos de IVA en una misma factura e IRPF (las facturas exentas, no sujetas o con inversión del sujeto pasivo ya se pueden emitir).',
        'Series de facturación por año.',
        'Estado de cobro (pendiente, cobrada, vencida) y fecha de vencimiento.',
        'Envío de facturas por email desde la aplicación.',
        'Datos del emisor, IBAN y textos legales configurables sin tocar el código.',
        'Informes para la gestoría (IVA por trimestre, exportación contable).',
    ]),
    H2('10.6 Calendario orientativo'),
    tabla(['Periodo', 'Objetivo'], [
        ['Diciembre de 2026', 'F11: desplegar el bloque fiscal. F12: textos legales con la gestoría. F3: copias fuera del equipo. Decidir cómo hacer R6 (HTTPS).'],
        ['Primer trimestre de 2027', 'Fase 2: robustez y seguridad.'],
        ['Resto de 2027', 'Fase 3 y las mejoras funcionales que se decidan.'],
        ['Primer semestre de 2028', 'Fase 4: F7 y F10; pedir el certificado y probar F9 en preproducción.'],
        ['Antes del 6 de octubre de 2028', 'F9 en producción: VeriFactu operativo.'],
    ], [2600, 7038], { negritaCol0: true }),
    P('Calendario orientativo. El plazo de VeriFactu es el del RD-ley 43/2026: confirmarlo con la gestoría y revisarlo si vuelve a cambiar.', { before: 100, run: { color: C.gris, italics: true } }),
);

// ── 11. ANEXOS ───────────────────────────────────────────────────────────────
add(
    H1('11. Anexos: configuración y glosario'),
    H2('11.1 Configuración clave'),
    tabla(['Elemento', 'Valor', 'Dónde'], [
        ['Puerto', '3000 (se puede cambiar con la variable `PORT`)', '`servidor.js`'],
        ['Carpeta de instalación', '`C:\\Users\\docas\\Documents\\MYL-FACTURACION copia`', 'Servicio Windows'],
        ['Base de datos', '`datos.sqlite` + espejo `base_de_datos.json`', 'Raíz del proyecto'],
        ['Copias de seguridad', '`copias_seguridad/`', 'Raíz del proyecto'],
        ['Registros del servicio', '`daemon/`', 'Raíz del proyecto'],
        ['Duración de la sesión', '12 h en el servidor; 10 min de inactividad en el navegador. Las sesiones sobreviven a reinicios (`sesiones.json`)', '`servidor.js`, `app.js`'],
        ['Desarrollo', '`C:\\Users\\docas\\Documents\\MYL-FACTURACION-dev` · puerto 3001 · solo localhost', '`entorno.json` (fuera de git)'],
        ['Límite de login', '5 fallos → 15 min de bloqueo', '`servidor.js`'],
        ['Política de contraseñas', 'Mínimo 10 caracteres, mayúscula, minúscula, número y símbolo', '`servidor.js`, `app.js`'],
        ['Registro de eventos', 'Máximo 1.000 entradas', '`servidor.js`'],
        ['Copia automática', 'Cada 7 días; guarda 52', '`servidor.js`'],
        ['Emisor', 'Myl Express Logística S.L. · B26658302', '`app.js`, `verifactu.js`'],
        ['Series de facturación', 'INV-029, INV-030… (ordinarias) · R-001, R-002… (rectificativas)', '`facturacion.js` (bloque fiscal)'],
        ['Tipos de IVA', '21, 10, 4 y 0 % (al 0 %, motivo obligatorio)', '`facturacion.js` (bloque fiscal)'],
        ['Entorno VeriFactu', 'Preproducción (motor sin integrar)', '`verifactu.js`'],
        ['Repositorio', '`github.com/dadoga31/crm-myl-express` (ramas main y dev)', 'GitHub'],
        ['Rama de trabajo', '`main` en la carpeta de desarrollo (bloque fiscal sin commit)', 'Local'],
        ['Registro de despliegues', '`actualizaciones\\despliegues.log` (se crea en el primer despliegue con `deploy.bat`)', 'Producción'],
    ], [2600, 4538, 2500], { negritaCol0: true }),
    espacio(),
    H2('11.2 Glosario'),
    tabla(['Término', 'Significado'], [
        ['VeriFactu / VERI*FACTU', 'Modalidad del Reglamento de sistemas de facturación en la que cada registro de factura se envía a la AEAT en el momento de emitirla.'],
        ['SIF', 'Sistema informático de facturación: el software que emite las facturas (aquí, MYL Facturación).'],
        ['Huella', 'Código SHA-256 de cada registro que incluye la huella del registro anterior, de forma que cualquier alteración rompe la cadena.'],
        ['Factura rectificativa', 'Factura que corrige o anula otra ya emitida; es la única manera legal de cambiar una factura emitida.'],
        ['Serie de facturación', 'Secuencia de números correlativos. Aquí: INV- para las facturas ordinarias y R- para las rectificativas.'],
        ['Exenta / no sujeta', 'Operación que no lleva IVA por una exención legal (art. 20 a 25 de la Ley 37/1992) o porque no se entiende realizada en España (art. 69 y 70). La factura debe indicar el motivo.'],
        ['Inversión del sujeto pasivo', 'El IVA lo declara el cliente y no el emisor: la factura va sin IVA e indica el motivo.'],
        ['Declaración responsable', 'Documento en el que el productor del software declara que cumple el Reglamento; necesario al ser software propio.'],
        ['Certificado de representante', 'Certificado electrónico de la empresa necesario para enviar los registros a la AEAT.'],
        ['Escalada de privilegios', 'Que un usuario consiga más permisos de los que le corresponden.'],
        ['Path traversal', 'Usar «..» en una ruta para acceder a ficheros fuera de la carpeta prevista.'],
        ['XSS', 'Inyección de código en una página a través de textos que no se escapan.'],
        ['Rama / worktree', 'Línea de trabajo separada en git / copia de trabajo en otra carpeta, para no tocar producción.'],
        ['WAL', 'Modo de SQLite que escribe primero en un fichero `-wal` para ganar seguridad y rendimiento.'],
    ], [2600, 7038], { negritaCol0: true }),
);

// ══════════════════════════════════════════════════════════════════════════════
const doc = new Document({
    creator: 'MYL Express Logística',
    title: 'MYL Facturación — Documentación del proyecto',
    description: 'Documentación técnica, estado y hoja de ruta',
    styles: {
        default: { document: { run: { font: FUENTE, size: 21, color: C.texto } } },
        paragraphStyles: [
            { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
              run: { font: FUENTE, size: 34, bold: true, color: C.morado },
              paragraph: { spacing: { before: 0, after: 200 }, keepNext: true, outlineLevel: 0,
                  border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: C.moradoClaro, space: 6 } } } },
            { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
              run: { font: FUENTE, size: 26, bold: true, color: C.moradoMedio },
              paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
            { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
              run: { font: FUENTE, size: 22, bold: true, color: C.texto },
              paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
        ],
    },
    numbering: {
        config: [
            { reference: VINETA, levels: [
                { level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } } } },
                { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 800, hanging: 260 } } } },
            ] },
            ...configsNumeradas,
        ],
    },
    sections: [{
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134, header: 567, footer: 567 } }, titlePage: true },
        headers: {
            default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
                children: [new TextRun({ text: 'MYL Facturación · Documentación del proyecto · v1.2 (8-dic-2026)', size: 16, color: C.gris })] })] }),
            first: new Header({ children: [new Paragraph({ children: [] })] }),
        },
        footers: {
            default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
                children: [new TextRun({ children: ['Página ', PageNumber.CURRENT, ' de ', PageNumber.TOTAL_PAGES], size: 16, color: C.gris })] })] }),
            first: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: 'Documento interno · Myl Express Logística S.L.', size: 16, color: C.gris })] })] }),
        },
        children: cuerpo,
    }],
});

Packer.toBuffer(doc).then(buf => {
    fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
    fs.writeFileSync(SALIDA, buf);
    console.log('Generado:', SALIDA, (buf.length / 1024).toFixed(1) + ' KB');
});
