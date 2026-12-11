const DB_NAME = 'AVSEC_Simulador_DB';
const DB_VERSION = 1;
const STORE_NAME = 'banco_imagenes';
const PENALIZACION_GENERAL = 2;
const PAUSA_INSPECCION_LIMPIA_MS = 3000;

let temporizadorInspeccionLimpia = null;

function limpiarTemporizadorInspeccion() {
    if (temporizadorInspeccionLimpia) {
        clearTimeout(temporizadorInspeccionLimpia);
        temporizadorInspeccionLimpia = null;
    }
}

function abrirDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

async function obtenerTodasImagenesDB() {
    try {
        const db = await abrirDB();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const store = tx.objectStore(STORE_NAME);
            const request = store.getAll();
            request.onsuccess = () => {
                const datos = request.result || [];
                datos.sort((a, b) => 
                    (a.nombreArchivoOriginal || '').localeCompare(b.nombreArchivoOriginal || '', undefined, { numeric: true, sensitivity: 'base' })
                );
                resolve(datos);
            };
            request.onerror = (e) => reject(e.target.error);
        });
    } catch (e) {
        return [];
    }
}

let estadoPrueba = {
    operadorNombre: "",
    maletasLista: [],
    indiceActual: 0,
    puntajeTotal: 0,
    puntajeMaximoPosible: 0,
    aciertosCorrectos: 0,
    animacionId: null,
    posicionX: 105,
    velocidadRiel: 0.25,
    enPausa: false,
    pausaConsumida: false,
    modoInspeccionActivo: false,
    evaluadoActual: false,
    clicRealizadoEnInspeccion: false
};

function validarClaveEvaluador(e) {
    e.preventDefault();
    const clave = document.getElementById('clave-evaluador').value;
    if (clave === "Evaluacion2026") {
        cambiarPantalla('pantalla-login-evaluador', 'pantalla-instrucciones');
    } else {
        document.getElementById('error-evaluador').classList.remove('hidden');
    }
}

async function iniciarPruebaOperador(e) {
    e.preventDefault();
    const nombre = document.getElementById('nombre-operador').value.trim();
    if (!nombre) return;

    estadoPrueba.operadorNombre = nombre;
    document.getElementById('header-nombre-operador').innerText = nombre;
    document.getElementById('badge-operador').classList.remove('hidden');

    await prepararNuevaPrueba();
    
    if (estadoPrueba.maletasLista.length === 0) {
        alert("No hay imágenes cargadas en el sistema. Configura el Módulo Administrador.");
        return;
    }

    const imgElem = document.getElementById('img-maleta');
    if (imgElem) {
        imgElem.removeEventListener('click', evaluarClicMaleta);
        imgElem.addEventListener('click', evaluarClicMaleta);
    }

    cambiarPantalla('pantalla-instrucciones', 'pantalla-simulador');
    cargarMaletaActual();
}

async function prepararNuevaPrueba() {
    limpiarTemporizadorInspeccion();
    const maletasCargadas = await obtenerTodasImagenesDB();
    estadoPrueba.maletasLista = [...maletasCargadas]; 
    estadoPrueba.indiceActual = 0;
    estadoPrueba.puntajeTotal = 0;
    estadoPrueba.puntajeMaximoPosible = 0;
    estadoPrueba.aciertosCorrectos = 0;
    window.historialEvaluacion = [];

    estadoPrueba.maletasLista.forEach(m => {
        estadoPrueba.puntajeMaximoPosible += (parseInt(m.puntosPosibles) || 10);
    });
}

function cargarMaletaActual() {
    limpiarTemporizadorInspeccion();

    if (estadoPrueba.indiceActual >= estadoPrueba.maletasLista.length) {
        finalizarPrueba();
        return;
    }

    const maleta = estadoPrueba.maletasLista[estadoPrueba.indiceActual];
    const imgElem = document.getElementById('img-maleta');
    
    imgElem.src = maleta.imagenOriginal;

    document.getElementById('contador-maletas').innerText = `${estadoPrueba.indiceActual + 1} / ${estadoPrueba.maletasLista.length}`;
    
    estadoPrueba.posicionX = 105;
    estadoPrueba.enPausa = false;
    estadoPrueba.pausaConsumida = false;
    estadoPrueba.modoInspeccionActivo = false;
    estadoPrueba.evaluadoActual = false;
    estadoPrueba.clicRealizadoEnInspeccion = false;
    
    document.getElementById('badge-pausa')?.classList.add('hidden');
    document.getElementById('overlay-instruccion-clic')?.classList.add('hidden');

    iniciarDesplazamiento();
}

