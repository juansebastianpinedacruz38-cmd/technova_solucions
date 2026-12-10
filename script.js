const navButtons = document.querySelectorAll('.nav-btn');
const sections = document.querySelectorAll('.module-section');

function showSection(id) {
  navButtons.forEach(b => b.classList.toggle('active', b.dataset.target === id));
  sections.forEach(s => s.classList.toggle('active', s.id === id));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

navButtons.forEach(btn => {
  btn.addEventListener('click', () => showSection(btn.dataset.target));
});

document.querySelectorAll('[data-goto-area]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.getElementById('filter-area').value = btn.dataset.gotoArea;
    renderMatriz();
    showSection('matriz');
  });
});

const RUTAS_IMAGENES = {
  hallazgos: 'images/hallazgos/',
  pausas:    'images/pausas/',
  alertas:   'images/alertas/'
};

const pad2 = n => String(n).padStart(2, '0');

const imgStore = (() => {
  const mem = new Map();
  let db = null;
  const open = () => new Promise(resolve => {
    try {
      const req = indexedDB.open('technova-imagenes', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('imgs');
      req.onsuccess = () => { db = req.result; resolve(true); };
      req.onerror = () => resolve(false);
    } catch (e) { resolve(false); }
  });
  const loadAll = () => new Promise(resolve => {
    if (!db) return resolve();
    try {
      const store = db.transaction('imgs').objectStore('imgs');
      const cur = store.openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) { mem.set(c.key, c.value); c.continue(); } else resolve();
      };
      cur.onerror = () => resolve();
    } catch (e) { resolve(); }
  });
  const write = fn => { try { if (db) fn(db.transaction('imgs', 'readwrite').objectStore('imgs')); } catch (e) {} };
  return {
    ready: open().then(loadAll),
    get: k => mem.get(k),
    set: (k, v) => { mem.set(k, v); write(st => st.put(v, k)); },
    remove: k => { mem.delete(k); write(st => st.delete(k)); }
  };
})();

function imgSrc(key, defaultPath) { return imgStore.get(key) || defaultPath; }

const escXml = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function placeholder(kind, label, file, sub) {
  const base = kind.split('-')[0];
  const colors = {
    antes:   ['#fee2e2', '#dc2626'],
    despues: ['#dcfce7', '#16a34a'],
    pausa:   ['#e0f2fe', '#0284c7'],
    alerta:  ['#e0f2fe', '#0284c7']
  }[base] || ['#e2e8f0', '#475569'];
  const cx = kind.endsWith('-l') ? 200 : kind.endsWith('-r') ? 600 : 400;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">
    <rect width="800" height="500" fill="${colors[0]}"/>
    <rect x="12" y="12" width="776" height="476" rx="14" fill="none" stroke="${colors[1]}" stroke-width="3" stroke-dasharray="14 10" opacity=".55"/>
    <g fill="none" stroke="${colors[1]}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round" opacity=".85" transform="translate(${cx - 400} 0)">
      <rect x="345" y="120" width="110" height="80" rx="12"/><circle cx="400" cy="160" r="22"/><path d="M370 120l9-16h42l9 16"/>
    </g>
    <text x="${cx}" y="262" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="44" font-weight="800" fill="${colors[1]}">${escXml(label)}</text>
    ${sub ? `<text x="${cx}" y="302" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="600" fill="#334155">${escXml(sub)}</text>` : ''}
    <text x="${cx}" y="348" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="22" fill="#475569">Coloca aquí tu imagen</text>
    <text x="${cx}" y="384" text-anchor="middle" font-family="Consolas,monospace" font-size="17" fill="#64748b">${escXml(file || '')}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function imgFallback(img) {
  img.onerror = null;
  img.src = placeholder(img.dataset.ph, img.dataset.label, img.dataset.file, img.dataset.sub);
}

function editableImg({ key, def, ph, label, sub = '', alt, cls = '' }) {
  const file = def.split('/').pop();
  return `<img class="${cls}" src="${imgSrc(key, def)}" alt="${escXml(alt)}" loading="lazy"
    data-key="${key}" data-default="${def}" data-ph="${ph}" data-label="${escXml(label)}" data-sub="${escXml(sub)}" data-file="${file}"
    onerror="imgFallback(this)">`;
}

function editControls(key, def, label) {
  return `<div class="img-edit">
    <span class="ie-label">${label}</span>
    <button class="mini-btn" data-pick="${key}">Subir / cambiar</button>
    <button class="mini-btn ghost" data-reset="${key}">Restaurar</button>
    <span class="ie-file">Archivo esperado: ${def}</span>
  </div>`;
}

function updateImgs(key) {
  document.querySelectorAll(`img[data-key="${key}"]`).forEach(img => {
    img.onerror = function () { imgFallback(this); };
    img.src = imgSrc(key, img.dataset.default);
  });
}

const imgPicker = document.getElementById('img-picker');
let pendingKey = null;

function pickImage(key) {
  pendingKey = key;
  imgPicker.value = '';
  imgPicker.click();
}

imgPicker.addEventListener('change', () => {
  const file = imgPicker.files[0];
  if (!file || !pendingKey) return;
  const key = pendingKey;
  const reader = new FileReader();
  reader.onload = () => {
    const im = new Image();
    im.onload = () => {
      const max = 1400;
      const scale = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * scale);
      c.height = Math.round(im.height * scale);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(im, 0, 0, c.width, c.height);
      imgStore.set(key, c.toDataURL('image/jpeg', 0.86));
      updateImgs(key);
    };
    im.onerror = () => alert('No se pudo leer la imagen seleccionada.');
    im.src = reader.result;
  };
  reader.readAsDataURL(file);
});

document.addEventListener('click', e => {
  const pick = e.target.closest('[data-pick]');
  if (pick) return pickImage(pick.dataset.pick);
  const reset = e.target.closest('[data-reset]');
  if (reset) { imgStore.remove(reset.dataset.reset); updateImgs(reset.dataset.reset); }
});

document.querySelectorAll('[data-toggle-edit]').forEach(btn => {
  btn.addEventListener('click', () => {
    const on = document.body.classList.toggle('edit-mode');
    document.querySelectorAll('[data-toggle-edit]').forEach(b => {
      b.setAttribute('aria-pressed', on);
      b.textContent = on ? '✔ Salir del modo edición' : '✏️ Modo edición' + (b.closest('#pausas') ? ' de imágenes' : '');
    });
  });
});

