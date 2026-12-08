'use strict';
/* ============================================================================
   REGLAS FISCALES DE LA EMISIÓN DE FACTURAS
   ----------------------------------------------------------------------------
   El servidor es el único que crea facturas: asigna el número, la fecha y los
   importes, congela los datos del cliente y sella la factura. Una vez emitida
   no se modifica ni se borra; los errores se corrigen con una rectificativa.

   Normativa: Reglamento de facturación (RD 1619/2012) y Ley del IVA (37/1992).
     · Numeración correlativa dentro de cada serie; las rectificativas, en una
       serie propia (art. 6.1.a RD 1619/2012).
     · Si no se repercute IVA, la factura indica el motivo (art. 6.1.j y m).
     · La rectificativa identifica la factura rectificada y la causa (art. 15).

   Este módulo no guarda nada: recibe la lista de facturas y devuelve la factura
   nueva. Así se puede probar por separado (ver docs y pruebas).
   ============================================================================ */

const crypto = require('crypto');

// ─── Series ───────────────────────────────────────────────────────────────────
// La serie INV es la de siempre (INV-001 … INV-028 en 2026). Las facturas
// antiguas no guardan `serie` ni `numero`: su número es su `id`.
const SERIES = {
    ordinaria:     { serie: 'INV', prefijo: 'INV-', digitos: 3 },
    rectificativa: { serie: 'R',   prefijo: 'R-',   digitos: 3 },
};

// ─── IVA ──────────────────────────────────────────────────────────────────────
const TIPOS_IVA = [21, 10, 4, 0];

// Motivos para facturar sin IVA. El texto es el que se imprime en la factura.
// Revisar con la gestoría antes de usar uno nuevo.
const EXENCIONES = {
    'exenta-art20': 'Operación exenta de IVA (artículo 20 de la Ley 37/1992).',
    'exenta-art21': 'Operación exenta de IVA (artículo 21 de la Ley 37/1992): exportación o servicio relacionado con exportaciones.',
    'exenta-art25': 'Entrega intracomunitaria exenta de IVA (artículo 25 de la Ley 37/1992).',
    'no-sujeta-ue': 'Operación no sujeta al IVA español (artículo 69 de la Ley 37/1992). Inversión del sujeto pasivo.',
    'no-sujeta':    'Operación no sujeta al IVA español por reglas de localización (artículos 69 y 70 de la Ley 37/1992).',
    'isp':          'Inversión del sujeto pasivo (artículo 84.Uno.2º de la Ley 37/1992).',
    'otra':         null, // texto libre escrito por el usuario
};

// ─── Rectificativas ───────────────────────────────────────────────────────────
// Códigos de la AEAT (se usarán también en VeriFactu): R1 y R4.
const CAUSAS_RECTIFICACION = {
    R1: 'Error fundado en derecho, devolución, descuento, cambio de precio u operación anulada (art. 80 Uno, Dos y Seis de la Ley 37/1992)',
    R4: 'Otras causas (por ejemplo, errores en los datos de la factura)',
};

const MAX_LINEAS = 100;
const MAX_IMPORTE = 10000000; // 10 millones por línea: evita errores de tecleo absurdos

// Error de validación: el mensaje se puede mostrar tal cual al usuario
class ErrorFactura extends Error {}

// ─── Importes en céntimos ─────────────────────────────────────────────────────
// Se calcula con enteros (céntimos) para que base + cuota = total siempre.
// Redondeo al céntimo más próximo; el medio céntimo, hacia arriba (lejos de cero).
function redondearEntero(x) {
    const abs = Math.round(Number(Math.abs(x).toPrecision(15)));
    return x < 0 && abs !== 0 ? -abs : abs;
}
function aCentimos(euros) {
    return redondearEntero(Number(euros) * 100);
}
function aEuros(centimos) {
    return centimos / 100;
}

// Conceptos ya redondeados a céntimos + base, cuota y total
function calcularImportes(conceptos, ivaPorcentaje) {
    const lineas = conceptos.map(c => ({ descripcion: c.descripcion, importe: aEuros(aCentimos(c.importe)) }));
    const baseC = lineas.reduce((s, l) => s + aCentimos(l.importe), 0);
    const cuotaC = redondearEntero(baseC * ivaPorcentaje / 100);
    return {
        conceptos: lineas,
        subtotal: aEuros(baseC),
        iva: aEuros(cuotaC),
        total: aEuros(baseC + cuotaC),
    };
}