function iniciarDesplazamiento() {
    cancelAnimationFrame(estadoPrueba.animacionId);
    const contenedor = document.getElementById('contenedor-maleta');

    function mover() {
        if (!estadoPrueba.enPausa && !estadoPrueba.modoInspeccionActivo) {
            estadoPrueba.posicionX -= estadoPrueba.velocidadRiel;
            if (contenedor) contenedor.style.left = `${estadoPrueba.posicionX}%`;

            if (estadoPrueba.posicionX < -120) {
                if (!estadoPrueba.evaluadoActual) {
                    evaluarRespuesta('OMISION');
                } else {
                    siguienteMaleta();
                }
                return;
            }
        }
        estadoPrueba.animacionId = requestAnimationFrame(mover);
    }
    estadoPrueba.animacionId = requestAnimationFrame(mover);
}

document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !estadoPrueba.enPausa && !estadoPrueba.pausaConsumida && !estadoPrueba.modoInspeccionActivo) {
        const pantallaSim = document.getElementById('pantalla-simulador');
        if (pantallaSim && pantallaSim.classList.contains('activa')) {
            e.preventDefault();
            congelarPantalla();
        }
    }
});

function congelarPantalla() {
    estadoPrueba.enPausa = true;
    estadoPrueba.pausaConsumida = true;
    document.getElementById('badge-pausa')?.classList.remove('hidden');

    setTimeout(() => {
        estadoPrueba.enPausa = false;
        document.getElementById('badge-pausa')?.classList.add('hidden');
    }, 3000);
}

function evaluarRespuesta(decision) {
    if (estadoPrueba.evaluadoActual && decision !== 'OMISION') return;

    const maleta = estadoPrueba.maletasLista[estadoPrueba.indiceActual];
    const ptsBase = parseInt(maleta.puntosPosibles) || 10;
    const requiereInspeccion = (maleta.categoria && maleta.categoria !== 'limpia');

    if (decision === 'LIMPIA') {
        limpiarTemporizadorInspeccion();
        estadoPrueba.evaluadoActual = true;
        estadoPrueba.modoInspeccionActivo = false;

        if (!requiereInspeccion) {
            // Maleta limpia: ya sea de inicio o tras rectificar desde inspección, obtiene sus puntos
            const ptsObtenidos = ptsBase;
            estadoPrueba.puntajeTotal += ptsObtenidos;
            estadoPrueba.aciertosCorrectos++;

            window.historialEvaluacion.push({
                articulo: 'Sin Amenaza',
                esLimpia: true,
                acierto: true,
                puntosPosibles: ptsBase,
                puntosObtenidos: ptsObtenidos
            });
        } else {
            // Amenaza real dejada pasar (Omisión)
            window.historialEvaluacion.push({
                articulo: maleta.nombreArticulo || 'Amenaza No Detectada',
                esLimpia: false,
                acierto: false,
                puntosPosibles: ptsBase,
                puntosObtenidos: 0
            });
        }

        document.getElementById('overlay-instruccion-clic')?.classList.add('hidden');
        siguienteMaleta();

    } else if (decision === 'INSPECCION') {
        limpiarTemporizadorInspeccion();
        estadoPrueba.modoInspeccionActivo = true;
        estadoPrueba.clicRealizadoEnInspeccion = false;
        document.getElementById('overlay-instruccion-clic')?.classList.remove('hidden');

        // Si es maleta limpia, hace una pausa breve y reanuda su curso normal;
        // si no hace clic erróneo, al dejarla ir conservará sus puntos.
        if (!requiereInspeccion) {
            temporizadorInspeccionLimpia = setTimeout(() => {
                if (!estadoPrueba.evaluadoActual && estadoPrueba.modoInspeccionActivo) {
                    estadoPrueba.modoInspeccionActivo = false;
                    document.getElementById('overlay-instruccion-clic')?.classList.add('hidden');
                }
            }, PAUSA_INSPECCION_LIMPIA_MS);
        }

    } else if (decision === 'OMISION') {
        limpiarTemporizadorInspeccion();
        estadoPrueba.evaluadoActual = true;

        if (!requiereInspeccion) {
            const ptsObtenidos = ptsBase;
            estadoPrueba.puntajeTotal += ptsObtenidos;
            estadoPrueba.aciertosCorrectos++;

            window.historialEvaluacion.push({
                articulo: 'Sin Amenaza',
                esLimpia: true,
                acierto: true,
                puntosPosibles: ptsBase,
                puntosObtenidos: ptsObtenidos
            });
        } else {
            window.historialEvaluacion.push({
                articulo: maleta.nombreArticulo || 'Amenaza Omitida',
                esLimpia: false,
                acierto: false,
                puntosPosibles: ptsBase,
                puntosObtenidos: 0
            });
        }

        siguienteMaleta();
    }
}