const peligrosData = [
  { area: "Estaciones de Desarrollo", clasif: "Biomecánico", peligro: "Postura prolongada sedente y movimientos repetitivos en digitación", riesgo: "Síndrome del túnel carpiano, tendinitis, cervicalgia y lumbalgia.", nivel: "Alto (I)", badge: "risk-alto", control: "Sillas ergonómicas certificadas, pausas activas cada 60 min, pad mouse con apoyo en gel." },
  { area: "Estaciones de Desarrollo", clasif: "Psicosocial", peligro: "Alta carga mental, plazos de entrega estrictos y resolución compleja de bugs", riesgo: "Estrés laboral, síndrome de burnout, fatiga cognitiva e insomnio.", nivel: "Medio-Alto (II)", badge: "risk-medio-alto", control: "Metodologías ágiles con estimación realista, desconexión laboral, talleres de manejo del estrés." },
  { area: "Estaciones de Desarrollo", clasif: "Físico", peligro: "Exposición continua a radiación no ionizante de pantallas y deslumbramiento", riesgo: "Fatiga visual (astenopía), ojo seco, cefaleas tensionales.", nivel: "Medio-Alto (II)", badge: "risk-medio-alto", control: "Regla 20-20-20, filtros de luz azul, iluminación LED entre 300 y 500 lux." },
  { area: "Sala de Servidores", clasif: "Físico", peligro: "Ruido continuo generado por sistemas de refrigeración y racks", riesgo: "Disminución de la capacidad auditiva, irritabilidad y fatiga.", nivel: "Medio (III)", badge: "risk-medio", control: "Protección auditiva tipo inserción al ingresar, aislamiento acústico del cuarto." },
  { area: "Sala de Servidores", clasif: "Físico", peligro: "Temperaturas bajas (18°C - 20°C) por aire acondicionado de precisión", riesgo: "Choque térmico, afecciones respiratorias y contracturas musculares.", nivel: "Medio (III)", badge: "risk-medio", control: "Dotación de chaqueta térmica para personal de infraestructura y límite de permanencia." },
  { area: "Sala de Servidores", clasif: "Condiciones de Seguridad", peligro: "Riesgo eléctrico por manipulación de UPS, PDU y cableado de potencia", riesgo: "Electrocución, quemaduras, cortocircuitos o conato de incendio.", nivel: "Alto (I)", badge: "risk-alto", control: "Sistema de puesta a tierra certificado, bloqueo y etiquetado (LOTO), extintores de agente limpio." },
  { area: "Soporte Técnico", clasif: "Biomecánico", peligro: "Manipulación manual de cargas (equipos, servidores, UPS)", riesgo: "Hernias discales, distensiones musculares y lesiones de espalda.", nivel: "Medio-Alto (II)", badge: "risk-medio-alto", control: "Uso de carros transportadores, capacitación en higiene postural, límite máximo de 25 kg." },
  { area: "Soporte Técnico", clasif: "Condiciones de Seguridad", peligro: "Locativo: desplazamientos en oficinas y cableado suelto bajo escritorios", riesgo: "Caídas al mismo nivel, golpes, contusiones y esguinces.", nivel: "Medio (III)", badge: "risk-medio", control: "Canaletas organizadoras de cables, señalización de pisos húmedos, orden y aseo (5S)." },
  { area: "Área Administrativa", clasif: "Psicosocial", peligro: "Atención continua a clientes, proveedores y gestión documental", riesgo: "Fatiga emocional, ansiedad y sobrecarga administrativa.", nivel: "Medio (III)", badge: "risk-medio", control: "Distribución equitativa de tareas, pausas de bienestar y canal de escucha activa." },
  { area: "Área Administrativa", clasif: "Biomecánico", peligro: "Uso prolongado de teléfono y digitación simultánea", riesgo: "Tensión en cuello y hombros (trapecio), fatiga postural.", nivel: "Bajo (IV)", badge: "risk-bajo", control: "Uso de diademas telefónicas manos libres y ajuste de altura de monitor." },
  { area: "Teletrabajo", clasif: "Condiciones de Seguridad", peligro: "Instalaciones eléctricas domésticas sobrecargadas sin polo a tierra", riesgo: "Descargas eléctricas, daños de equipos o incendios en el hogar.", nivel: "Medio-Alto (II)", badge: "risk-medio-alto", control: "Lista de verificación domiciliaria, entrega de multitomas con supresor de picos." },
  { area: "Teletrabajo", clasif: "Psicosocial", peligro: "Aislamiento social y dificultad para separar jornada laboral y vida familiar", riesgo: "Desmotivación, extensión excesiva de horarios y agotamiento.", nivel: "Medio (III)", badge: "risk-medio", control: "Reuniones diarias de sincronización, respeto estricto de horarios (Ley 2191 de desconexión)." }
];

function renderMatriz() {
  const q = document.getElementById('search-matriz').value.toLowerCase();
  const area = document.getElementById('filter-area').value;
  const clasif = document.getElementById('filter-clasificacion').value;
  const nivel = document.getElementById('filter-nivel').value;

  const filtered = peligrosData.filter(item => {
    const matchText = item.peligro.toLowerCase().includes(q) || item.riesgo.toLowerCase().includes(q) || item.control.toLowerCase().includes(q);
    const matchArea = area === 'TODAS' || item.area === area;
    const matchClasif = clasif === 'TODAS' || item.clasif === clasif;
    const matchNivel = nivel === 'TODOS' || item.nivel === nivel;
    return matchText && matchArea && matchClasif && matchNivel;
  });

  const tbody = document.getElementById('matriz-tbody');
  tbody.innerHTML = filtered.length ? filtered.map(p => `
    <tr>
      <td><strong>${p.area}</strong></td>
      <td>${p.clasif}</td>
      <td>${p.peligro}</td>
      <td>${p.riesgo}</td>
      <td><span class="badge ${p.badge}">${p.nivel}</span></td>
      <td>${p.control}</td>
    </tr>
  `).join('') : `<tr><td colspan="6" style="text-align:center; padding:1.5rem;">No se encontraron peligros con los filtros seleccionados.</td></tr>`;
}

['search-matriz', 'filter-area', 'filter-clasificacion', 'filter-nivel'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderMatriz);
});
renderMatriz();

const ejerciciosData = [
  { zona: "Manos y Muñecas", titulo: "Estiramiento de Flexores y Extensores", duracion: "30 segundos por mano", desc: "Extiende el brazo al frente con la palma hacia arriba y hala suavemente los dedos hacia atrás con la otra mano. Luego repite con la palma hacia abajo.",
    fases: [{ l: "Mano derecha", s: 30 }, { l: "Mano izquierda", s: 30 }] },
  { zona: "Manos y Muñecas", titulo: "Apertura y Cierre de Puños", duracion: "15 repeticiones", desc: "Abre las manos separando al máximo los dedos durante 3 segundos y cierra el puño suavemente sin apretar en exceso.",
    fases: [{ l: "Puños: 15 repeticiones", s: 60 }] },
  { zona: "Tronco y Espalda", titulo: "Rotación Suave de Columna", duracion: "20 segundos por lado", desc: "Sentado con la espalda recta, gira el torso hacia la derecha sujetando el espaldar de la silla. Mantén 20 segundos y cambia de lado.",
    fases: [{ l: "Giro hacia la derecha", s: 20 }, { l: "Giro hacia la izquierda", s: 20 }] },
  { zona: "Tronco y Cuello", titulo: "Inclinación Lateral Cervical", duracion: "20 segundos por lado", desc: "Lleva la oreja derecha hacia el hombro derecho sin elevar los hombros. Sostén suavemente y repite hacia el lado izquierdo.",
    fases: [{ l: "Inclinación hacia la derecha", s: 20 }, { l: "Inclinación hacia la izquierda", s: 20 }] },
  { zona: "Salud Visual", titulo: "Enfoque Lejano (Regla 20-20-20)", duracion: "20 segundos", desc: "Aparta la vista del monitor y enfoca un objeto situado al menos a 6 metros de distancia para relajar el músculo ciliar.",
    fases: [{ l: "Mira un objeto a 6 metros", s: 20 }] },
  { zona: "Salud Visual", titulo: "Parpadeo Consciente y Palming", duracion: "30 segundos", desc: "Parpadea lentamente 10 veces para lubricar la córnea y cubre tus ojos cerrados con las palmas tibias durante 20 segundos.",
    fases: [{ l: "Parpadeo lento (10 veces)", s: 10 }, { l: "Palming: cubre tus ojos", s: 20 }] }
];

