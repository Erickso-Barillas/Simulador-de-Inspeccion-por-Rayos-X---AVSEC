const DB_NAME = 'AVSEC_Simulador_DB';
const DB_VERSION = 1;
const STORE_NAME = 'banco_imagenes';

let isDrawing = false;
let startX = 0, startY = 0;
let currentX = 0, currentY = 0;
let zonaSeleccionadaGlobal = null;

function obtenerPuntosDesdeInput() {
    const inputPuntos = document.getElementById('valor-puntos');
    if (!inputPuntos) return 0;

    const raw = String(inputPuntos.value ?? '').trim();
    if (raw === '') return 0;

    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return 0;

    return Math.max(0, Math.min(100, parsed));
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

async function guardarEnIndexedDB(registro) {
    const db = await abrirDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(registro);
        tx.oncomplete = () => resolve();
        tx.onerror = (e) => reject(e.target.error);
    });
}

async function eliminarDeIndexedDB(id) {
    const db = await abrirDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = (e) => reject(e.target.error);
    });
}

async function vaciarBaseDeDatosDB() {
    const db = await abrirDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.clear();
        tx.oncomplete = () => resolve();
        tx.onerror = (e) => reject(e.target.error);
    });
}

async function obtenerTodasImagenesDB() {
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
}

document.addEventListener('DOMContentLoaded', () => {
    actualizarResumenTabla();
    inicializarSelectorInteractivo();

    const btnCerrar = document.getElementById('btn-cerrar-modal');
    if (btnCerrar) btnCerrar.addEventListener('click', cerrarModalNotificacion);
});

function obtenerDimensionesRenderizadasImagen(img) {
    const container = img.parentElement;
    const cWidth = container.clientWidth;
    const cHeight = container.clientHeight;
    const nWidth = img.naturalWidth;
    const nHeight = img.naturalHeight;

    const rImg = nWidth / nHeight;
    const rCont = cWidth / cHeight;

    let renderW, renderH, offsetX, offsetY;

    if (rCont > rImg) {
        renderH = cHeight;
        renderW = cHeight * rImg;
        offsetX = (cWidth - renderW) / 2;
        offsetY = 0;
    } else {
        renderW = cWidth;
        renderH = cWidth / rImg;
        offsetX = 0;
        offsetY = (cHeight - renderH) / 2;
    }

    return { renderW, renderH, offsetX, offsetY };
}

function inicializarSelectorInteractivo() {
    const container = document.getElementById('admin-image-container');
    const img = document.getElementById('admin-selector-img');
    const box = document.getElementById('admin-selection-box');
    if (!container || !img || !box) return;

    container.addEventListener('mousedown', (e) => {
        if (img.style.display === 'none') return;
        const rect = container.getBoundingClientRect();
        isDrawing = true;
        startX = e.clientX - rect.left;
        startY = e.clientY - rect.top;
        currentX = startX;
        currentY = startY;
        actualizarCajaVisual(box, startX, startY, currentX, currentY);
    });

    container.addEventListener('mousemove', (e) => {
        if (!isDrawing) return;
        const rect = container.getBoundingClientRect();
        currentX = e.clientX - rect.left;
        currentY = e.clientY - rect.top;
        actualizarCajaVisual(box, startX, startY, currentX, currentY);
    });

    window.addEventListener('mouseup', () => {
        if (!isDrawing) return;
        isDrawing = false;
        calcularPorcentajesSeleccion();
    });
}

function actualizarCajaVisual(box, x1, y1, x2, y2) {
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);

    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
    box.classList.remove('hidden');
}

function calcularPorcentajesSeleccion() {
    const img = document.getElementById('admin-selector-img');
    if (!img || img.style.display === 'none') return;

    const { renderW, renderH, offsetX, offsetY } = obtenerDimensionesRenderizadasImagen(img);

    const x1 = Math.min(startX, currentX) - offsetX;
    const y1 = Math.min(startY, currentY) - offsetY;
    const w = Math.abs(currentX - startX);
    const h = Math.abs(currentY - startY);

    const relX = Math.max(0, Math.min(x1, renderW));
    const relY = Math.max(0, Math.min(y1, renderH));
    const relW = Math.min(w, renderW - relX);
    const relH = Math.min(h, renderH - relY);

    if (renderW <= 0 || renderH <= 0) return;

    const xPct = parseFloat(((relX / renderW) * 100).toFixed(1));
    const yPct = parseFloat(((relY / renderH) * 100).toFixed(1));
    const wPct = parseFloat(((relW / renderW) * 100).toFixed(1));
    const hPct = parseFloat(((relH / renderH) * 100).toFixed(1));

    zonaSeleccionadaGlobal = { x: xPct, y: yPct, ancho: wPct, alto: hPct };

    if (document.getElementById('coord-x')) document.getElementById('coord-x').value = xPct;
    if (document.getElementById('coord-y')) document.getElementById('coord-y').value = yPct;
    if (document.getElementById('coord-w')) document.getElementById('coord-w').value = wPct;
    if (document.getElementById('coord-h')) document.getElementById('coord-h').value = hPct;
}

document.getElementById('input-img-original')?.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            const img = document.getElementById('admin-selector-img');
            const placeholder = document.getElementById('placeholder-canvas');
            const box = document.getElementById('admin-selection-box');
            if (img) {
                img.src = evt.target.result;
                img.style.display = 'block';
                if (placeholder) placeholder.style.display = 'none';
                if (box) box.classList.add('hidden');
                zonaSeleccionadaGlobal = null;
            }
        };
        reader.readAsDataURL(e.target.files[0]);
    }
});