function evaluarClicMaleta(evento) {
    if (!estadoPrueba.modoInspeccionActivo || estadoPrueba.evaluadoActual) return;

    limpiarTemporizadorInspeccion();
    estadoPrueba.clicRealizadoEnInspeccion = true;
    estadoPrueba.evaluadoActual = true;
    const maleta = estadoPrueba.maletasLista[estadoPrueba.indiceActual];
    const ptsBase = parseInt(maleta.puntosPosibles) || 10;
    const esLimpia = (!maleta.categoria || maleta.categoria === 'limpia');

    const img = evento.target;
    const rect = img.getBoundingClientRect();

    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const ratioImagen = nw / nh;
    const ratioElemento = rect.width / rect.height;

    let renderW = rect.width;
    let renderH = rect.height;
    let offsetX = 0;
    let offsetY = 0;

    if (ratioElemento > ratioImagen) {
        renderW = rect.height * ratioImagen;
        offsetX = (rect.width - renderW) / 2;
    } else {
        renderH = rect.width / ratioImagen;
        offsetY = (rect.height - renderH) / 2;
    }

    const clickRelativoX = evento.clientX - rect.left - offsetX;
    const clickRelativoY = evento.clientY - rect.top - offsetY;

    const clickX = (clickRelativoX / renderW) * 100;
    const clickY = (clickRelativoY / renderH) * 100;

    let acierto = false;
    const z = maleta.zonaRestringida;

    if (!esLimpia && z) {
        acierto = (
            clickX >= z.x && clickX <= (z.x + z.ancho) &&
            clickY >= z.y && clickY <= (z.y + z.alto)
        );
    }

    let ptsObtenidos = 0;

    if (!esLimpia && acierto) {
        ptsObtenidos = ptsBase;
        estadoPrueba.aciertosCorrectos++;
        estadoPrueba.puntajeTotal += ptsObtenidos;
        mostrarFeedbackVisual(evento.clientX, evento.clientY, true);
    } else {
        // Error al hacer clic sobre maleta limpia o fuera del área de amenaza: -2 puntos
        ptsObtenidos = -PENALIZACION_GENERAL;
        estadoPrueba.puntajeTotal += ptsObtenidos;
        mostrarFeedbackVisual(evento.clientX, evento.clientY, false);
    }

    window.historialEvaluacion.push({
        articulo: esLimpia ? 'Sin Amenaza (Falsa Alarma)' : (maleta.nombreArticulo || 'Inspección'),
        esLimpia: esLimpia,
        acierto: (!esLimpia && acierto),
        puntosPosibles: ptsBase,
        puntosObtenidos: ptsObtenidos
    });

    estadoPrueba.modoInspeccionActivo = false;
    document.getElementById('overlay-instruccion-clic')?.classList.add('hidden');

    setTimeout(() => {
        siguienteMaleta();
    }, 400);
}

function mostrarFeedbackVisual(posX, posY, esCorrecto) {
    const marcador = document.createElement("div");
    marcador.style.position = "fixed";
    marcador.style.left = `${posX - 12}px`;
    marcador.style.top = `${posY - 12}px`;
    marcador.style.width = "24px";
    marcador.style.height = "24px";
    marcador.style.borderRadius = "50%";
    marcador.style.border = "2px solid white";
    marcador.style.backgroundColor = esCorrecto ? "rgba(76, 175, 80, 0.9)" : "rgba(244, 67, 54, 0.9)";
    marcador.style.zIndex = "1000";
    document.body.appendChild(marcador);
    setTimeout(() => marcador.remove(), 600);
}

function siguienteMaleta() {
    estadoPrueba.indiceActual++;
    cargarMaletaActual();
}

function finalizarPrueba() {
    limpiarTemporizadorInspeccion();
    cancelAnimationFrame(estadoPrueba.animacionId);

    const totalMaletas = estadoPrueba.maletasLista.length;
    if (estadoPrueba.puntajeTotal < 0) estadoPrueba.puntajeTotal = 0;

    let pct = 0;
    if (estadoPrueba.puntajeMaximoPosible > 0) {
        pct = Math.round((estadoPrueba.puntajeTotal / estadoPrueba.puntajeMaximoPosible) * 100);
    }

    const elemNombre = document.getElementById('res-nombre-operador');
    const elemPorcentaje = document.getElementById('res-porcentaje');

    if (elemNombre) elemNombre.innerText = estadoPrueba.operadorNombre;
    if (elemPorcentaje) elemPorcentaje.innerText = `${pct}%`;

    const elemPuntaje = document.getElementById('res-puntaje-total');
    const elemAciertos = document.getElementById('res-aciertos');
    if (elemPuntaje) elemPuntaje.innerText = `${estadoPrueba.puntajeTotal} pts`;
    if (elemAciertos) elemAciertos.innerText = `${estadoPrueba.aciertosCorrectos} / ${totalMaletas}`;

    cambiarPantalla('pantalla-simulador', 'pantalla-resultados');
}