ejerciciosData.forEach((ex, i) => {
  ex.total = ex.fases.reduce((a, f) => a + f.s, 0);
  ex.key = 'pausa-' + pad2(i + 1);
  ex.def = `${RUTAS_IMAGENES.pausas}pausa-${pad2(i + 1)}.jpg`;
});

function renderEjercicios() {
  document.getElementById('exercises-container').innerHTML = ejerciciosData.map((ex, i) => `
    <div class="card exercise-card" id="ex-card-${i}">
      <div class="ex-media">
        ${editableImg({ key: ex.key, def: ex.def, ph: 'pausa', label: 'Pausa ' + (i + 1), sub: ex.zona, alt: 'Imagen del ejercicio: ' + ex.titulo })}
        <span class="ex-total">Total ${formatTime(ex.total)}</span>
      </div>
      <div class="ex-body">
        <span class="badge risk-bajo">${ex.zona} • ${ex.duracion}</span>
        <h4>${ex.titulo}</h4>
        <p>${ex.desc}</p>
        ${editControls(ex.key, ex.def, 'Imagen del ejercicio')}
        <div class="ex-timer" id="ex-timer-${i}">
          <div class="ex-phase" id="ex-phase-${i}"></div>
          <div class="ex-time" id="ex-time-${i}"></div>
          <div class="ex-progress"><div id="ex-bar-${i}"></div></div>
          <div class="ex-steps" id="ex-steps-${i}"></div>
          <div class="ex-btns">
            <button class="btn btn-primary btn-sm" id="ex-toggle-${i}" onclick="exToggle(${i})">Iniciar</button>
            <button class="btn btn-outline btn-sm" onclick="exReset(${i})">Reiniciar</button>
          </div>
        </div>
      </div>
    </div>
  `).join('');
  ejerciciosData.forEach((_, i) => exReset(i));
}

const exState = ejerciciosData.map(() => ({ phase: 0, left: 0, endAt: 0, timer: null, running: false, done: false }));

function exPaint(i) {
  const ex = ejerciciosData[i], st = exState[i];
  const f = ex.fases[st.phase];
  const remainingTotal = st.left + ex.fases.slice(st.phase + 1).reduce((a, p) => a + p.s, 0);
  const el = id => document.getElementById(id + '-' + i);
  if (!el('ex-time')) return;
  el('ex-time').textContent = formatTime(st.left);
  el('ex-bar').style.width = (st.done ? 100 : ((ex.total - remainingTotal) / ex.total) * 100) + '%';
  el('ex-phase').textContent = st.done ? '¡Pausa completada! Buen trabajo.' : (st.running ? 'En curso: ' : 'Listo: ') + f.l;
  el('ex-steps').innerHTML = ex.fases.length > 1
    ? ex.fases.map((p, k) => `<span class="ex-step ${st.done || k < st.phase ? 'past' : (k === st.phase ? 'current' : '')}">${p.l} · ${p.s}s</span>`).join('')
    : '';
  document.getElementById('ex-timer-' + i).className = 'ex-timer' + (st.running ? ' running' : '') + (st.done ? ' done' : '');
  document.getElementById('ex-toggle-' + i).textContent = st.running ? 'Pausar' : (st.done ? 'Repetir' : (st.left < f.s || st.phase > 0 ? 'Continuar' : 'Iniciar'));
}

function exStop(i) {
  const st = exState[i];
  clearInterval(st.timer);
  st.timer = null;
  st.running = false;
}

function exTick(i) {
  const ex = ejerciciosData[i], st = exState[i];
  let left = Math.ceil((st.endAt - Date.now()) / 1000);
  while (left <= 0) {
    if (st.phase < ex.fases.length - 1) {
      st.phase++;
      st.endAt += ex.fases[st.phase].s * 1000;
      left = Math.ceil((st.endAt - Date.now()) / 1000);
      playBeep(660, 0.25);
    } else {
      exStop(i);
      st.done = true;
      st.left = 0;
      playBeep(880, 0.2); setTimeout(() => playBeep(880, 0.2), 300); setTimeout(() => playBeep(1100, 0.5), 600);
      return exPaint(i);
    }
  }
  st.left = left;
  exPaint(i);
}

function exReset(i) {
  exStop(i);
  const st = exState[i];
  st.phase = 0;
  st.left = ejerciciosData[i].fases[0].s;
  st.done = false;
  exPaint(i);
}

function exToggle(i) {
  const st = exState[i];
  if (st.running) { exStop(i); return exPaint(i); }
  if (st.done) exReset(i);
  exState.forEach((o, k) => { if (k !== i && o.running) { exStop(k); exPaint(k); } });
  st.running = true;
  st.endAt = Date.now() + st.left * 1000;
  st.timer = setInterval(() => exTick(i), 250);
  playBeep(520, 0.15);
  exPaint(i);
}

const timers = {
  visual: { defaultSec: 20 * 60, remaining: 20 * 60, interval: null, el: 'timer-visual' },
  muscular: { defaultSec: 60 * 60, remaining: 60 * 60, interval: null, el: 'timer-muscular' }
};

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function playBeep(freq = 528, dur = 0.35) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch (e) {}
}

function triggerAlert(type) {
  playBeep();
  const banner = document.getElementById('alert-banner');
  const aImg = document.getElementById('alert-img');
  aImg.dataset.default = `${RUTAS_IMAGENES.alertas}alerta-${type}.jpg`;
  aImg.dataset.key = 'alerta-' + type;
  aImg.dataset.ph = 'alerta';
  aImg.dataset.sub = '';
  aImg.dataset.label = type === 'visual' ? 'Alerta visual 20-20-20' : 'Alerta pausa muscular';
  aImg.dataset.file = `alerta-${type}.jpg`;
  aImg.alt = aImg.dataset.label;
  aImg.onerror = function () { imgFallback(this); };
  aImg.src = imgSrc('alerta-' + type, aImg.dataset.default);
  document.getElementById('alert-title').textContent = type === 'visual' ? '¡Alerta Visual 20-20-20!' : '¡Hora de Pausa Activa Muscular!';
  document.getElementById('alert-msg').textContent = type === 'visual'
    ? 'Mira un punto fijo a 6 metros de distancia durante 20 segundos y parpadea suavemente.'
    : 'Levántate de tu silla durante 5 minutos y realiza los estiramientos de manos y espalda.';
  banner.style.display = 'block';
}

function closeAlert() {
  document.getElementById('alert-banner').style.display = 'none';
}

function toggleTimer(type) {
  const t = timers[type];
  if (t.interval) {
    clearInterval(t.interval);
    t.interval = null;
  } else {
    t.interval = setInterval(() => {
      if (t.remaining > 0) {
        t.remaining--;
        document.getElementById(t.el).textContent = formatTime(t.remaining);
      } else {
        clearInterval(t.interval);
        t.interval = null;
        triggerAlert(type);
        resetTimer(type);
      }
    }, 1000);
  }
}