// ─── Numeración ───────────────────────────────────────────────────────────────
function serieDe(f) { return f.serie || 'INV'; }
function numeroEnSerie(f) { return Number(f.numero ?? f.id) || 0; }
function formatearNumero(conf, numero) {
    return conf.prefijo + String(numero).padStart(conf.digitos, '0');
}
// Número tal como se imprime (INV-013, R-001). Las antiguas se calculan desde el id.
function numeroVisible(f) {
    return f.numSerie || formatearNumero(SERIES.ordinaria, Number(f.id) || 0);
}
function siguienteNumero(facturas, serie) {
    return facturas.filter(f => serieDe(f) === serie).reduce((m, f) => Math.max(m, numeroEnSerie(f)), 0) + 1;
}
// Clave interna única (no se imprime): la mayor + 1
function siguienteId(facturas) {
    return facturas.reduce((m, f) => Math.max(m, Number(f.id) || 0), 0) + 1;
}

// Fecha de expedición en hora local de España (no UTC: a las 00:30 ya es el día siguiente)
function fechaLocalISO(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ─── Validaciones ─────────────────────────────────────────────────────────────
function texto(v, max) {
    return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function validarConceptos(conceptos) {
    if (!Array.isArray(conceptos) || conceptos.length === 0) {
        throw new ErrorFactura('La factura debe tener al menos un concepto.');
    }
    if (conceptos.length > MAX_LINEAS) {
        throw new ErrorFactura(`Una factura no puede tener más de ${MAX_LINEAS} conceptos.`);
    }
    return conceptos.map((c, i) => {
        const descripcion = texto(c && c.descripcion, 500);
        const importe = Number(c && c.importe);
        if (!descripcion) throw new ErrorFactura(`El concepto ${i + 1} no tiene descripción.`);
        if (!Number.isFinite(importe)) throw new ErrorFactura(`El importe del concepto ${i + 1} no es válido.`);
        if (Math.abs(importe) > MAX_IMPORTE) throw new ErrorFactura(`El importe del concepto ${i + 1} es demasiado alto.`);
        return { descripcion, importe };
    });
}

// Devuelve { ivaPorcentaje, exencion } ya validados. Sin IVA, el motivo es obligatorio.
function validarIva(ivaPorcentaje, exencion) {
    const tipo = Number(ivaPorcentaje);
    if (!TIPOS_IVA.includes(tipo)) {
        throw new ErrorFactura(`Tipo de IVA no válido. Tipos permitidos: ${TIPOS_IVA.join(', ')} %.`);
    }
    if (tipo !== 0) return { ivaPorcentaje: tipo, exencion: null };

    const codigo = exencion && exencion.codigo;
    if (!codigo || !Object.prototype.hasOwnProperty.call(EXENCIONES, codigo)) {
        throw new ErrorFactura('Una factura sin IVA debe indicar el motivo (exenta, no sujeta o inversión del sujeto pasivo).');
    }
    const txt = codigo === 'otra' ? texto(exencion.texto, 300) : EXENCIONES[codigo];
    if (!txt || txt.length < 5) {
        throw new ErrorFactura('Escribe el motivo por el que la factura no lleva IVA.');
    }
    return { ivaPorcentaje: 0, exencion: { codigo, texto: txt } };
}

// Copia de los datos del cliente en el momento de emitir. La factura conserva
// estos datos aunque después se edite la ficha del cliente.
function instantaneaCliente(c) {
    if (!c || typeof c !== 'object') throw new ErrorFactura('Falta el cliente de la factura.');
    const campos = ['id', 'tipo', 'nombre', 'nif', 'pago', 'email', 'tlf', 'dir', 'cp', 'pob', 'prov'];
    const copia = {};
    for (const k of campos) if (c[k] !== undefined && c[k] !== null) copia[k] = c[k];
    if (!texto(copia.nombre, 300)) throw new ErrorFactura('El cliente no tiene nombre: complétalo en su ficha antes de facturar.');
    if (!texto(copia.nif, 50)) throw new ErrorFactura('El cliente no tiene NIF: complétalo en su ficha antes de facturar.');
    return copia;
}

// ─── Sellado (cadena interna de integridad) ──────────────────────────────────
// Cada factura guarda la huella SHA-256 de su contenido fiscal y la de la
// anterior. No es el registro VeriFactu (aplazado a 2028): sirve para detectar
// cualquier modificación posterior de los datos.
function ultimaHuella(facturas) {
    const ultima = facturas.reduce((m, f) => (!m || (Number(f.id) || 0) > (Number(m.id) || 0) ? f : m), null);
    return (ultima && ultima.hash) || '';
}
function contenidoSellado(f) {
    return JSON.stringify({
        v: 2, id: f.id, numSerie: f.numSerie, tipo: f.tipo, fecha: f.fecha,
        nif: f.cliente.nif, nombre: f.cliente.nombre,
        conceptos: f.conceptos, subtotal: f.subtotal, iva: f.iva, ivaPorcentaje: f.ivaPorcentaje,
        exencion: f.exencion, total: f.total, rectifica: f.rectifica || null,
        hash_anterior: f.hash_anterior,
    });
}
function sellar(f, huellaAnterior) {
    f.hash_anterior = huellaAnterior;
    f.hashVersion = 2;
    f.hash = crypto.createHash('sha256').update(contenidoSellado(f), 'utf8').digest('hex');
    return f;
}
// Comprueba la huella de una factura sellada con este módulo (hashVersion 2)
function huellaCorrecta(f) {
    if (f.hashVersion !== 2) return null; // las antiguas usan otro formato
    return crypto.createHash('sha256').update(contenidoSellado(f), 'utf8').digest('hex') === f.hash;
}

// ─── Creación ─────────────────────────────────────────────────────────────────
function esRectificativa(f) {
    return f.tipo === 'rectificativa' || serieDe(f) === 'R';
}

// Factura ordinaria nueva. `facturas` es la lista actual (no se modifica).
function crearFactura(facturas, { cliente, conceptos, ivaPorcentaje, exencion, origenPresupuesto, usuario, ahora = new Date() }) {
    const lineas = validarConceptos(conceptos);
    const iva = validarIva(ivaPorcentaje, exencion);
    const importes = calcularImportes(lineas, iva.ivaPorcentaje);
    if (importes.subtotal < 0) {
        throw new ErrorFactura('El total de la factura no puede ser negativo. Para devolver o descontar importes ya facturados, emite una rectificativa.');
    }
    const conf = SERIES.ordinaria;
    const numero = siguienteNumero(facturas, conf.serie);
    const f = {
        id: siguienteId(facturas),
        serie: conf.serie,
        numero,
        numSerie: formatearNumero(conf, numero),
        tipo: 'ordinaria',
        fecha: fechaLocalISO(ahora),
        cliente: instantaneaCliente(cliente),
        ...importes,
        ivaPorcentaje: iva.ivaPorcentaje,
        exencion: iva.exencion,
    };
    const origen = texto(origenPresupuesto, 40);
    if (origen) f.origenPresupuesto = origen;
    f.emitidaPor = usuario || '';
    f.emitidaEn = ahora.toISOString();
    return sellar(f, ultimaHuella(facturas));
}

// Rectificativa por diferencias: sus conceptos son lo que se suma (positivo) o
// se resta (negativo) a la factura original. Para anularla entera, los mismos
// conceptos en negativo.
function crearRectificativa(facturas, original, { cliente, causa, motivo, conceptos, ivaPorcentaje, exencion, usuario, ahora = new Date() }) {
    if (!original) throw new ErrorFactura('La factura que quieres rectificar no existe.');
    if (esRectificativa(original)) {
        throw new ErrorFactura('No se rectifica una rectificativa: emite otra rectificativa de la factura original.');
    }
    if (!Object.prototype.hasOwnProperty.call(CAUSAS_RECTIFICACION, causa)) {
        throw new ErrorFactura('Indica la causa de la rectificación.');
    }
    const motivoTxt = texto(motivo, 500);
    if (motivoTxt.length < 5) throw new ErrorFactura('Describe el motivo de la rectificación (se imprime en la factura).');

    const lineas = validarConceptos(conceptos);
    const iva = validarIva(ivaPorcentaje, exencion);
    const importes = calcularImportes(lineas, iva.ivaPorcentaje);
    const conf = SERIES.rectificativa;
    const numero = siguienteNumero(facturas, conf.serie);
    const f = {
        id: siguienteId(facturas),
        serie: conf.serie,
        numero,
        numSerie: formatearNumero(conf, numero),
        tipo: 'rectificativa',
        fecha: fechaLocalISO(ahora),
        cliente: instantaneaCliente(cliente),
        ...importes,
        ivaPorcentaje: iva.ivaPorcentaje,
        exencion: iva.exencion,
        rectifica: {
            id: original.id,
            numSerie: numeroVisible(original),
            fecha: original.fecha,
            causa,
            motivo: motivoTxt,
        },
        emitidaPor: usuario || '',
        emitidaEn: ahora.toISOString(),
    };
    return sellar(f, ultimaHuella(facturas));
}

module.exports = {
    SERIES, TIPOS_IVA, EXENCIONES, CAUSAS_RECTIFICACION, ErrorFactura,
    aCentimos, aEuros, calcularImportes,
    numeroVisible, siguienteNumero, siguienteId, fechaLocalISO, esRectificativa,
    validarConceptos, validarIva, instantaneaCliente,
    crearFactura, crearRectificativa, huellaCorrecta,
};