function reiniciarAEvaluacion() {
    const check = document.getElementById('check-comprension');
    if (check) check.checked = false;
    cambiarPantalla('pantalla-resultados', 'pantalla-instrucciones');
}

function descargarReportePDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    const COLOR_HEADER_BG = [15, 23, 42];
    const COLOR_HEADER_TEXT = [255, 255, 255];
    const COLOR_RED_ACCENT = [220, 38, 38];
    const COLOR_GREEN_ACCENT = [16, 185, 129];
    const COLOR_TEXT_DARK = [30, 41, 59];

    const nombreOperador = document.getElementById('res-nombre-operador')?.innerText || 'Operador';
    const ahora = new Date();
    const fechaStr = ahora.toLocaleDateString('es-ES');
    const horaStr = ahora.toLocaleTimeString('es-ES');

    doc.setFillColor(...COLOR_HEADER_BG);
    doc.rect(0, 0, 210, 32, 'F');

    doc.setTextColor(...COLOR_HEADER_TEXT);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("CERTIFICADO DE EVALUACION AVSEC", 14, 16);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("Simulador Tecnico de Inspeccion por Rayos X", 14, 24);

    let currentY = 42;

    doc.setTextColor(...COLOR_TEXT_DARK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("DATOS DEL OPERADOR", 14, currentY);

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.line(14, currentY + 2, 196, currentY + 2);

    currentY += 10;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Nombre Completo: ${nombreOperador}`, 14, currentY);
    doc.text(`Fecha y Hora: ${fechaStr}, ${horaStr}`, 14, currentY + 6);

    currentY += 16;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("DESGLOSE DE EVALUACION", 14, currentY);
    doc.line(14, currentY + 2, 196, currentY + 2);

    currentY += 6;

    const filasTabla = (window.historialEvaluacion || []).map((item, index) => {
        const numImagen = String(index + 1).padStart(2, '0');
        const articulo = item.articulo || 'Sin Amenaza';
        const resultado = item.acierto ? 'Acierto' : 'Fallo';
        const ptsPosibles = item.puntosPosibles || 10;
        const ptsObtenidos = item.puntosObtenidos || 0;

        return [numImagen, articulo, resultado, ptsPosibles, ptsObtenidos];
    });

    doc.autoTable({
        startY: currentY,
        head: [['Imagen', 'Articulo', 'Resultado', 'Puntos posibles', 'Puntos obtenidos']],
        body: filasTabla,
        theme: 'striped',
        headStyles: {
            fillColor: COLOR_HEADER_BG,
            textColor: COLOR_HEADER_TEXT,
            fontStyle: 'bold',
            halign: 'left'
        },
        columnStyles: {
            0: { cellWidth: 20 },
            1: { cellWidth: 65 },
            2: { cellWidth: 40 },
            3: { cellWidth: 30, halign: 'center' },
            4: { cellWidth: 30, halign: 'center' }
        },
        styles: {
            fontSize: 9,
            cellPadding: 3
        },
        didParseCell: function(data) {
            if (data.section === 'body' && data.column.index === 2) {
                if (data.cell.raw === 'Acierto') {
                    data.cell.styles.textColor = COLOR_GREEN_ACCENT;
                    data.cell.styles.fontStyle = 'bold';
                } else if (data.cell.raw === 'Fallo') {
                    data.cell.styles.textColor = COLOR_RED_ACCENT;
                    data.cell.styles.fontStyle = 'bold';
                }
            }
        }
    });

    let finalY = doc.lastAutoTable.finalY + 10;

    if (finalY > 250) {
        doc.addPage();
        finalY = 20;
    }

    const porcentaje = parseInt(document.getElementById('res-porcentaje')?.innerText || '0');
    const estadoAprobado = porcentaje >= 70;

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, finalY, 182, 14, 3, 3, 'F');

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(...COLOR_TEXT_DARK);
    doc.text(`Puntuacion Total: ${estadoPrueba.puntajeTotal} pts (${porcentaje}%)`, 105, finalY + 9, { align: 'center' });

    finalY += 20;
    const colorBanner = estadoAprobado ? COLOR_GREEN_ACCENT : COLOR_RED_ACCENT;
    const textoEstado = estadoAprobado ? "ESTADO: APROBADO" : "ESTADO: REQUIERE RE-CAPACITACION";

    doc.setFillColor(...colorBanner);
    doc.rect(14, finalY, 182, 12, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(textoEstado, 105, finalY + 8, { align: 'center' });

    const nombreLimpio = nombreOperador.replace(/[^a-zA-Z0-9]/g, "_");
    doc.save(`Reporte_AVSEC_${nombreLimpio}.pdf`);
}

function cambiarPantalla(origenId, destinoId) {
    const origen = document.getElementById(origenId);
    const destino = document.getElementById(destinoId);
    if (origen) origen.classList.remove('activa');
    if (destino) destino.classList.add('activa');
}