function resetTimer(type) {
  const t = timers[type];
  clearInterval(t.interval);
  t.interval = null;
  t.remaining = t.defaultSec;
  document.getElementById(t.el).textContent = formatTime(t.remaining);
}

const hallazgosData = [
  { id: 1, area: "Estaciones de Desarrollo", titulo: "Cables sueltos bajo escritorios", antes: "Cables de poder y red enredados en el suelo con riesgo de tropiezo.", despues: "Instalación de bandejas portacables y canaletas cerradas." },
  { id: 2, area: "Estaciones de Desarrollo", titulo: "Altura inadecuada de monitores", antes: "Pantallas apoyadas directamente sobre el escritorio generando flexión cervical.", despues: "Brazos articulados ajustables a la altura de los ojos." },
  { id: 3, area: "Estaciones de Desarrollo", titulo: "Sillas sin soporte lumbar", antes: "Sillas fijas deterioradas sin ajuste de altura ni apoyabrazos.", despues: "Sillas ergonómicas con soporte lumbar regulable y base de 5 ruedas." },
  { id: 4, area: "Estaciones de Desarrollo", titulo: "Reflejos de luz sobre pantallas", antes: "Estaciones ubicadas de frente a ventanales sin persianas.", despues: "Instalación de persianas screen antirreflejo y reubicación perpendicular." },
  { id: 5, area: "Sala de Servidores", titulo: "Extintor vencido y obstruido", antes: "Extintor multipropósito vencido bloqueado por cajas de cartón.", despues: "Extintor de agente limpio Solkaflam vigente, señalizado y despejado." },
  { id: 6, area: "Sala de Servidores", titulo: "Falta de señalización de riesgo eléctrico", antes: "Tableros eléctricos sin rotulación de voltaje ni advertencia.", despues: "Señalización fotoluminiscente RETIE y acceso restringido autorizado." },
  { id: 7, area: "Sala de Servidores", titulo: "Cableado estructurado desorganizado", antes: "Patch cords colgando en pasillos obstruían el paso técnico.", despues: "Organizadores verticales y horizontales etiquetados en cada rack." },
  { id: 8, area: "Sala de Servidores", titulo: "Ausencia de protección auditiva", antes: "Ingreso sin elementos de protección frente al ruido de servidores.", despues: "Dispensador de protectores auditivos en la puerta de acceso." },
  { id: 9, area: "Soporte Técnico", titulo: "Almacenamiento inseguro de equipos", antes: "Torres y monitores apilados sin estantería con riesgo de caída.", despues: "Estantería metálica anclada al muro con distribución por peso." },
  { id: 10, area: "Soporte Técnico", titulo: "Uso de herramientas sin aislamiento", antes: "Destornilladores desgastados sin mango dieléctrico.", despues: "Kit completo de herramientas dieléctricas certificadas 1000V." },
  { id: 11, area: "Soporte Técnico", titulo: "Levantamiento manual de UPS pesadas", antes: "Traslado individual de baterías y servidores pesados.", despues: "Dotación de carro plataforma hidráulico y protocolo de carga." },
  { id: 12, area: "Soporte Técnico", titulo: "Residuos electrónicos (RAEE) acumulados", antes: "Tarjetas, baterías y cables dañados mezclados con basura común.", despues: "Punto ecológico exclusivo para RAEE con gestor ambiental autorizado." },
  { id: 13, area: "Área Administrativa", titulo: "Ruta de evacuación obstaculizada", antes: "Archivadores reduciendo el ancho del pasillo de salida.", despues: "Pasillo libre de 1.20 metros con demarcación amarilla en piso." },
  { id: 14, area: "Área Administrativa", titulo: "Botiquín de primeros auxilios incompleto", antes: "Botiquín sin gasas estériles ni solución salina vigente.", despues: "Botiquín Tipo B dotado según Resolución 0705 e inspeccionado." },
  { id: 15, area: "Área Administrativa", titulo: "Iluminación deficiente en archivo", antes: "Luminarias fluorescentes parpadeantes con baja intensidad.", despues: "Paneles LED de luz neutra (4000K) con nivel uniforme de 450 lux." },
  { id: 16, area: "Área Administrativa", titulo: "Cajones de archivadores abiertos", antes: "Gavetas superiores abiertas generando riesgo de golpes en cabeza.", despues: "Sistema de cierre seguro y capacitación en orden y aseo." },
  { id: 17, area: "Teletrabajo", titulo: "Trabajo prolongado en sofá o cama", antes: "Colaboradores programando desde portátiles sin mesa adecuada.", despues: "Entrega de kit ergonómico (base elevadora, teclado y mouse externo)." },
  { id: 18, area: "Teletrabajo", titulo: "Multitomas sobrecargadas en hogar", antes: "Conexión en cascada de regletas económicas sin protección.", despues: "Regleta regulada con supresor de picos y polo a tierra verificado." },
  { id: 19, area: "Teletrabajo", titulo: "Postura sin reposapiés", antes: "Pies colgando por altura fija de mesa doméstica.", despues: "Suministro de reposapiés ajustable antideslizante." },
  { id: 20, area: "Teletrabajo", titulo: "Ausencia de pausas en jornadas remotas", antes: "Jornadas continuas de 5 horas sin levantarse del puesto.", despues: "Implementación de alertas digitales 20-20-20 y pausas activas." }
];

hallazgosData.forEach(h => {
  h.imgAntes   = `${RUTAS_IMAGENES.hallazgos}hallazgo-${pad2(h.id)}-antes.jpg`;
  h.imgDespues = `${RUTAS_IMAGENES.hallazgos}hallazgo-${pad2(h.id)}-despues.jpg`;
});

let baMode = 'slider';

function renderGaleria() {
  const area = document.getElementById('filter-galeria-area').value;
  const filtered = area === 'TODAS' ? hallazgosData : hallazgosData.filter(h => h.area === area);

  document.getElementById('gallery-container').innerHTML = filtered.map(h => {
    const kA = `h${h.id}-antes`, kD = `h${h.id}-despues`;
    const sfx = baMode === 'slider';
    const imgA = (cls) => editableImg({ key: kA, def: h.imgAntes, ph: sfx ? 'antes-l' : 'antes', label: 'ANTES', sub: 'Hallazgo #' + h.id, alt: 'Antes: ' + h.titulo, cls });
    const imgD = (cls) => editableImg({ key: kD, def: h.imgDespues, ph: sfx ? 'despues-r' : 'despues', label: 'DESPUÉS', sub: 'Hallazgo #' + h.id, alt: 'Después: ' + h.titulo, cls });
    const media = baMode === 'slider'
      ? `<div class="ba-box">
           ${imgD()}
           <div class="ba-before">${imgA()}</div>
           <span class="ba-tag t-b">ANTES</span><span class="ba-tag t-a">DESPUÉS</span>
           <input type="range" min="0" max="100" value="50" class="ba-range" aria-label="Deslizar para comparar antes y después del hallazgo ${h.id}">
           <span class="ba-handle"></span>
         </div>`
      : `<div class="ba-side">
           <div class="ba-cell">${imgA()}<span class="ba-tag t-b">ANTES</span></div>
           <div class="ba-cell">${imgD()}<span class="ba-tag t-a">DESPUÉS</span></div>
         </div>`;
    return `
    <div class="card hallazgo">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
        <span class="badge risk-medio-alto">Hallazgo #${h.id}</span>
        <small style="color:var(--text-muted); font-weight:600;">${h.area}</small>
      </div>
      <h4>${h.titulo}</h4>
      ${media}
      <div class="ba-texts">
        <p class="t-antes"><strong>Antes:</strong> ${h.antes}</p>
        <p class="t-despues"><strong>Después:</strong> ${h.despues}</p>
      </div>
      ${editControls(kA, h.imgAntes, 'Foto ANTES')}
      ${editControls(kD, h.imgDespues, 'Foto DESPUÉS')}
    </div>`;
  }).join('');
}