document.getElementById('form-carga-imagen')?.addEventListener('submit', async function(e) {
    e.preventDefault();

    const categoria = document.getElementById('categoria-articulo').value;
    const inputOrig = document.getElementById('input-img-original').files[0];

    if (!inputOrig) {
        mostrarModalNotificacion("Atención", "Selecciona la imagen de rayos X.", false);
        return;
    }

    const imgBase64 = await convertirABase64(inputOrig);

    let zonaFinal = null;
    if (categoria !== 'limpia') {
        zonaFinal = zonaSeleccionadaGlobal || { x: 20, y: 50, ancho: 40, alto: 30 };
    }

    const puntosAsignados = obtenerPuntosDesdeInput();

    const nuevoRegistro = {
        id: `img_${Date.now()}`,
        nombreArchivoOriginal: inputOrig.name,
        nombreArticulo: document.getElementById('nombre-articulo').value.trim() || 'Sin Nombre',
        categoria: categoria,
        puntosPosibles: puntosAsignados,
        esAmenaza: (categoria !== 'limpia'),
        imagenOriginal: imgBase64,
        zonaRestringida: zonaFinal
    };

    try {
        await guardarEnIndexedDB(nuevoRegistro);
        await actualizarResumenTabla();

        mostrarModalNotificacion(
            "¡Escaneo Integrado!",
            `La imagen "<b>${nuevoRegistro.nombreArticulo}</b>" fue guardada con éxito.<br>Categoría: <b>${categoria.toUpperCase()}</b><br>Puntos asignados: <b>${puntosAsignados} pts</b>`,
            true
        );

        limpiarFormularioCampos();
    } catch (error) {
        mostrarModalNotificacion("Error", "No se pudo guardar: " + error.message, false);
    }
});

function convertirABase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
    });
}

function limpiarFormularioCampos() {
    document.getElementById('form-carga-imagen').reset();
    const img = document.getElementById('admin-selector-img');
    const box = document.getElementById('admin-selection-box');
    const placeholder = document.getElementById('placeholder-canvas');
    if (img) {
        img.src = '';
        img.style.display = 'none';
    }
    if (box) box.classList.add('hidden');
    if (placeholder) placeholder.style.display = 'block';

    zonaSeleccionadaGlobal = null;
    ['coord-x', 'coord-y', 'coord-w', 'coord-h'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    const selectCat = document.getElementById('categoria-articulo');
    if (selectCat) selectCat.dispatchEvent(new Event('change'));
}

async function actualizarResumenTabla() {
    const totalElem = document.getElementById('contador-total-imagenes');
    const tbodyElem = document.getElementById('tabla-escaneos-body');

    try {
        const registros = await obtenerTodasImagenesDB();
        if (totalElem) totalElem.innerText = registros.length;

        if (tbodyElem) {
            if (registros.length === 0) {
                tbodyElem.innerHTML = `
                    <tr>
                        <td colspan="6" class="px-4 py-6 text-center text-slate-500 italic">
                            No hay imágenes registradas aún.
                        </td>
                    </tr>`;
                return;
            }

            tbodyElem.innerHTML = registros.map((item, index) => {
                const esLimpia = item.categoria === 'limpia';
                const puntosReales = Number.isNaN(Number(item.puntosPosibles)) ? 0 : Number(item.puntosPosibles);

                const badgeCategoria = esLimpia
                    ? '<span class="px-2 py-0.5 text-xs font-semibold bg-slate-700 text-slate-300 rounded">Limpia</span>'
                    : `<span class="px-2 py-0.5 text-xs font-semibold bg-rose-500/20 text-rose-300 rounded">${item.categoria.toUpperCase()}</span>`;

                const infoZona = item.zonaRestringida
                    ? `<span class="text-[10px] block font-mono text-emerald-400">X:${item.zonaRestringida.x}% Y:${item.zonaRestringida.y}% W:${item.zonaRestringida.ancho}% H:${item.zonaRestringida.alto}%</span>`
                    : '<span class="text-[10px] block text-slate-500">N/A</span>';

                return `
                    <tr class="border-b border-slate-800 hover:bg-slate-800/40 transition-colors">
                        <td class="px-4 py-3 text-center font-bold text-slate-400">${index + 1}</td>
                        <td class="px-4 py-3 font-medium text-white">${item.nombreArticulo} ${infoZona}</td>
                        <td class="px-4 py-3 text-xs font-mono text-slate-400">${item.nombreArchivoOriginal}</td>
                        <td class="px-4 py-3">${badgeCategoria}</td>
                        <td class="px-4 py-3 text-center font-semibold text-emerald-400">${puntosReales} pts</td>
                        <td class="px-4 py-3 text-center">
                            <button type="button" onclick="eliminarImagenIndividual('${item.id}', '${item.nombreArticulo}')" class="p-1.5 bg-rose-600/20 hover:bg-rose-600 text-rose-400 hover:text-white rounded-lg transition" title="Eliminar">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');
        }
    } catch (err) {
        console.error("Error al actualizar tabla:", err);
    }
}

async function eliminarImagenIndividual(id, nombreArticulo) {
    if (confirm(`¿Deseas eliminar "${nombreArticulo}"?`)) {
        await eliminarDeIndexedDB(id);
        await actualizarResumenTabla();
    }
}

async function limpiarFormulario() {
    if (confirm("¿Vaciar todo el banco?")) {
        await vaciarBaseDeDatosDB();
        limpiarFormularioCampos();
        await actualizarResumenTabla();
    }
}

function mostrarModalNotificacion(tit, msg) {
    const modal = document.getElementById('modal-notificacion');
    document.getElementById('modal-titulo').innerText = tit;
    document.getElementById('modal-mensaje').innerHTML = msg;
    modal.classList.remove('hidden');
}

function cerrarModalNotificacion() {
    document.getElementById('modal-notificacion').classList.add('hidden');
}