document.getElementById('filter-galeria-area').addEventListener('change', renderGaleria);

document.getElementById('gallery-container').addEventListener('input', e => {
  if (!e.target.classList.contains('ba-range')) return;
  e.target.closest('.ba-box').style.setProperty('--pos', e.target.value + '%');
});

document.querySelectorAll('#ba-mode .seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    baMode = btn.dataset.mode;
    document.querySelectorAll('#ba-mode .seg-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderGaleria();
  });
});

const glosarioData = [
  { term: "Peligro", def: "Fuente, situación o acto con potencial de causar daño en términos de lesiones o enfermedades, daños a la propiedad o afectaciones al ambiente de trabajo.", ej: "En TechNova Solutions, los cables eléctricos desorganizados debajo de los escritorios representan un peligro porque pueden ocasionar tropiezos o accidentes eléctricos. Se deben organizar y proteger adecuadamente." },
  { term: "Riesgo", def: "Combinación de la probabilidad de que ocurra un evento o exposición peligrosa y la severidad del daño que puede ocasionar.", ej: "Un desarrollador que permanece ocho horas frente al computador en una postura inadecuada tiene riesgo de desarrollar lesiones musculoesqueléticas. Se deben ajustar la silla, el monitor y el escritorio." },
  { term: "ATEL (Accidente de Trabajo y Enfermedad Laboral)", def: "Sigla utilizada para referirse conjuntamente a los accidentes de trabajo y las enfermedades laborales. El accidente de trabajo es un suceso repentino relacionado con el trabajo que produce una lesión; la enfermedad laboral es la contraída como resultado de la exposición a factores de riesgo inherentes a la actividad laboral.", ej: "Un técnico de soporte sufre una descarga eléctrica mientras realiza mantenimiento a un equipo conectado. Este hecho puede clasificarse como accidente de trabajo. Por otro lado, un trabajador que desarrolla una lesión musculoesquelética por movimientos repetitivos podría presentar una enfermedad laboral, si se cumplen los criterios de origen laboral." },
  { term: "Acto subestándar", def: "Comportamiento o acción de un trabajador que se aparta de los procedimientos o prácticas seguras establecidos y puede generar un accidente o incidente laboral.", ej: "Un técnico de TechNova realiza mantenimiento a un computador sin desconectarlo de la fuente eléctrica ni verificar que esté desenergizado. Esta conducta puede ocasionar una descarga eléctrica." },
  { term: "Condición insegura", def: "Estado físico o ambiental del lugar de trabajo que puede generar accidentes, lesiones o enfermedades laborales.", ej: "En la sala de servidores se encuentra un cable de alimentación deteriorado y expuesto. Esta condición puede provocar cortocircuitos o descargas eléctricas, por lo que debe corregirse inmediatamente." },
  { term: "Ergonomía", def: "Disciplina que estudia la adaptación de las condiciones, herramientas y espacios de trabajo a las características físicas y mentales de las personas, con el propósito de prevenir lesiones y mejorar el bienestar.", ej: "TechNova instala sillas ajustables, escritorios adecuados y monitores a una altura apropiada para que los programadores trabajen cómodamente y reduzcan la fatiga muscular." },
  { term: "Ergonomía cognitiva", def: "Rama de la ergonomía que estudia los procesos mentales de las personas, como la atención, memoria, percepción y toma de decisiones, en relación con las actividades laborales.", ej: "Un desarrollador debe atender simultáneamente reuniones, notificaciones, errores de código y solicitudes urgentes. La empresa organiza las tareas y establece períodos de concentración para disminuir la sobrecarga mental." },
  { term: "Síndrome visual informático", def: "Conjunto de molestias visuales y oculares asociadas al uso prolongado de pantallas digitales, como fatiga visual, sequedad ocular, visión borrosa y dolor de cabeza.", ej: "Un programador presenta ardor en los ojos y visión borrosa después de trabajar durante varias horas frente al monitor. Se implementan pausas visuales, ajustes de iluminación y descansos periódicos." },
  { term: "Síndrome del túnel carpiano", def: "Trastorno que se produce por la compresión del nervio mediano a nivel de la muñeca, generando síntomas como hormigueo, dolor, adormecimiento y debilidad en la mano.", ej: "Una desarrolladora que utiliza constantemente el teclado y el mouse comienza a presentar hormigueo en los dedos y dolor en la muñeca. Se recomienda evaluación médica y revisión ergonómica de su puesto de trabajo." },
  { term: "Riesgo psicosocial", def: "Condición relacionada con la organización, el contenido del trabajo y las relaciones laborales que puede afectar la salud mental, física y social de los trabajadores.", ej: "El equipo de desarrollo recibe entregas con plazos excesivamente cortos y trabaja horas adicionales constantemente. Esto puede generar estrés, agotamiento y ansiedad. La empresa debe revisar las cargas laborales y distribuir mejor las tareas." },
  { term: "COPASST (Comité Paritario de Seguridad y Salud en el Trabajo)", def: "Organismo de promoción y vigilancia de las normas y actividades de Seguridad y Salud en el Trabajo, conformado por representantes del empleador y de los trabajadores.", ej: "En TechNova, el COPASST realiza inspecciones periódicas de las estaciones de trabajo, identifica cables sueltos y recomienda medidas para prevenir accidentes." },
  { term: "Comité de Convivencia Laboral", def: "Organismo encargado de prevenir y contribuir a la atención de situaciones que puedan constituir acoso laboral y afectar la convivencia en el entorno de trabajo.", ej: "Un desarrollador manifiesta que recibe comentarios ofensivos constantes de un compañero durante las reuniones. El Comité de Convivencia Laboral puede recibir la queja y desarrollar las actuaciones preventivas correspondientes." },
  { term: "Plan de emergencias", def: "Documento que establece los procedimientos, recursos, responsabilidades y acciones necesarias para prevenir, preparar y responder ante situaciones de emergencia.", ej: "TechNova establece procedimientos de evacuación ante un incendio en la sala de servidores, identifica las salidas de emergencia, asigna brigadistas y realiza simulacros." },
  { term: "Pausa activa", def: "Interrupción breve de las actividades laborales para realizar ejercicios de movilidad, estiramiento y relajación que ayuden a disminuir la fatiga física y mental.", ej: "Los programadores realizan pausas durante la jornada para estirar cuello, hombros, espalda, manos y muñecas, reduciendo la tensión muscular ocasionada por el trabajo prolongado frente al computador." },
  { term: "Matriz de peligros IPER", def: "Herramienta utilizada para identificar peligros, evaluar riesgos y establecer medidas de intervención y control. IPER significa Identificación de Peligros y Evaluación de Riesgos.", ej: "TechNova elabora una matriz IPER donde identifica riesgos eléctricos en la sala de servidores, riesgos biomecánicos en los puestos de programación y riesgos psicosociales asociados a las cargas laborales." },
  { term: "Jerarquía de controles", def: "Orden de prioridad utilizado para seleccionar medidas de intervención frente a los peligros laborales. Comprende eliminación, sustitución, controles de ingeniería, controles administrativos y elementos de protección personal.", ej: "Para controlar el riesgo de tropiezos por cables en las oficinas, TechNova prioriza eliminar los cables innecesarios, instalar canaletas y establecer inspecciones periódicas, en lugar de depender únicamente de advertencias." },
  { term: "Bloqueo y etiquetado LOTO", def: "Procedimiento de seguridad que consiste en aislar las fuentes de energía de un equipo, bloquear los dispositivos de aislamiento y colocar etiquetas para evitar una energización inesperada durante su mantenimiento.", ej: "Un técnico debe realizar mantenimiento interno a un servidor. Antes de intervenirlo, aplica el procedimiento correspondiente de aislamiento y bloqueo de las fuentes de energía, verifica la ausencia de energía peligrosa y evita que otra persona lo encienda accidentalmente." },
  { term: "Riesgo biomecánico", def: "Posibilidad de sufrir lesiones musculoesqueléticas por factores como posturas prolongadas, movimientos repetitivos, esfuerzos físicos o manipulación manual de cargas.", ej: "Un programador permanece sentado durante varias horas con la espalda inclinada y los hombros elevados. Esta postura puede ocasionar dolores musculares y lesiones en la columna." },
  { term: "Riesgo eléctrico", def: "Probabilidad de sufrir lesiones o daños por contacto directo o indirecto con fuentes de energía eléctrica, cortocircuitos, arcos eléctricos o instalaciones defectuosas.", ej: "Un técnico manipula una UPS de la sala de servidores sin aplicar los procedimientos de seguridad. Esto puede provocar una descarga eléctrica o quemaduras. Se deben aplicar procedimientos seguros de intervención eléctrica." },
  { term: "Riesgo físico", def: "Factor ambiental que puede afectar la salud del trabajador debido a la exposición a condiciones como ruido, iluminación inadecuada, temperaturas extremas o vibraciones.", ej: "Los ventiladores y sistemas de refrigeración de la sala de servidores generan ruido constante que puede causar molestias y afectar la concentración del personal. Se deben evaluar los niveles de exposición y aplicar controles." },
  { term: "Riesgo biológico", def: "Posibilidad de sufrir afectaciones a la salud por exposición a microorganismos, como bacterias, virus, hongos y otros agentes biológicos.", ej: "Un trabajador de soporte técnico manipula teclados, mouse y teléfonos compartidos que no reciben limpieza periódica. Esto puede favorecer la transmisión de microorganismos, por lo que se establecen rutinas de limpieza e higiene." },
  { term: "Riesgo químico", def: "Posibilidad de sufrir daños a la salud por exposición a sustancias químicas que pueden ingresar al organismo por inhalación, contacto o ingestión.", ej: "Durante el mantenimiento de equipos, un técnico utiliza productos de limpieza de componentes electrónicos sin ventilación adecuada. La empresa debe proporcionar productos apropiados, consultar sus fichas de datos de seguridad y establecer medidas de protección." },
  { term: "Brigada de emergencias", def: "Grupo de trabajadores capacitados y organizados para apoyar la prevención y respuesta inicial ante situaciones de emergencia dentro de la organización.", ej: "En TechNova, los brigadistas reciben capacitación sobre evacuación, primeros auxilios y uso de extintores para actuar ante una emergencia en las oficinas o en la sala de servidores." },
  { term: "Exámenes médicos ocupacionales", def: "Evaluaciones médicas realizadas a los trabajadores para identificar condiciones de salud relacionadas con los peligros y riesgos presentes en sus actividades laborales.", ej: "Antes de ingresar a TechNova, un desarrollador realiza una evaluación médica ocupacional que permite identificar sus condiciones de salud y establecer recomendaciones relacionadas con su puesto de trabajo." },
  { term: "Indicadores de SST", def: "Herramientas de medición que permiten evaluar el desempeño y los resultados del Sistema de Gestión de Seguridad y Salud en el Trabajo.", ej: "TechNova registra mensualmente el número de accidentes, incidentes, enfermedades laborales y actividades de capacitación para evaluar la efectividad de sus medidas preventivas." },
  { term: "Incidente de trabajo", def: "Suceso ocurrido durante el trabajo o en relación con este que tuvo el potencial de convertirse en un accidente, pero en el cual no se presentaron lesiones ni daños a la salud.", ej: "Un trabajador tropieza con un cable de red que atraviesa un pasillo, pero logra recuperar el equilibrio sin lesionarse. El hecho debe reportarse e investigarse para evitar que vuelva a ocurrir." },
  { term: "Teletrabajo", def: "Forma de organización laboral en la que el trabajador desempeña sus funciones utilizando tecnologías de la información y las comunicaciones desde un lugar distinto a las instalaciones del empleador, bajo las condiciones establecidas legalmente.", ej: "Un desarrollador de TechNova trabaja desde su vivienda utilizando un computador y conexión segura a los servidores de la empresa. La organización debe promover condiciones ergonómicas adecuadas y prevenir riesgos eléctricos y psicosociales en su lugar de trabajo." },
  { term: "Iluminación laboral", def: "Condición ambiental relacionada con la cantidad y calidad de luz disponible en el puesto de trabajo, necesaria para realizar actividades de manera segura y sin generar fatiga visual.", ej: "En las estaciones de desarrollo se presenta iluminación insuficiente y reflejos sobre los monitores. TechNova ajusta las luminarias y la ubicación de las pantallas para mejorar las condiciones visuales." },
  { term: "Mantenimiento preventivo", def: "Conjunto de actividades planificadas que buscan conservar los equipos e instalaciones en condiciones adecuadas de funcionamiento y seguridad, evitando fallas que puedan generar accidentes o daños.", ej: "El personal de TI realiza inspecciones periódicas de las UPS, conexiones eléctricas, sistemas de refrigeración y racks de servidores para detectar fallas antes de que ocasionen accidentes o emergencias." },
  { term: "Sistema de Gestión de Seguridad y Salud en el Trabajo (SG-SST)", def: "Proceso lógico y por etapas, basado en la mejora continua, que permite anticipar, reconocer, evaluar y controlar los riesgos que puedan afectar la seguridad y salud de los trabajadores.", ej: "TechNova implementa un SG-SST que incluye identificación de peligros, capacitaciones, inspecciones, evaluaciones médicas, protocolos de emergencia y seguimiento a las condiciones de trabajo de sus colaboradores." }
];

const glosarioImgs = {
  "Ergonomía": "images/instalaciones/02-puestos-ruta-evacuacion.jpg",
  "Iluminación laboral": "images/instalaciones/07-area-operativa-punto-ecologico.jpg",
  "Plan de emergencias": "images/instalaciones/10-pasillo-emergencias.jpg",
  "Brigada de emergencias": "images/instalaciones/06-fachada-punto-encuentro.jpg",
  "Riesgo químico": "images/instalaciones/08-zona-almacenamiento-raee.jpg"
};

function renderGlosario() {
  const q = document.getElementById('search-glosario').value.toLowerCase();
  const list = glosarioData.map((g, i) => ({ ...g, n: i + 1 }))
    .filter(g => (g.term + ' ' + g.def + ' ' + g.ej).toLowerCase().includes(q));
  document.getElementById('glossary-container').innerHTML = list.map(g => `
    <div class="card glossary-item">
      ${glosarioImgs[g.term] ? `<img class="g-img" src="${glosarioImgs[g.term]}" alt="${escXml(g.term)}" loading="lazy">` : ''}
      <div class="g-body">
        <span class="g-num">TÉRMINO ${String(g.n).padStart(2, '0')}</span>
        <h4 style="color:var(--primary-dark);">${g.term}</h4>
        <p style="font-size:0.9rem; color:var(--text-main);">${g.def}</p>
        <div class="g-ej"><strong>Ejemplo en TechNova:</strong> ${g.ej}</div>
      </div>
    </div>
  `).join('') || '<p style="color:var(--text-muted);">No hay términos que coincidan con tu búsqueda.</p>';
}
document.getElementById('search-glosario').addEventListener('input', renderGlosario);
renderGlosario();

const ergoSpecs = [
  { title: "1. Ubicación y Altura del Monitor", detail: "El borde superior de la pantalla debe quedar exactamente a la altura de los ojos. Mantén una distancia entre 50 y 70 cm (longitud de un brazo extendido) y una inclinación ligera hacia atrás de 10° a 15°." },
  { title: "2. Silla Ergonómica Certificada", detail: "Ajusta la altura para que los pies apoyen planos en el suelo (rodillas en ángulo de 90° a 100°). El soporte lumbar debe coincidir con la curvatura natural de la espalda baja." },
  { title: "3. Escritorio y Superficie de Trabajo", detail: "Altura recomendada entre 72 y 75 cm (o escritorio regulable sit-stand). Debe ofrecer espacio libre bajo la superficie para mover las piernas sin obstáculos." },
  { title: "4. Iluminación y Control de Reflejos", detail: "Nivel de iluminación entre 300 y 500 lux. Ubica el escritorio de forma perpendicular a las ventanas para evitar deslumbramientos directos o reflejos en el monitor." },
  { title: "5. Periféricos (Teclado y Mouse)", detail: "Mantén las muñecas en posición neutra (rectas, sin doblar hacia arriba ni hacia los lados). Los codos deben permanecer cerca del cuerpo formando un ángulo de 90°." },
  { title: "6. Organización Segura de Cables", detail: "Todos los cables de alimentación y datos deben canalizarse en bandejas bajo el tablero, evitando tensión mecánica, sobrecarga de tomas y riesgos de tropiezo." }
];

const ergoBtnsDiv = document.getElementById('ergo-buttons');
const ergoDetailDiv = document.getElementById('ergo-detail');

function selectErgo(idx) {
  document.querySelectorAll('.hotspot-btn').forEach((b, i) => b.classList.toggle('active', i === idx));
  ergoDetailDiv.innerHTML = `<h4 style="margin-bottom:0.4rem; color:var(--bg-dark);">${ergoSpecs[idx].title}</h4><p style="font-size:0.92rem;">${ergoSpecs[idx].detail}</p>`;
}

ergoBtnsDiv.innerHTML = ergoSpecs.map((s, idx) => `<button class="hotspot-btn ${idx === 0 ? 'active' : ''}" onclick="selectErgo(${idx})">${s.title}</button>`).join('');
selectErgo(0);

const checklistData = [
  { cat: "A. Ergonomía Física del Puesto", items: [
    "El borde superior del monitor está alineado con el nivel de mis ojos.",
    "Mis pies apoyan completamente en el suelo o sobre un reposapiés.",
    "La silla cuenta con soporte lumbar ajustado a mi espalda baja.",
    "Mis antebrazos y muñecas permanecen rectos y apoyados al digitar."
  ]},
  { cat: "B. Fatiga Visual e Iluminación", items: [
    "La pantalla está libre de reflejos directos de ventanas o lámparas.",
    "Mantengo una distancia mínima de 50 cm respecto al monitor.",
    "Aplico pausas visuales (regla 20-20-20) durante mi jornada.",
    "El brillo y contraste de la pantalla están calibrados según la luz ambiental."
  ]},
  { cat: "C. Ergonomía Cognitiva y Carga Mental", items: [
    "Tengo claridad sobre las prioridades y requerimientos de mis tareas/sprints.",
    "Dispongo de bloques de concentración sin interrupciones innecesarias.",
    "Las herramientas y entornos de desarrollo funcionan sin bloqueos críticos.",
    "Realizo pausas breves tras resolver tareas de alta complejidad lógica."
  ]},
  { cat: "D. Riesgos Psicosociales y Bienestar", items: [
    "Respeto los horarios de inicio, almuerzo y finalización de jornada.",
    "Se garantiza mi derecho a la desconexión laboral fuera de horario.",
    "Cuento con canales efectivos de comunicación con mi líder y equipo.",
    "Realizo al menos dos sesiones de pausas activas musculares al día."
  ]},
  { cat: "E. Condiciones de Seguridad Locativa y Eléctrica", items: [
    "Los cables bajo el escritorio están canalizados y libres de enredos.",
    "Las tomas eléctricas cuentan con polo a tierra y no están sobrecargadas.",
    "Mi área de trabajo está ordenada y libre de objetos que obstruyan el paso.",
    "Conozco la ruta de evacuación y ubicación del extintor más cercano."
  ]}
];

const qaContainer = document.getElementById('qa-checklist-container');
qaContainer.innerHTML = checklistData.map((group, gIdx) => `
  <div class="qa-category">
    <h4 style="color:var(--primary-dark); margin-bottom:0.5rem; border-bottom:2px solid #e2e8f0; padding-bottom:0.3rem;">${group.cat}</h4>
    ${group.items.map((text, iIdx) => `
      <label class="qa-item">
        <input type="checkbox" class="qa-check" onchange="updateQA()" />
        <span>${text}</span>
      </label>
    `).join('')}
  </div>
`).join('');

function updateQA() {
  const checks = document.querySelectorAll('.qa-check');
  const total = checks.length;
  const checked = Array.from(checks).filter(c => c.checked).length;
  const pct = Math.round((checked / total) * 100);

  document.getElementById('qa-score-text').textContent = `Cumplimiento actual: ${pct}% (${checked} de ${total} criterios)`;
  document.getElementById('qa-progress-fill').style.width = `${pct}%`;

  const badge = document.getElementById('qa-status-badge');
  const rec = document.getElementById('qa-recommendation');

  if (pct >= 85) {
    badge.className = 'badge risk-bajo';
    badge.textContent = 'Óptimo - Puesto Seguro';
    rec.textContent = 'Excelente nivel de cumplimiento. Mantén tus hábitos de pausas activas y reporta cualquier novedad al área de SST.';
  } else if (pct >= 60) {
    badge.className = 'badge risk-medio';
    badge.textContent = 'Aceptable - Mejorable';
    rec.textContent = 'Tu puesto cumple las condiciones básicas, pero presenta oportunidades de mejora. Corrige los ítems sin marcar esta semana.';
  } else {
    badge.className = 'badge risk-alto';
    badge.textContent = 'Riesgo Alto - Requiere Intervención';
    rec.textContent = 'Atención: existen múltiples factores de riesgo ergonómico o locativo. Solicita apoyo inmediato al equipo de SST de TechNova Solutions.';
  }
}

const instalacionesData = [
  { file: "01-zona-colaborativa.jpg", cat: "Áreas de trabajo", titulo: "Zona colaborativa y oficinas de cristal", desc: "Oficinas con cerramientos de vidrio, zona de descanso con mobiliario modular y flechas de evacuación demarcadas en el piso." },
  { file: "02-puestos-ruta-evacuacion.jpg", cat: "Áreas de trabajo", titulo: "Puestos de trabajo y ruta de evacuación", desc: "Puestos con sillas ergonómicas y canecas de reciclaje a lo largo de un pasillo central demarcado como ruta de evacuación, con extintor y salida de emergencia." },
  { file: "03-recepcion-acceso.jpg", cat: "Áreas comunes", titulo: "Recepción y control de acceso", desc: "Recepción con torniquetes de ingreso, salida de emergencia con barra antipánico, extintor, botiquín y señal de ruta de evacuación." },
  { file: "04-plano-sede.jpg", cat: "Vista general", titulo: "Plano isométrico de la sede", desc: "Distribución de áreas, rutas de evacuación en verde, punto ecológico, almacenamiento de RAEE y punto de encuentro exterior." },
  { file: "05-sala-reuniones.jpg", cat: "Áreas comunes", titulo: "Sala de reuniones", desc: "Sala con cerramiento de vidrio, luz natural, pantalla de presentaciones, extintor y señal de ruta de evacuación." },
  { file: "06-fachada-punto-encuentro.jpg", cat: "Seguridad y emergencias", titulo: "Fachada y punto de encuentro", desc: "Acceso principal con paneles solares, bicicleteros y zonas verdes; el punto de encuentro está señalizado en el piso y con aviso vertical." },
  { file: "07-area-operativa-punto-ecologico.jpg", cat: "Áreas de trabajo", titulo: "Área operativa y punto ecológico", desc: "Puestos de trabajo agrupados, ruta de evacuación demarcada en el piso y punto ecológico de reciclaje junto al extintor." },
  { file: "08-zona-almacenamiento-raee.jpg", cat: "Gestión ambiental", titulo: "Zona de almacenamiento de RAEE", desc: "Estantería rotulada para residuos de aparatos eléctricos y electrónicos, demarcación en piso, extintor, botiquín, lavaojos y señal de uso obligatorio de EPP." },
  { file: "09-cafeteria-punto-ecologico.jpg", cat: "Gestión ambiental", titulo: "Cafetería y punto ecológico", desc: "Zona de descanso con separación de residuos (reciclables, orgánicos y no aprovechables), contenedor RAEE, extintor y ruta de evacuación." },
  { file: "10-pasillo-emergencias.jpg", cat: "Seguridad y emergencias", titulo: "Pasillo de evacuación y equipos de emergencia", desc: "Plan de evacuación, extintor CO₂, botiquín de primeros auxilios, luz de emergencia, puertas con barra antipánico y flechas de ruta en pared y piso." }
];

let instCat = 'Todas';
let instVisible = [];

function renderInstalaciones() {
  const cats = ['Todas', ...new Set(instalacionesData.map(i => i.cat))];
  document.getElementById('inst-chips').innerHTML = cats.map(c =>
    `<button class="chip ${c === instCat ? 'active' : ''}" data-cat="${c}">${c}</button>`).join('');
  instVisible = instCat === 'Todas' ? instalacionesData : instalacionesData.filter(i => i.cat === instCat);
  document.getElementById('inst-container').innerHTML = instVisible.map((it, idx) => `
    <button class="card inst-card" data-idx="${idx}" aria-label="Ampliar: ${escXml(it.titulo)}">
      <img src="images/instalaciones/${it.file}" alt="${escXml(it.titulo)}" loading="lazy">
      <div class="inst-body">
        <span class="badge risk-bajo">${it.cat}</span>
        <h4>${it.titulo}</h4>
        <p>${it.desc}</p>
      </div>
    </button>`).join('');
}

document.getElementById('inst-chips').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (!b) return;
  instCat = b.dataset.cat;
  renderInstalaciones();
});

const lb = document.getElementById('lightbox');
let lbIdx = 0;

function lbShow(i) {
  lbIdx = (i + instVisible.length) % instVisible.length;
  const it = instVisible[lbIdx];
  document.getElementById('lb-img').src = 'images/instalaciones/' + it.file;
  document.getElementById('lb-img').alt = it.titulo;
  document.getElementById('lb-cap').innerHTML = `<strong>${it.titulo}</strong>${it.desc} <small>(${lbIdx + 1} / ${instVisible.length})</small>`;
}
function lbOpen(i) { lb.hidden = false; lbShow(i); document.body.style.overflow = 'hidden'; }
function lbClose() { lb.hidden = true; document.body.style.overflow = ''; }

document.getElementById('inst-container').addEventListener('click', e => {
  const c = e.target.closest('.inst-card');
  if (c) lbOpen(+c.dataset.idx);
});
document.getElementById('lb-close').addEventListener('click', lbClose);
document.getElementById('lb-prev').addEventListener('click', () => lbShow(lbIdx - 1));
document.getElementById('lb-next').addEventListener('click', () => lbShow(lbIdx + 1));
lb.addEventListener('click', e => { if (e.target === lb) lbClose(); });
document.addEventListener('keydown', e => {
  if (lb.hidden) return;
  if (e.key === 'Escape') lbClose();
  if (e.key === 'ArrowLeft') lbShow(lbIdx - 1);
  if (e.key === 'ArrowRight') lbShow(lbIdx + 1);
});

const legalItems = Array.from(document.querySelectorAll('.legal-item'));

function filterLegal() {
  const q = document.getElementById('search-legal').value.trim().toLowerCase();
  let shown = 0;
  legalItems.forEach(d => {
    const match = !q || d.dataset.text.includes(q);
    d.hidden = !match;
    if (match) shown++;
    if (q && match) d.open = true;
  });
  document.getElementById('legal-count').textContent = `${shown} de ${legalItems.length} preguntas`;
  document.getElementById('legal-empty').hidden = shown > 0;
}
document.getElementById('search-legal').addEventListener('input', filterLegal);
document.getElementById('legal-open-all').addEventListener('click', () => legalItems.forEach(d => { if (!d.hidden) d.open = true; }));
document.getElementById('legal-close-all').addEventListener('click', () => legalItems.forEach(d => { d.open = false; }));

function renderAlertSlots() {
  [['visual', 'Alerta visual 20-20-20'], ['muscular', 'Alerta de pausa muscular']].forEach(([t, name]) => {
    const key = 'alerta-' + t, def = `${RUTAS_IMAGENES.alertas}alerta-${t}.jpg`;
    document.getElementById('alert-slot-' + t).innerHTML =
      `<span class="cap">Imagen que aparece en la alerta:</span>` +
      editableImg({ key, def, ph: 'alerta', label: name, alt: name, cls: 'alert-thumb' }) +
      editControls(key, def, 'Imagen de la alerta');
  });
}

renderInstalaciones();
imgStore.ready.then(() => {
  renderEjercicios();
  renderGaleria();
  renderAlertSlots();
});
