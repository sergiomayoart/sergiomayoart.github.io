// Editor visual. Lee y guarda los mismos /data/*.json que usa la web.
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k != null));
  return n;
};
const btn = (text, onclick, className = '') => el('button', { type: 'button', textContent: text, onclick, className });

// Botón de miniatura: icono y texto (en las pequeñas solo se ve el icono)
const EYE = 'M1 8s2.500-4.500 7-4.500S15 8 15 8s-2.500 4.500-7 4.500S1 8 1 8ZM8 6.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600Z';
const act = (text, path, onclick) => {
  const b = el('button', { type: 'button', title: text, onclick, innerHTML: `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="${path}"/></svg><span>${text}</span>` });
  b.setAttribute('aria-label', text);
  return b;
};

const PAGES = {
  illustration: { label: 'Illustration', cols: 2, path: '/' },
  design: { label: 'Design', projects: true, path: '/design/' },
  sketches: { label: 'Sketches', cols: 3, path: '/sketches/' },
  blog: { label: 'Blog', path: '/blog/' },
  about: { label: 'About', path: '/about/' },
  class: { label: 'Class', path: '/class/' },
  intro: { label: 'Portada', cols: 1, intro: true, path: '/#intro' },
  site: { label: 'Ajustes', path: '/' },
};
const BUILTIN = Object.keys(PAGES);
// Ventanas que has creado tú: salen de Ajustes (menú con su tipo) y se editan como Illustration, Sketches o Design
function sync() {
  const custom = Object.entries(docs.site?.menu || {}).filter(([k, m]) => m.kind && docs[k] && !BUILTIN.includes(k));
  const site = PAGES.site;
  for (const k of Object.keys(PAGES)) if (!BUILTIN.includes(k) || k === 'site') delete PAGES[k];
  for (const [k, m] of custom) PAGES[k] = { label: m.label || k, custom: true, path: `/${k}/`, ...(m.kind === 'projects' ? { projects: true } : { cols: +m.cols || 3 }) };
  PAGES.site = site;
  if (!PAGES[page]) page = 'site';
  const keys = Object.keys(PAGES).join();
  if ($('#tabs').dataset.keys === keys) return;
  $('#tabs').dataset.keys = keys;
  $('#tabs').replaceChildren(...Object.entries(PAGES).map(([k, p]) => el('button', { type: 'button', value: k, textContent: p.label, onclick: () => { page = k; sel = null; location.hash = k; render(); $('#stage').scrollTop = 0; } })));
}
const VISIBLE = ['visible', 'bool', 'Mostrar en la web'];
const FORMS = {
  blog: [['posts', 'list', 'Entradas (se ordenan solas por fecha)', {
    one: 'entrada', make: () => ({ title: 'New post', date: new Date().toISOString().slice(0, 10), visible: false, body: '', images: [] }),
    fields: [['title', 'text', 'Título'], ['date', 'date', 'Fecha'], VISIBLE, ['body', 'area', 'Texto (deja una línea en blanco entre párrafos)'],
      ['images', 'list', 'Imágenes (la primera sale a todo el ancho)', { one: 'imagen', pick: true, fields: [['image', 'img', 'Imagen'], ['title', 'text', 'Pie de foto']] }]],
  }]],
  about: [['greeting', 'text', 'Titular'], ['body', 'area', 'Texto'], ['portrait', 'img', 'Retrato'], ['portrait_alt', 'text', 'Descripción del retrato'],
    ['clients_title', 'text', 'Título de clientes'], ['clients', 'lines', 'Clientes (uno por línea)'], ['experience_title', 'text', 'Título de experiencia'],
    ['experience', 'list', 'Experiencia', { one: 'puesto', make: () => ({ role: 'New role', company: '', dates: '' }), fields: [['role', 'text', 'Puesto'], ['company', 'text', 'Empresa'], ['dates', 'text', 'Fechas']] }]],
  class: [['title', 'text', 'Título de la página'], ['items', 'list', 'Cursos y recursos', {
    one: 'curso o recurso', make: () => ({ title: 'New item', image: '', text: '', info: '', button: '', link: '', visible: false }),
    fields: [['title', 'text', 'Título'], VISIBLE, ['image', 'img', 'Imagen'], ['text', 'area', 'Descripción'], ['info', 'text', 'Duración o precio'], ['button', 'text', 'Texto del botón'], ['link', 'text', 'Enlace del botón (https://… o mailto:…)']],
  }]],
  site: [['name', 'text', 'Nombre'], ['email', 'text', 'Email'], ['instagram', 'text', 'Instagram'], ['artstation', 'text', 'ArtStation'], ['linkedin', 'text', 'LinkedIn'], ['footer', 'text', 'Texto del pie'], ['accent', 'color', 'Color de acento'], ['dust', 'bool', 'Partículas negras flotantes'],
    ['wip_title', 'text', 'Cartel «Work in progress»: título (vacío = Work in progress)'], ['wip_text', 'area', 'Cartel: mensaje (vacío = el de serie)'], ['menu', 'windows', 'Ventanas del menú']],
};

let docs = {}, saved = {}, thumbs = {}, page = 'illustration', sel = null, saving = false;
let undo = [], redo = [], zones = [], imgs = new Map();
const blobs = {};            // imágenes nuevas, en memoria hasta pulsar Guardar
const open = new WeakSet();  // desplegables abiertos en los formularios

/* ---------- Datos ---------- */
const isHidden = (it) => it.visible === false;
const src = (p) => blobs[p]?.url || GH.url(thumbs[p]?.t || p);
const ratio = (p) => { const d = blobs[p] || thumbs[p]; return d ? d.h / d.w : 0.75; };
// Alto de la miniatura respecto a su ancho: su propia proporción o la de la imagen
const tall = (it) => (it.shape ? 1 / it.shape : ratio(it.image));
const dirty = () => Object.keys(docs).filter((n) => JSON.stringify(docs[n]) !== saved[n]);
const allItems = () => (PAGES[page].cols ? docs[page].items : PAGES[page].projects ? docs[page].projects.flatMap((p) => p.images) : []);

function change(fn, soft) {
  const before = JSON.stringify(docs);
  fn();
  if (JSON.stringify(docs) === before) return;
  undo.push(before); if (undo.length > 100) undo.shift();
  redo = []; backup();
  soft ? status() : render();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(docs));
  docs = JSON.parse(from.pop());
  const img = sel?.image;
  sel = allItems().find((x) => x.image === img) || null;
  render();
}

// Mismo reparto que hace la web: columna elegida o, si no hay, la más corta
function columns() {
  const n = PAGES[page].cols, c = Array.from({ length: n }, () => []), h = Array(n).fill(0);
  for (const it of docs[page].items) {
    if (isHidden(it)) continue;
    let k = it.col - 1;
    if (!c[k]) k = h.indexOf(Math.min(...h));
    c[k].push(it); h[k] += tall(it) + 0.02;
  }
  return c;
}
// Guarda la columna de cada imagen; el orden general sigue la altura, para que en el móvil tenga sentido
function setColumns(c) {
  const rows = [];
  c.forEach((col, k) => { let y = 0; for (const it of col) { it.col = k + 1; rows.push({ it, y, k }); y += tall(it) + 0.02; } });
  rows.sort((a, b) => a.y - b.y || a.k - b.k);
  const on = new Set(rows.map((r) => r.it));
  docs[page].items = [...on, ...docs[page].items.filter((x) => !on.has(x) && isHidden(x))];
}

// Coloca imágenes (nuevas o existentes) en una zona: columna, proyecto o bandeja de ocultas
function place(items, zone, at) {
  const moving = new Set(items);
  if (PAGES[page].cols) {
    const c = columns().map((col) => col.filter((x) => !moving.has(x)));
    if (zone.tray) {
      for (const it of items) { it.visible = false; delete it.col; }
      docs[page].items = [...items, ...docs[page].items.filter((x) => !moving.has(x))];
    } else {
      for (const it of items) it.visible = true;
      c[zone.k].splice(at, 0, ...items);
    }
    setColumns(c);
    return;
  }
  const P = docs[page].projects;
  if (zone.tray) {
    for (const it of items) {
      it.visible = false;
      if (!P.some((p) => p.images.includes(it))) P[0].images.push(it);
    }
    return;
  }
  for (const p of P) p.images = p.images.filter((x) => !moving.has(x));
  for (const it of items) it.visible = true;
  const on = zone.project.images.filter((x) => !isHidden(x));
  on.splice(at, 0, ...items);
  zone.project.images = [...on, ...zone.project.images.filter(isHidden)];
}
function remove(it) {
  if (sel === it) sel = null;
  change(() => {
    if (PAGES[page].cols) docs[page].items = docs[page].items.filter((x) => x !== it);
    else for (const p of docs[page].projects) p.images = p.images.filter((x) => x !== it);
  });
  toast('Imagen borrada.', 'Deshacer', () => travel(undo, redo));
}
function toggle(it) {
  change(() => {
    if (!isHidden(it)) return place([it], { tray: true });
    if (PAGES[page].cols) {
      const h = columns().map((c) => c.reduce((s, x) => s + tall(x), 0));
      place([it], { k: h.indexOf(Math.min(...h)) }, 1e9);
    } else place([it], { project: docs[page].projects.find((p) => p.images.includes(it)) }, 1e9);
  });
}
function nudge(it, dx, dy) {
  if (isHidden(it)) return;
  change(() => {
    if (PAGES[page].cols) {
      const c = columns(), k = c.findIndex((x) => x.includes(it)), i = c[k].indexOf(it);
      if (c[k + dx]) place([it], { k: k + dx }, dx ? Math.min(i, c[k + dx].length) : Math.max(0, i + dy));
    } else {
      const p = docs[page].projects.find((x) => x.images.includes(it));
      place([it], { project: p }, Math.max(0, p.images.indexOf(it) + (dx || dy)));
    }
  });
  $('.tile.sel')?.focus();
  $('.tile.sel')?.scrollIntoView({ block: 'nearest' });
}

/* ---------- Imágenes nuevas ---------- */
const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'imagen';
let counter = 0;
async function prepare(file, logo) { // los logos se guardan en PNG para conservar la transparencia
  const bmp = await createImageBitmap(file);
  const shrink = (max, byWidth, q) => new Promise((ok, no) => {
    const k = Math.min(1, max / (byWidth ? bmp.width : Math.max(bmp.width, bmp.height)));
    const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), g = c.getContext('2d');
    if (!logo) { g.fillStyle = '#141414'; g.fillRect(0, 0, c.width, c.height); }
    g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
    // Las imágenes se guardan en WebP (si alguien la descarga, se lleva un .webp); si el navegador no sabe, en JPG
    const done = (b) => (b ? ok({ b, w: c.width, h: c.height }) : no(new Error('toBlob')));
    if (logo) return c.toBlob(done, 'image/png');
    c.toBlob((b) => (b?.type === 'image/webp' ? done(b) : c.toBlob(done, 'image/jpeg', q)), 'image/webp', q);
  });
  const full = await shrink(logo ? 560 : 2000, false, 0.9), small = logo ? full : await shrink(1000, true, 0.85);
  bmp.close();
  const base = file.name.replace(/\.[^.]+$/, '');
  const path = `/media/${slug(base)}-${Date.now().toString(36)}${(counter++).toString(36)}.${logo ? 'png' : full.b.type === 'image/webp' ? 'webp' : 'jpg'}`;
  blobs[path] = { full: full.b, thumb: logo ? null : small.b, url: URL.createObjectURL(small.b), w: full.w, h: full.h };
  return { path, title: base.replace(/[_-]+/g, ' ').trim() };
}
async function prepareAll(files, logo) {
  const out = [], bad = [];
  if (files.length) toast(`Preparando ${files.length === 1 ? 'la imagen' : `${files.length} imágenes`}…`);
  for (const f of files) try { out.push(await prepare(f, logo)); } catch { bad.push(f.name); }
  if (bad.length) toast(`No se pudo abrir: ${bad.join(', ')}. Usa JPG, PNG o WebP.`);
  else if (out.length) toast(out.length === 1 ? 'Imagen añadida. Guarda para conservarla.' : `${out.length} imágenes añadidas. Guarda para conservarlas.`);
  return out;
}
function pick(multiple, then, logo) {
  const f = $('#file');
  f.multiple = multiple; f.value = '';
  f.onchange = async () => { const r = await prepareAll([...f.files], logo); if (r.length) then(r); };
  f.click();
}
function addImages(list, zone, at) {
  const items = list.map(({ path, title }) => ({ image: path, title, ...(page === 'illustration' ? { client: '' } : {}), visible: true }));
  change(() => { place(items, zone, at); sel = items[0]; });
}

/* ---------- Guardar ---------- */
// Las mismas peticiones de siempre, ahora contra GitHub (ver github.js)
const copyIds = {};
async function api(path, opt = {}) {
  const m = (opt.method || 'GET').toUpperCase(), body = opt.body ? JSON.parse(opt.body) : {};
  let x;
  if (path === 'snapshots') return m === 'POST' ? GH.saveVersion(body.name) : GH.versions();
  if ((x = path.match(/^snapshots\/([^/]+)\/([a-z0-9-]+)$/))) return GH.versionDoc(x[1], x[2]);
  if ((x = path.match(/^copies\/([a-z0-9-]+)$/))) return (await GH.copies(x[1])).map((c) => { copyIds[c.id] = c.sha; return c.id; });
  if ((x = path.match(/^copies\/([a-z0-9-]+)\/(.+)$/))) return GH.copyDoc(x[1], copyIds[x[2]]);
  if ((x = path.match(/^published\/([a-z0-9-]+)$/))) return GH.json(`data/${x[1]}.json`, 'main');
  if ((x = path.match(/^pages\/([a-z0-9-]+)$/))) return m === 'POST' ? GH.newPage(x[1], body.label, body.kind) : GH.dropPage(x[1]);
  throw new Error(`api ${path}`);
}
// Guardar: todo lo cambiado (páginas e imágenes nuevas) en un solo guardado del borrador. No se publica
async function save(force) {
  document.activeElement?.blur?.();
  if (saving) return;
  const list = dirty().map((n) => [n, JSON.stringify(docs[n]), JSON.stringify(docs[n], null, 2)]);
  if (!list.length && !Object.keys(GH.pending).length) return;
  saving = true; status();
  try {
    // Si la página ha cambiado en otro sitio (otra pestaña u otro ordenador), avisa antes de pisarla
    for (const [n] of force ? [] : list) {
      let there = null;
      try { there = JSON.stringify(await GH.json(`data/${n}.json`)); } catch {}
      if (there === null || there === saved[n]) continue;
      saving = false; status();
      return toast(`${PAGES[n]?.label || n} ha cambiado en otro sitio. Recarga para ver esos cambios, o guarda lo tuyo encima (lo otro quedará en Versiones).`, 'Guardar lo mío', () => save(true));
    }
    const text = list.map((x) => x[1]).join(), fresh = Object.entries(blobs).filter(([p, b]) => !b.done && text.includes(`${p}"`));
    const files = {}, nextThumbs = { ...thumbs };
    for (const [p, b] of fresh) {
      const name = p.slice(7);
      files[`media/${name}`] = b.full;
      if (!b.thumb) continue;
      files[`media/thumbs/${name}`] = b.thumb;
      nextThumbs[p] = { t: `/media/thumbs/${name}`, w: b.w, h: b.h };
    }
    if (fresh.length) files['data/thumbs.json'] = JSON.stringify(nextThumbs);
    for (const [n, , pretty] of list) files[`data/${n}.json`] = pretty;
    await GH.save(files, `Guardado desde el editor: ${list.map(([n]) => PAGES[n]?.label || n).join(', ') || 'ventanas'}`);
    thumbs = nextThumbs;
    for (const [, b] of fresh) b.done = true;
    for (const [n, min] of list) saved[n] = min;
    localStorage.removeItem('editor-draft');
    toast('Guardado en el borrador. Aún no se ve en la web: pulsa Publicar cuando quieras.');
    unpublished();
  } catch (e) {
    console.error(e);
    toast(e.status === 401 ? 'Se ha cerrado la sesión de GitHub. Recarga la página y vuelve a entrar: tus cambios siguen aquí.' : 'No se ha podido guardar. Comprueba la conexión a internet y vuelve a intentarlo.');
  }
  saving = false; status();
}
// Copia de seguridad en este navegador de lo que aún no has guardado, por si se cierra o se cuelga
let backupTimer;
function backup() {
  clearTimeout(backupTimer);
  backupTimer = setTimeout(() => {
    const n = dirty();
    try { n.length ? localStorage.setItem('editor-draft', JSON.stringify({ base: GH.head, at: Date.now(), docs: Object.fromEntries(n.map((k) => [k, docs[k]])) })) : localStorage.removeItem('editor-draft'); } catch {}
  }, 800);
}
// Aviso de cuántos guardados faltan por publicar
async function unpublished() {
  try { const n = await GH.unpublished(); const b = $('#publish'); b.textContent = n ? `Publicar (${n})` : 'Publicar'; b.title = n ? 'Hay cambios guardados que aún no están en la web' : 'La web publicada está al día'; } catch {}
}
// Volver a lo publicado: pide escribir una palabra para que no se haga sin querer y guarda antes una versión de lo actual
function backToPublished(d) {
  const WORD = 'PUBLICADA';
  const input = el('input', { autocomplete: 'off', spellcheck: false, placeholder: WORD });
  input.setAttribute('aria-label', `Escribe ${WORD} para confirmar`);
  const go = btn('Sí, volver a la publicada', async () => {
    if (input.value.trim().toUpperCase() !== WORD) return;
    go.disabled = true; go.textContent = 'Un momento…';
    try {
      const got = (await Promise.all(Object.keys(docs).map(async (n) => [n, await api(`published/${n}`).catch(() => null)]))).filter((x) => x[1]);
      if (!got.length) throw new Error('nada publicado');
      if (dirty().length) { await save(true); if (dirty().length) throw new Error('no guardado'); }
      const v = await api('snapshots', { method: 'POST', body: JSON.stringify({ name: 'Antes de volver a la publicada' }) });
      d.close(); sel = null;
      change(() => { for (const [n, doc] of got) docs[n] = doc; });
      toast(`Editor igual que la web publicada. Pulsa Guardar para quedarte así. Lo que tenías está en Versiones como «${v.name}».`, 'Deshacer', () => travel(undo, redo));
    } catch { go.disabled = false; go.textContent = 'Sí, volver a la publicada'; toast('No se ha podido leer la versión publicada. No se ha cambiado nada.'); }
  }, 'warn');
  go.disabled = true;
  input.oninput = () => { go.disabled = input.value.trim().toUpperCase() !== WORD; };
  d.className = 'versions confirm';
  d.replaceChildren(el('h2', { textContent: '¿Volver a la versión publicada?' }),
    el('p', { textContent: 'El editor quedará igual que la web que está ahora en internet. Perderás de la vista todo lo que hayas cambiado desde la última vez que publicaste.' }),
    el('p', { textContent: 'Por seguridad, antes se guarda una versión llamada «Antes de volver a la publicada» y además puedes pulsar Deshacer. Nada cambia de verdad hasta que pulses Guardar.' }),
    el('label', {}, el('span', { innerHTML: `Para confirmar, escribe <b>${WORD}</b>` }), input),
    el('div', { className: 'btns' }, btn('Cancelar', () => versions(), 'main'), go));
  input.focus();
}
// Versiones: las que guardas tú con nombre (toda la web) y las copias automáticas de cada página
const when = (s) => { const [a, b] = s.split('_'), t = b.split('-'); return new Date(`${a}T${t.slice(0, 3).join(':')}`).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' }); };
async function versions() {
  const name = page, d = $('#dlg');
  let mine, auto;
  try { [mine, auto] = await Promise.all([api('snapshots'), api(`copies/${name}`)]); } catch { return toast('No se han podido leer las versiones.'); }
  const input = el('input', { placeholder: 'Nombre, por ejemplo «Antes de cambiar Design»', maxLength: 80 });
  input.setAttribute('aria-label', 'Nombre de la versión');
  const keep = el('form', { className: 'keep', onsubmit: async (e) => {
    e.preventDefault();
    if (dirty().length) { await save(); if (dirty().length) return; }
    try { const v = await api('snapshots', { method: 'POST', body: JSON.stringify({ name: input.value.trim() || 'Sin nombre' }) }); toast(`Versión «${v.name}» guardada.`); versions(); } catch { toast('No se ha podido guardar la versión.'); }
  } }, input, el('button', { className: 'main', textContent: 'Guardar versión' }));
  // Recuperar carga la versión en el editor; no se aplica hasta que pulsas Guardar, y se puede deshacer
  const load = async (v) => {
    try {
      const got = (await Promise.all(Object.keys(docs).map(async (n) => [n, await api(`snapshots/${v.id}/${n}`).catch(() => null)]))).filter((x) => x[1]);
      d.close(); sel = null;
      change(() => { for (const [n, doc] of got) docs[n] = doc; });
      toast(`Versión «${v.name || when(v.id)}» cargada. Pulsa Guardar para quedarte con ella.`, 'Deshacer', () => travel(undo, redo));
    } catch { toast('No se ha podido abrir esa versión.'); }
  };
  d.className = 'versions';
  d.replaceChildren(el('h2', { textContent: 'Versiones' }),
    el('p', { textContent: 'Guarda una versión de toda la web cuando quieras conservar cómo está. Nada de esto se publica: solo se publica cuando tú lo decides.' }),
    keep,
    el('h3', { textContent: 'Guardadas por ti' }),
    mine.length ? el('ul', {}, ...mine.map((v) => el('li', {}, el('span', {}, el('b', { textContent: v.name || 'Sin nombre' }), el('small', { textContent: when(v.id) })), btn('Recuperar', () => load(v)))))
      : el('p', { textContent: 'Todavía no has guardado ninguna.' }),
    el('details', { className: 'danger' }, el('summary', { textContent: 'Volver a la versión publicada' }),
      el('p', { textContent: 'Deja el editor igual que la web que está ahora en internet y descarta todo lo que hayas cambiado desde la última vez que publicaste. Antes de hacerlo se guarda una versión con cómo lo tienes ahora, por si te arrepientes.' }),
      btn('Volver a la versión publicada…', () => backToPublished(d), 'warn')),
    el('details', {}, el('summary', { textContent: `Copias automáticas de ${PAGES[name].label}` }),
      el('p', { textContent: 'Cómo estaba esta página justo antes de cada vez que guardaste. Al elegir una la ves aquí; solo se aplica si guardas.' }),
      el('ul', {}, ...auto.map((s) => el('li', {}, btn(when(s.replace(/-\d{3}$/, '')), async () => {
        try { const v = await api(`copies/${name}/${s}`); d.close(); sel = null; change(() => { docs[name] = v; }); toast('Copia recuperada. Guarda para aplicarla.'); } catch { toast('No se ha podido abrir esa copia.'); }
      }))))),
    btn('Cerrar', () => d.close()));
  d.showModal(); input.focus();
}
/* ---------- Dibujar ---------- */
function status() {
  const n = dirty();
  $('#save').disabled = !n.length || saving;
  $('#save').textContent = saving ? 'Guardando…' : n.length ? 'Guardar' : 'Guardado';
  $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length;
  for (const b of $('#tabs').children) b.textContent = PAGES[b.value].label + (n.includes(b.value) ? ' •' : '');
}
// Encuadre de la miniatura: focus = posición, zoom = ampliación
const framing = (it) => ({ pos: (it.focus || (PAGES[page].projects ? '50% 25%' : '50% 50%')).split(' ').map(parseFloat), zoom: Math.max(1, +it.zoom || 1) });
function showFrame(img, { pos, zoom }) {
  img.style.objectPosition = img.style.transformOrigin = `${pos[0]}% ${pos[1]}%`;
  img.style.transform = zoom > 1 ? `scale(${zoom})` : '';
}
// Editor de la miniatura: un recuadro sobre la imagen entera marca lo que se ve. Solo guarda números (focus, zoom y shape); el archivo no se toca
const SHAPES = [['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['2:3', 2 / 3], ['9:16', 9 / 16], ['5:4', 5 / 4], ['4:3', 4 / 3], ['3:2', 3 / 2], ['16:9', 16 / 9], ['2:1', 2]];
async function frameDialog(it) {
  const d = $('#dlg'), clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v)), p = PAGES[page].projects && docs[page].projects.find((q) => q.images.includes(it));
  const big = el('img', { src: blobs[it.image]?.url || GH.url(it.image), alt: '', draggable: false });
  try { await big.decode(); } catch { return toast('No se ha podido abrir esa imagen.'); }
  // Medidas en anchos de imagen: la imagen mide 1 x H
  const H = big.naturalHeight / big.naturalWidth, whole = 1 / H, auto = p ? 3 / 4 : whole;
  const near = (a, b) => Math.abs(a - b) < 0.006;
  const most = (s) => Math.min(1, H * s); // ancho del recuadro más grande que cabe con esa proporción
  const now = framing(it);
  let S = +it.shape || auto;
  let mode = !it.shape ? 'auto' : near(S, whole) ? 'whole' : SHAPES.find((x) => near(x[1], S))?.[0] || 'free';
  const r = { w: most(S) / now.zoom };
  r.h = r.w / S; r.x = (now.pos[0] / 100) * (1 - r.w); r.y = (now.pos[1] / 100) * (H - r.h);

  const rect = el('div', { className: 'crop', tabIndex: 0 }, ...['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((k) => { const h = el('i', { className: k }); h.dataset.k = k; return h; }));
  rect.setAttribute('role', 'group'); rect.setAttribute('aria-label', 'Recuadro de la miniatura: flechas para mover, más y menos para ampliar');
  const stage = el('div', { className: 'whole' }, big, rect);
  stage.style.aspectRatio = whole; stage.style.width = `min(100%, 620px, calc(58vh * ${whole}))`;
  const mini = el('img', { src: big.src, alt: '' }), thumb = el('div', { className: 'mini' }, mini);
  const range = el('input', { type: 'range', min: 1, max: 5, step: 0.01, oninput: (e) => zoomTo(+e.target.value) });
  const pickShape = el('select', { onchange: (e) => setMode(e.target.value) }, ...(p ? [] : [new Option('Imagen entera', 'auto')]), ...(p ? [new Option('Imagen entera', 'whole')] : []), ...SHAPES.map(([n]) => new Option(n, n)), new Option('Libre', 'free'));
  // En Design todas comparten proporción (3:4) salvo que se quite el candado de una
  const lockText = el('p'), lockBtn = btn('', () => setMode(mode === 'auto' ? 'free' : 'auto')), lock = el('div', { className: 'lock' }, lockText, lockBtn);
  const shapeRow = el('label', {}, el('span', { textContent: 'Proporción' }), pickShape), tip = el('p');
  const frame = () => ({ zoom: Math.max(1, most(S) / r.w), pos: [[r.x, 1 - r.w], [r.y, H - r.h]].map(([v, room], i) => (room > 0.002 ? clamp((v / room) * 100, 0, 100) : framing({}).pos[i])) });
  const draw = () => {
    r.x = clamp(r.x, 0, 1 - r.w); r.y = clamp(r.y, 0, H - r.h);
    Object.assign(rect.style, { left: `${r.x * 100}%`, top: `${(r.y / H) * 100}%`, width: `${r.w * 100}%`, height: `${(r.h / H) * 100}%` });
    thumb.style.aspectRatio = S; thumb.style.width = `${Math.round(Math.min(240, 250 * S))}px`;
    const f = frame(); showFrame(mini, f); range.value = f.zoom; pickShape.value = mode;
    const locked = p && mode === 'auto';
    rect.classList.toggle('locked', !!locked); lock.hidden = !p; shapeRow.hidden = locked;
    lockText.textContent = locked ? 'Proporción bloqueada: 3:4, como todas.' : 'Proporción desbloqueada: esta miniatura no sigue a las demás.';
    lockBtn.textContent = locked ? 'Desbloquear proporción' : 'Volver a 3:4, como todas';
    tip.textContent = `Mueve el recuadro para elegir qué se ve. Las esquinas cambian el tamaño${locked ? '.' : ' y los lados, la proporción.'}`;
  };
  // Cambia el tamaño sin mover el centro
  const size = (w) => { const cx = r.x + r.w / 2, cy = r.y + r.h / 2; r.w = w; r.h = w / S; r.x = cx - r.w / 2; r.y = cy - r.h / 2; draw(); };
  const zoomTo = (z) => size(most(S) / clamp(z, 1, 5));
  const setMode = (m) => {
    const z = m === 'whole' || (m === 'auto' && !p) ? 1 : frame().zoom;
    mode = m; if (m !== 'free') S = m === 'auto' ? auto : m === 'whole' ? whole : SHAPES.find((x) => x[0] === m)[1];
    size(most(S) / z);
  };
  let drag = null;
  rect.onpointerdown = (e) => { if (e.button) return; rect.setPointerCapture(e.pointerId); drag = { k: e.target.dataset.k || '', x: e.clientX, y: e.clientY, r: { ...r }, u: stage.clientWidth }; };
  rect.onpointerup = rect.onpointercancel = () => { drag = null; };
  rect.onpointermove = (e) => {
    if (!drag) return;
    const { k, r: a, u } = drag, dx = (e.clientX - drag.x) / u, dy = (e.clientY - drag.y) / u;
    if (!k) { r.x = a.x + dx; r.y = a.y + dy; return draw(); }
    let L = a.x, T = a.y, R = a.x + a.w, B = a.y + a.h;
    if (k.includes('w')) L = clamp(L + dx, 0, R - 0.02); if (k.includes('e')) R = clamp(R + dx, L + 0.02, 1);
    if (k.includes('n')) T = clamp(T + dy, 0, B - 0.02); if (k.includes('s')) B = clamp(B + dy, T + 0.02, H);
    if (k.length === 2 && mode !== 'free') { // esquina: conserva la proporción elegida
      const w = clamp(Math.max(R - L, (B - T) * S), most(S) / 5, Math.min(k.includes('w') ? R : 1 - L, (k.includes('n') ? B : H - T) * S)), h = w / S;
      Object.assign(r, { w, h, x: k.includes('w') ? R - w : L, y: k.includes('n') ? B - h : T });
    } else { // lado, o esquina en modo libre: cambia la proporción
      const s = (R - L) / (B - T);
      if (s < 0.3 || s > 4 || R - L < most(s) / 5) return;
      mode = 'free'; S = s; Object.assign(r, { x: L, y: T, w: R - L, h: B - T });
    }
    draw();
  };
  stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomTo(frame().zoom * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  rect.onkeydown = (e) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (k) { r.x += k[0] * 0.015; r.y += k[1] * 0.015; draw(); } else if (e.key === '+') zoomTo(frame().zoom * 1.1); else if (e.key === '-') zoomTo(frame().zoom / 1.1); else return;
    e.preventDefault();
  };
  const start = JSON.stringify([mode, S, r]);
  const done = () => {
    d.close();
    if (JSON.stringify([mode, S, r]) === start) return;
    change(() => {
      const f = frame(), zoom = +f.zoom.toFixed(2);
      it.focus = f.pos.map((v) => `${+v.toFixed(1)}%`).join(' ');
      if (zoom > 1) it.zoom = zoom; else delete it.zoom;
      if (mode === 'auto') delete it.shape; else it.shape = +S.toFixed(3);
    });
  };
  const reset = () => { mode = 'auto'; S = auto; r.w = most(S); r.h = r.w / S; const q = framing({}).pos; r.x = (q[0] / 100) * (1 - r.w); r.y = (q[1] / 100) * (H - r.h); draw(); };
  d.className = 'framing';
  d.replaceChildren(el('h2', { textContent: `Editar miniatura${it.title ? `: ${it.title}` : ''}` }),
    el('p', { className: 'safe', textContent: 'Solo cambias la miniatura. La imagen no se recorta: al abrirla en la web se ve entera.' }),
    el('div', { className: 'two' },
      el('div', { className: 'left' }, el('h3', { textContent: 'Imagen entera' }), stage, tip),
      el('div', { className: 'right' }, el('h3', { textContent: 'Así queda la miniatura' }), el('div', { className: 'hold' }, thumb),
        lock, shapeRow, el('label', {}, el('span', { textContent: 'Ampliar' }), range))),
    el('div', { className: 'btns' }, btn('Aplicar a la miniatura', done, 'main'), btn('Restablecer', reset), btn('Cancelar', () => d.close())));
  draw(); if (!d.open) d.showModal(); rect.focus();
}
// Devuelve miniaturas de Design a la proporción común sin perder su encuadre
const relock = (items) => {
  change(() => { for (const x of items) delete x.shape; });
  toast(items.length === 1 ? 'Miniatura igualada a las demás.' : `${items.length} miniaturas igualadas.`, 'Deshacer', () => travel(undo, redo));
};
const unlocked = () => (PAGES[page].projects ? allItems().filter((x) => x.shape) : []);
function tile(it) {
  let img = imgs.get(it.image);
  if (!img || img.used) img = el('img', { draggable: false, src: src(it.image), alt: '' });
  img.used = true; imgs.set(it.image, img);
  showFrame(img, framing(it));
  img.style.aspectRatio = PAGES[page].intro ? '16 / 9' : PAGES[page].cols ? `1 / ${tall(it)}` : '';
  const t = el('div', { className: `tile${it === sel ? ' sel' : ''}`, tabIndex: 0 }, img, el('div', { className: 'name' }, el('span', { textContent: it.title || 'Sin título' }), it.tags?.length ? el('small', { textContent: it.tags.join(', ') + (it.tagHidden ? ' (no sale con ellas)' : '') }) : null),
    it.more?.length || it.video ? el('div', { className: 'stack', textContent: [it.video && 'Vídeo', it.more?.length && `+${it.more.length}`].filter(Boolean).join(' ') }) : null,
    el('div', { className: 'acts' }, it.more?.length ? act(`Ver lo que hay dentro (${it.more.length})`, 'M5 1h10v10M1 5h10v10H1z', () => { select(it); insideDialog(it); }) : null, act(PAGES[page].intro ? 'Punto de interés' : 'Editar miniatura', 'M5 1v10h10M1 5h10v10', () => { select(it); (PAGES[page].intro ? focusDialog : frameDialog)(it); }),
      isHidden(it) ? act('Mostrar en la página', EYE, () => toggle(it)) : act('Ocultar en la página', EYE + 'M2 14 14 2', () => toggle(it)), act('Borrar', 'M2 4h12M6 4V2h4v2M4 4l1 10h6l1-10', () => remove(it))));
  if (it.shape && PAGES[page].projects) {
    t.style.setProperty('--r', it.shape);
    const b = act('Proporción desbloqueada. Pulsa para igualarla a las demás', 'M3 7h10v7H3zM5 7V5a3 3 0 0 1 5.800-1', () => relock([it]));
    $('span', b).remove(); b.className = 'relock'; t.append(b);
  }
  t.classList.toggle('kin', isKin(it));
  t.setAttribute('aria-label', it.title || 'Sin título');
  t.item = it;
  t.onpointerdown = (e) => { if (e.button === 0 && !e.target.closest('button')) startDrag(e, t); };
  t.ondblclick = (e) => { if (!e.target.closest('button')) (PAGES[page].intro ? focusDialog : frameDialog)(it); };
  t.onkeydown = (e) => {
    if (e.target !== t) return;
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (d && sel === it) { e.preventDefault(); nudge(it, ...d); }
    else if (e.key === 'Enter') select(it);
    else if (e.key === 'Delete') remove(it);
  };
  return t;
}
function select(it) {
  sel = it;
  for (const t of document.querySelectorAll('.tile')) { t.classList.toggle('sel', t.item === it); t.classList.toggle('kin', isKin(t.item)); }
  inspector();
}
function render() {
  sync();
  const P = PAGES[page], gallery = P.cols || P.projects, top = $('#stage').scrollTop;
  zones = [];
  for (const i of imgs.values()) i.used = false;
  for (const b of $('#tabs').children) b.value === page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  $('#view').href = P.path;
  $('#side').hidden = !gallery;
  const canvas = $('#canvas'), zoom = +localStorage.getItem('editor-zoom') || 60;
  canvas.style.width = gallery ? `${zoom}%` : '';
  $('#sub').hidden = !gallery;
  if (gallery) {
    $('#sub').replaceChildren(
      btn('Subir imágenes', () => pick(true, (r) => addImages(r, P.cols ? { k: 0 } : { project: docs[page].projects[0] }, 0)), 'main'),
      P.cols ? btn('Equilibrar columnas', () => change(() => { for (const x of docs[page].items) delete x.col; })) : btn('Nuevo proyecto', () => change(() => docs[page].projects.unshift({ title: 'New project', visible: true, images: [] }))),
      P.projects ? Object.assign(btn('Igualar miniaturas', () => relock(unlocked())), { disabled: !unlocked().length, title: 'Devuelve todas las miniaturas a la misma proporción (3:4)' }) : '',
      P.intro ? btn('Añadir de mis páginas', pickFromSite) : '',
      el('p', { textContent: P.intro ? 'Las diapositivas pasan en este orden, de arriba abajo. Arrastra para cambiarlo.' : 'Arrastra para mover. Para pasarla a otra ventana, llévala a su pestaña de arriba. También puedes soltar aquí archivos de tu ordenador.' }),
      el('label', {}, 'Tamaño', el('input', { type: 'range', min: 25, max: 100, value: zoom, oninput: (e) => { localStorage.setItem('editor-zoom', e.target.value); canvas.style.width = `${e.target.value}%`; } })));
  }
  if (P.intro) $('#sub').append(introSettings());
  if (P.cols) {
    const cols = columns().map((c, k) => { const n = el('div', {}, ...c.map(tile)); zones.push({ node: n, k }); return n; });
    canvas.replaceChildren(el('div', { className: 'cols' }, ...cols));
  } else if (P.projects) canvas.replaceChildren(...docs[page].projects.map(project));
  else canvas.replaceChildren(el('div', { className: 'form' }, ...FORMS[page].map((f) => field(f, docs[page]))));
  if (gallery) { tray(); inspector(); }
  $('#stage').scrollTop = top;
  status();
}
function project(p, i) {
  const grid = el('div', { className: 'grid' }, ...p.images.filter((x) => !isHidden(x)).map(tile));
  zones.push({ node: grid, project: p });
  const L = () => docs[page].projects;
  const shift = (d) => change(() => { L().splice(i, 1); L().splice(i + d, 0, p); });
  const up = btn('Subir', () => shift(-1)), down = btn('Bajar', () => shift(1));
  up.disabled = i === 0; down.disabled = i === L().length - 1;
  const name = el('input', { value: p.title, onchange: (e) => change(() => { p.title = e.target.value; }, true) });
  name.setAttribute('aria-label', 'Nombre del proyecto');
  const del = btn('Borrar', () => { change(() => { L().splice(i, 1); }); toast('Proyecto borrado.', 'Deshacer', () => travel(undo, redo)); }, 'danger');
  del.disabled = L().length === 1;
  const side = el('select', { onchange: (e) => change(() => { if (e.target.value) p.align = e.target.value; else delete p.align; }, true) },
    new Option('Título: alterno', ''), new Option('Título: izquierda', 'left'), new Option('Título: centro', 'center'), new Option('Título: derecha', 'right'));
  side.value = p.align || ''; side.setAttribute('aria-label', 'Posición del título y el logo');
  const cover = p.cover ? el('div', { className: 'cover-note' }, el('img', { src: src(p.cover), alt: '' }),
    el('p', { textContent: 'En la web este proyecto sale como una sola miniatura (esta portada). Al abrirla se ven todas sus imágenes en scroll, en el orden de abajo.' })) : null;
  return el('section', { className: `project${isHidden(p) ? ' off' : ''}` }, el('header', {}, p.logo ? el('img', { src: src(p.logo), alt: 'Logo' }) : null, name, side,
    btn(p.logo ? 'Cambiar logo' : 'Añadir logo', () => pick(false, ([r]) => change(() => { p.logo = r.path; }), true)),
    p.logo ? btn('Quitar logo', () => change(() => { delete p.logo; })) : null,
    btn('Añadir imágenes', () => pick(true, (r) => addImages(r, { project: p }, 1e9))),
    btn(p.cover ? 'Cambiar portada' : 'Una sola miniatura', () => pick(false, ([r]) => change(() => { p.cover = r.path; }))),
    p.cover ? btn('Quitar portada', () => change(() => { delete p.cover; delete p.coverFocus; })) : null, up, down,
    btn(isHidden(p) ? 'Mostrar' : 'Ocultar', () => change(() => { p.visible = isHidden(p); })), del), cover, grid);
}
function tray() {
  const list = allItems().filter(isHidden);
  $('#tray').replaceChildren(el('h2', { textContent: `Ocultas (${list.length})` }),
    el('p', { textContent: 'No salen en la web. Arrastra imágenes aquí para ocultarlas, o de aquí a la página para mostrarlas.' }), el('div', { className: 'list' }, ...list.map(tile)));
}
function inspector() {
  const box = $('#inspector'), it = sel;
  if (!it) return box.replaceChildren(el('h2', { textContent: 'Imagen' }), el('p', { textContent: 'Haz clic en una imagen para cambiar su título u otros datos.' }));
  const text = (key, label) => el('label', {}, el('span', { textContent: label }), el('input', {
    value: it[key] || '',
    onchange: (e) => change(() => {
      it[key] = e.target.value;
      for (const t of document.querySelectorAll('.tile')) if (t.item === it) $('.name span', t).textContent = it.title || 'Sin título';
    }, true),
  }));
  if (PAGES[page].intro) return box.replaceChildren(el('h2', { textContent: 'Diapositiva' }), text('title', 'Título (sale abajo, si están activados)'),
    el('div', { className: 'btns' }, btn('Punto de interés', () => focusDialog(it), 'main'),
      btn(isHidden(it) ? 'Mostrar en la portada' : 'Ocultar en la portada', () => toggle(it)),
      btn('Cambiar imagen', () => pick(false, ([r]) => change(() => { it.image = r.path; delete it.focus; }))),
      btn('Quitar de la portada', () => remove(it), 'danger')),
    el('p', { className: 'hint', textContent: 'La imagen llena la pantalla y se recorta según la forma de cada pantalla. El punto de interés es lo que nunca se corta.' }));
  const parts = [el('h2', { textContent: 'Imagen' }), text('title', 'Título')];
  if (page === 'illustration') parts.push(text('client', 'Cliente o proyecto'));
  const group = PAGES[page].projects ? groupPanel(it) : null;
  parts.push(el('div', { className: 'btns' },
    btn('Editar miniatura', () => frameDialog(it), 'main'),
    btn(isHidden(it) ? 'Mostrar en la página' : 'Ocultar en la página', () => toggle(it)),
    btn('Cambiar imagen', () => pick(false, ([r]) => change(() => { it.image = r.path; delete it.focus; delete it.zoom; delete it.shape; delete it.video; }))),
    btn('Ver grande', () => {
      const d = $('#dlg'), b = blobs[it.image];
      d.className = 'big';
      d.replaceChildren(el('img', { src: b ? URL.createObjectURL(b.full) : GH.url(it.image), alt: it.title || '' }), btn('Cerrar', () => d.close()));
      d.showModal();
    }),
    btn('Borrar', () => remove(it), 'danger')));
  parts.push(el('p', { className: 'hint', textContent: '«Editar miniatura» no recorta la imagen: al abrirla se ve entera.' }));
  parts.push(tagPanel(it));
  if (group) parts.push(group);
  box.replaceChildren(...parts);
}
// Etiquetas: al abrir una imagen salen en scroll las de la misma página que compartan alguna
const isKin = (x) => !!sel?.tags && x !== sel && !x.tagHidden && (x.tags || []).some((t) => sel.tags.includes(t));
function tagPanel(it) {
  const mine = it.tags || [], all = [...new Set(allItems().flatMap((x) => x.tags || []))].sort((a, b) => a.localeCompare(b));
  const set = (next) => { change(() => { if (next.length) it.tags = next; else delete it.tags; }); $('.tags input')?.focus(); };
  const add = (text) => {
    const t = text.trim().replace(/\s+/g, ' '), same = all.find((x) => x.toLowerCase() === t.toLowerCase()) || t;
    if (same && !mine.includes(same)) set([...mine, same]);
  };
  const input = el('input', { placeholder: 'Nueva etiqueta', maxLength: 40 });
  input.setAttribute('aria-label', 'Nueva etiqueta');
  const form = el('form', { onsubmit: (e) => { e.preventDefault(); add(input.value); } }, input, el('button', { textContent: 'Añadir' }));
  const n = allItems().filter(isKin).length;
  // Independiente de ocultar en la página: una imagen puede estar oculta en la página y salir igual con su etiqueta, o al revés
  const join = el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: !it.tagHidden, onchange: (e) => change(() => { if (e.target.checked) delete it.tagHidden; else it.tagHidden = true; }) }), el('span', { textContent: 'Sale con las demás de su etiqueta' }));
  return el('section', { className: 'tags' }, el('h2', { textContent: 'Etiquetas' }),
    el('p', { textContent: !mine.length ? 'Las imágenes con la misma etiqueta se abren juntas, en scroll.' : n ? `Al abrirla ${n === 1 ? 'sale otra imagen' : `salen otras ${n} imágenes`} con la misma etiqueta.` : 'Ninguna otra imagen tiene esta etiqueta todavía.' }),
    el('div', { className: 'chips' }, ...all.map((t) => {
      const on = mine.includes(t), b = btn(on ? `${t} ×` : t, () => (on ? set(mine.filter((x) => x !== t)) : add(t)), on ? 'on' : '');
      b.setAttribute('aria-pressed', on); b.title = on ? 'Quitar de esta imagen' : 'Poner a esta imagen';
      return b;
    })), form, mine.length ? join : null);
}
// Visor de lo que hay dentro de una imagen: verlas grandes, ordenarlas arrastrando y sacarlas con la ×
function insideDialog(it) {
  const d = $('#dlg');
  const home = () => (PAGES[page].projects ? docs[page].projects.find((q) => q.images.includes(it))?.images : docs[page].items);
  const set = (next) => change(() => { if (next.length) it.more = next; else delete it.more; });
  let from = -1;
  const draw = () => {
    const L = it.more || [];
    const move = (i, to) => { if (to < 0 || to >= L.length || to === i) return; const n = [...L]; const [x] = n.splice(i, 1); n.splice(to, 0, x); set(n); draw(); };
    const out = (x) => {
      change(() => {
        it.more = L.filter((y) => y !== x); if (!it.more.length) delete it.more;
        const list = home(); if (list) list.splice(list.indexOf(it) + 1, 0, { ...x, visible: true });
      });
      toast(`«${x.title || 'Imagen'}» ya no está dentro: ahora va suelta, justo después.`, 'Deshacer', () => travel(undo, redo));
      draw();
    };
    const cards = L.map((x, i) => {
      const card = el('li', { className: 'in-card', draggable: true },
        el('img', { src: src(x.image), alt: '', draggable: false }),
        el('span', { className: 'in-num', textContent: i + 2 }),
        el('button', { className: 'in-x', type: 'button', textContent: '×', title: 'Sacar de dentro: vuelve a la página, justo después de esta imagen', ariaLabel: `Sacar «${x.title || 'imagen'}» de dentro`, onclick: () => out(x) }),
        el('input', { value: x.title || '', placeholder: 'Título', ariaLabel: `Título de la imagen ${i + 2}`, onchange: (e) => change(() => { x.title = e.target.value; }, true) }),
        el('div', { className: 'in-move' },
          Object.assign(btn('‹', () => move(i, i - 1)), { disabled: !i, title: 'Mover antes', ariaLabel: 'Mover antes' }),
          Object.assign(btn('›', () => move(i, i + 1)), { disabled: i === L.length - 1, title: 'Mover después', ariaLabel: 'Mover después' })));
      card.ondragstart = (e) => { from = i; card.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); };
      card.ondragend = () => { from = -1; card.classList.remove('drag'); };
      card.ondragover = (e) => { if (from < 0) return; e.preventDefault(); card.classList.add('over'); };
      card.ondragleave = () => card.classList.remove('over');
      card.ondrop = (e) => { e.preventDefault(); card.classList.remove('over'); move(from, i); };
      return card;
    });
    d.className = 'inside-view';
    d.replaceChildren(
      el('div', { className: 'in-head' }, el('img', { src: src(it.image), alt: '' }), el('div', {},
        el('h2', { textContent: `Dentro de «${it.title || 'Sin título'}»` }),
        el('p', { textContent: L.length ? 'En la web salen debajo de esta imagen, en este orden. Arrastra para reordenar; la × las saca de dentro (no se borran: quedan sueltas en la página, justo después).' : 'No hay imágenes dentro. Añade bocetos o variantes: saldrán siempre debajo de esta.' }))),
      L.length ? el('ol', { className: 'in-grid' }, ...cards) : null,
      el('div', { className: 'btns' },
        btn('Añadir dentro', () => pick(true, (r) => { set([...(it.more || []), ...r.map((x) => ({ image: x.path, title: x.title, visible: true }))]); draw(); })),
        btn('Cerrar', () => d.close(), 'main')));
  };
  draw(); if (!d.open) d.showModal();
}
// Imágenes que se abren al entrar en esta portada
function groupPanel(it) {
  const L = it.more || [];
  const set = (next) => change(() => { if (next.length) it.more = next; else delete it.more; });
  const row = (x, i) => {
    const swap = (d) => { const n = [...L]; n.splice(i, 1); n.splice(i + d, 0, x); set(n); };
    const name = el('input', { value: x.title || '', placeholder: 'Título', onchange: (e) => change(() => { x.title = e.target.value; }, true) });
    name.setAttribute('aria-label', `Título de la imagen ${i + 2}`);
    const up = btn('Subir', () => swap(-1)), down = btn('Bajar', () => swap(1));
    up.disabled = !i; down.disabled = i === L.length - 1;
    const out = () => change(() => {
      const p = docs[page].projects.find((q) => q.images.includes(it));
      it.more = L.filter((y) => y !== x); if (!it.more.length) delete it.more;
      p.images.splice(p.images.indexOf(it) + 1, 0, { ...x, visible: true });
    });
    return el('li', {}, el('img', { src: src(x.image), alt: '' }), el('div', {}, name, el('div', { className: 'btns' }, up, down, btn('Sacar', out),
      btn('Borrar', () => { set(L.filter((y) => y !== x)); toast('Imagen borrada.', 'Deshacer', () => travel(undo, redo)); }, 'danger'))));
  };
  return el('section', { className: 'inside' }, el('h2', { textContent: 'Dentro de esta imagen' }),
    el('p', { textContent: L.length ? 'Salen siempre debajo de esta imagen, en este orden.' : 'Añade bocetos u otras imágenes: saldrán siempre debajo de esta.' }),
    el('ul', {}, ...L.map(row)), el('div', { className: 'btns' }, L.length ? btn('Ver y ordenar', () => insideDialog(it), 'main') : null,
      btn('Añadir dentro', () => pick(true, (r) => set([...L, ...r.map((x) => ({ image: x.path, title: x.title, visible: true }))])))));
}

/* ---------- Portada ---------- */
function introSettings() {
  const d = docs.intro, set = (k, v) => change(() => { d[k] = v; }, true);
  const check = (k, label) => el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: d[k] !== false, onchange: (e) => set(k, e.target.checked) }), el('span', { textContent: label }));
  const secs = el('input', { type: 'number', min: 2, max: 30, step: 1, value: +d.seconds || 5, onchange: (e) => set('seconds', Math.min(30, Math.max(2, +e.target.value || 5))) });
  const motion = el('select', { onchange: (e) => set('motion', e.target.value) }, new Option('Fundido', 'fade'), new Option('Fundido con zoom lento', 'zoom'));
  motion.value = d.motion === 'zoom' ? 'zoom' : 'fade';
  return el('div', { className: 'intro-set' },
    check('show', 'Sale al entrar en la web'), check('logo', 'Sale al pulsar el logo'), check('captions', 'Enseñar el título de cada imagen'),
    el('label', {}, 'Segundos por imagen', secs), el('label', {}, 'Paso', motion));
}
// Elegir imágenes que ya están en la web (no se duplican: la portada usa el mismo archivo)
function pickFromSite() {
  const d = $('#dlg'), have = new Set(docs.intro.items.map((x) => x.image)), chosen = new Set();
  const pool = [...docs.illustration.items, ...docs.design.projects.flatMap((p) => p.images), ...docs.sketches.items].filter((x) => x.image && !have.has(x.image) && !x.video);
  const seen = new Set(), list = pool.filter((x) => !seen.has(x.image) && seen.add(x.image));
  const count = el('span');
  const pickBtn = el('button', { className: 'main', type: 'button', textContent: 'Añadir a la portada', disabled: true, onclick: () => {
    change(() => { docs.intro.items.push(...list.filter((x) => chosen.has(x.image)).map((x) => ({ image: x.image, title: x.title || '', focus: '50% 45%', visible: true }))); });
    d.close(); toast(`Añadidas ${chosen.size} imágenes a la portada. Guarda para conservarlas.`);
  } });
  d.className = 'versions picker';
  d.replaceChildren(el('h2', { textContent: 'Añadir de mis páginas' }),
    el('p', { textContent: 'Illustration, Design y Sketches. Toca las que quieras; las apaisadas lucen más a pantalla completa.' }),
    el('div', { className: 'pick-grid' }, ...list.map((x) => {
      const b = el('button', { type: 'button', title: x.title || '' }, el('img', { src: src(x.image), alt: x.title || '', loading: 'lazy' }));
      b.onclick = () => { chosen.has(x.image) ? chosen.delete(x.image) : chosen.add(x.image); b.classList.toggle('on'); count.textContent = chosen.size ? `(${chosen.size})` : ''; pickBtn.disabled = !chosen.size; };
      return b;
    })),
    el('div', { className: 'btns' }, pickBtn, count, btn('Cancelar', () => d.close())));
  d.showModal();
}
// Punto de interés: lo que no se recorta en ninguna pantalla
function focusDialog(it) {
  const d = $('#dlg'), b = blobs[it.image], url = b ? b.url : src(it.image);
  let [x, y] = (it.focus || '50% 50%').split(' ').map(parseFloat);
  const dot = el('i', { className: 'dot' }), big = el('div', { className: 'focus-pic' }, el('img', { src: url, alt: '' }), dot);
  const views = [['Ordenador', '16 / 9'], ['Portátil', '16 / 10'], ['Móvil', '9 / 16']].map(([n, r]) => { const i = el('img', { src: url, alt: '' }); i.style.aspectRatio = r; return [el('figure', {}, i, el('figcaption', { textContent: n })), i]; });
  const paint = () => { dot.style.left = `${x}%`; dot.style.top = `${y}%`; for (const [, i] of views) i.style.objectPosition = `${x}% ${y}%`; };
  const at = (e) => { const r = big.getBoundingClientRect(); x = Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))); y = Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))); paint(); };
  big.onpointerdown = (e) => { big.setPointerCapture(e.pointerId); at(e); big.onpointermove = at; };
  big.onpointerup = () => { big.onpointermove = null; };
  d.className = 'versions focus';
  d.replaceChildren(el('h2', { textContent: 'Punto de interés' }),
    el('p', { textContent: 'Toca la imagen en lo más importante (una cara, por ejemplo). Así se ve en cada pantalla:' }),
    el('div', { className: 'focus-two' }, big, el('div', { className: 'focus-views' }, ...views.map((v) => v[0]))),
    el('div', { className: 'btns' }, btn('Aplicar', () => { d.close(); change(() => { it.focus = `${x}% ${y}%`; }); }, 'main'), btn('Cancelar', () => d.close())));
  paint(); d.showModal();
}

/* ---------- Ventanas del menú ---------- */
// Cada ventana: nombre, mostrar en el menú, cartel «Work in progress», orden; las creadas por ti se pueden borrar
const KINDS = { gallery2: 'Galería en 2 columnas, como Illustration', gallery3: 'Galería en 3 columnas, como Sketches', projects: 'Proyectos, como Design' };
const kindOf = (m) => (m.kind === 'projects' ? KINDS.projects : +m.cols === 2 ? KINDS.gallery2 : KINDS.gallery3);
function windows() {
  const menu = docs.site.menu, keys = Object.keys(menu);
  const move = (k, d) => change(() => { const L = Object.keys(menu), i = L.indexOf(k); L.splice(i, 1); L.splice(i + d, 0, k); docs.site.menu = Object.fromEntries(L.map((x) => [x, menu[x]])); });
  return el('fieldset', { className: 'windows' }, el('legend', { textContent: 'Ventanas del menú' }),
    el('p', { className: 'hint', textContent: 'Ocultar quita la ventana del menú. El cartel «Work in progress» la deja en el menú pero enseña un aviso en lugar de su contenido. Son independientes.' }),
    ...keys.map((k, i) => {
      const m = menu[k], up = btn('Subir', () => move(k, -1)), down = btn('Bajar', () => move(k, 1));
      up.disabled = !i; down.disabled = i === keys.length - 1;
      return el('div', { className: `win${m.visible === false ? ' off' : ''}` },
        el('div', { className: 'win-head' }, el('b', { textContent: m.label || k }), el('small', { textContent: m.kind ? kindOf(m) : 'De serie' })),
        field(['label', 'text', 'Nombre en el menú'], m), field(['visible', 'bool', 'Mostrar en el menú'], m), field(['wip', 'flag', 'Cartel «Work in progress» en lugar del contenido'], m),
        el('div', { className: 'btns' }, up, down, m.kind && !BUILTIN.includes(k) ? btn('Borrar ventana', () => dropWindow(k), 'danger') : null));
    }),
    btn('Nueva ventana', newWindow, 'main'));
}
const ready = async () => { if (dirty().length) await save(); return !dirty().length; };
async function newWindow() {
  const d = $('#dlg'), name = el('input', { placeholder: 'Por ejemplo: Concept Art', maxLength: 60 }), kind = el('select', {}, ...Object.entries(KINDS).map(([v, t]) => new Option(t, v)));
  const wipBox = el('input', { type: 'checkbox', checked: true }), note = el('p', { className: 'hint' });
  kind.value = 'gallery3';
  const ok = async (e) => {
    e.preventDefault();
    const label = name.value.trim(), id = label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    if (!/^[a-z][a-z0-9-]{1,40}$/.test(id)) return (note.textContent = 'Escribe un nombre que empiece por una letra.');
    if (docs.site.menu[id] || BUILTIN.includes(id)) return (note.textContent = 'Ya hay una ventana con ese nombre.');
    if (!(await ready())) return;
    let data;
    try { data = await api(`pages/${id}`, { method: 'POST', body: JSON.stringify({ label, kind: kind.value === 'projects' ? 'projects' : 'gallery' }) }); } catch { return (note.textContent = 'No se ha podido crear (puede que ese nombre esté reservado). Prueba con otro.'); }
    docs[id] = data; saved[id] = JSON.stringify(data);
    docs.site.menu[id] = { label, visible: true, ...(wipBox.checked ? { wip: true } : {}), kind: kind.value === 'projects' ? 'projects' : 'gallery', ...(kind.value === 'gallery2' ? { cols: 2 } : kind.value === 'gallery3' ? { cols: 3 } : {}) };
    undo = []; redo = [];
    d.close(); await save(); page = id; location.hash = id; render();
    toast(`Ventana «${label}» creada. Ya puedes subir imágenes.`);
  };
  d.className = 'versions';
  d.replaceChildren(el('h2', { textContent: 'Nueva ventana' }),
    el('form', { className: 'form', onsubmit: ok },
      el('label', {}, el('span', { textContent: 'Nombre en el menú' }), name),
      el('label', {}, el('span', { textContent: 'Tipo' }), kind),
      el('label', { className: 'check' }, wipBox, el('span', { textContent: 'Empezar con el cartel «Work in progress» (quítalo cuando esté lista)' })),
      note, el('div', { className: 'btns' }, el('button', { className: 'main', textContent: 'Crear ventana' }), btn('Cancelar', () => d.close()))));
  d.showModal(); name.focus();
}
async function dropWindow(k) {
  const d = $('#dlg'), label = docs.site.menu[k].label || k;
  d.className = 'versions';
  d.replaceChildren(el('h2', { textContent: `¿Borrar la ventana «${label}»?` }),
    el('p', { textContent: 'Sale del menú y, cuando publiques, de la web. Sus datos quedan en el historial de GitHub por si hiciera falta recuperarlos.' }),
    el('div', { className: 'btns' }, btn('Borrar ventana', async () => {
      d.close();
      if (!(await ready())) return;
      delete docs.site.menu[k]; delete docs[k]; delete saved[k]; undo = []; redo = [];
      await save();
      try { await api(`pages/${k}`, { method: 'DELETE' }); toast(`Ventana «${label}» borrada.`); } catch { toast('Quitada del menú, pero su carpeta no se ha podido mover a la papelera.'); }
      render();
    }, 'danger'), btn('Cancelar', () => d.close())));
  d.showModal();
}

/* ---------- Formularios de texto ---------- */
function field([key, type, label, opt], obj) {
  const set = (v) => change(() => { obj[key] = v; }, true);
  const wrap = (input, cls = '') => el('label', { className: cls }, el('span', { textContent: label }), input);
  if (type === 'area') return wrap(el('textarea', { value: obj[key] || '', onchange: (e) => set(e.target.value) }));
  if (type === 'lines') return wrap(el('textarea', { value: (obj[key] || []).join('\n'), onchange: (e) => set(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean)) }));
  if (type === 'flag') return wrap(el('input', { type: 'checkbox', checked: obj[key] === true, onchange: (e) => set(e.target.checked || undefined) }), 'check');
  if (type === 'windows') return windows();
  if (type === 'bool') return wrap(el('input', { type: 'checkbox', checked: obj[key] !== false, onchange: (e) => set(e.target.checked) }), 'check');
  if (type === 'img') return el('div', { className: 'pic' }, obj[key] ? el('img', { src: src(obj[key]), alt: '' }) : null,
    btn(obj[key] ? 'Cambiar imagen' : 'Elegir imagen', () => pick(false, ([r]) => change(() => { obj[key] = r.path; }))));
  if (type === 'list') {
    const L = obj[key] || (obj[key] = []);
    const add = btn(`Añadir ${opt.one}`, () => (opt.pick
      ? pick(true, (r) => change(() => { L.push(...r.map((x) => ({ image: x.path, title: '' }))); }))
      : change(() => { const x = opt.make(); open.add(x); L.unshift(x); })));
    return el('fieldset', {}, el('legend', { textContent: label }), ...L.map((x, i) => {
      const shift = (d) => change(() => { L.splice(i, 1); L.splice(i + d, 0, x); });
      const up = btn('Subir', () => shift(-1)), down = btn('Bajar', () => shift(1));
      up.disabled = !i; down.disabled = i === L.length - 1;
      const d = el('details', { open: open.has(x) }, el('summary', { textContent: (x.title || x.role || `${opt.one} ${i + 1}`) + (isHidden(x) ? ' (oculto)' : '') }),
        el('div', {}, ...opt.fields.map((f) => field(f, x)), el('div', { className: 'btns' }, up, down,
          btn('Borrar', () => { change(() => { L.splice(i, 1); }); toast('Borrado.', 'Deshacer', () => travel(undo, redo)); }, 'danger'))));
      d.ontoggle = () => (d.open ? open.add(x) : open.delete(x));
      return d;
    }), add);
  }
  return wrap(el('input', { type, value: obj[key] || '', onchange: (e) => set(e.target.value) }));
}

/* ---------- Arrastrar ---------- */
const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
const away = (a, b, v) => Math.max(a - v, 0, v - b);
function hit(x, y, dragged) {
  if (inside($('#tray').getBoundingClientRect(), x, y)) return { zone: { tray: true } };
  if (!inside($('#stage').getBoundingClientRect(), x, y) || !zones.length) return null;
  const R = zones.map((z) => ({ z, r: z.node.getBoundingClientRect() }));
  const { z, r } = R.reduce((a, b) => (PAGES[page].cols ? away(b.r.left, b.r.right, x) < away(a.r.left, a.r.right, x) : away(b.r.top, b.r.bottom, y) < away(a.r.top, a.r.bottom, y)) ? b : a);
  const T = [...z.node.children].filter((n) => n.item !== dragged).map((n) => n.getBoundingClientRect());
  if (PAGES[page].cols) {
    let at = T.findIndex((t) => t.top + t.height / 2 > y); if (at < 0) at = T.length;
    const ly = T[at] ? T[at].top - 7 : T.length ? T[T.length - 1].bottom + 3 : r.top;
    return { zone: z, at, line: [r.left, ly, r.width, 4] };
  }
  if (!T.length) return { zone: z, at: 0, line: [r.left, r.top, 4, r.height] };
  const row = T.reduce((a, b) => (away(b.top, b.bottom, y) < away(a.top, a.bottom, y) ? b : a)).top;
  const I = T.map((_, i) => i).filter((i) => Math.abs(T[i].top - row) < 5);
  const before = I.find((i) => T[i].left + T[i].width / 2 > x), last = T[I[I.length - 1]];
  return before !== undefined ? { zone: z, at: before, line: [T[before].left - 7, row, 4, T[before].height] } : { zone: z, at: I[I.length - 1] + 1, line: [last.right + 3, row, 4, last.height] };
}
function mark(h) {
  const l = $('#line');
  $('#tray').classList.toggle('over', !!h?.zone.tray);
  l.hidden = !h?.line;
  if (h?.line) ['left', 'top', 'width', 'height'].forEach((k, i) => { l.style[k] = `${h.line[i]}px`; });
}
// Ventanas que reciben imágenes de otra: las galerías y las de proyectos (no la portada)
const takes = (k) => !!(PAGES[k] && !PAGES[k].intro && (PAGES[k].cols || PAGES[k].projects));
const tabAt = (x, y) => [...$('#tabs').children].find((b) => { const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
// Saca la imagen de su ventana de origen
function pull(it, from) {
  if (PAGES[from].cols) docs[from].items = docs[from].items.filter((x) => x !== it);
  else for (const p of docs[from].projects) p.images = p.images.filter((x) => x !== it);
}
// Pone la imagen en otra ventana: al final de la columna más corta o del primer proyecto
function moveTo(it, from, to, zone, at) {
  const back = page;
  pull(it, from);
  page = to;
  if (!PAGES[to].cols) delete it.col;
  if (!zone) {
    if (PAGES[to].cols) { const h = columns().map((c) => c.reduce((s, x) => s + tall(x), 0)); zone = { k: h.indexOf(Math.min(...h)) }; at = 1e9; }
    else { if (!docs[to].projects.length) docs[to].projects.push({ title: 'New project', visible: true, images: [] }); zone = { project: docs[to].projects[0] }; at = 1e9; }
  }
  place([it], zone, at);
  page = back;
}
function startDrag(e0, node) {
  const it = node.item, from = page;
  let ghost, x = e0.clientX, y = e0.clientY, timer, over = null, overSince = 0;
  const tick = () => {
    const s = $('#stage'), r = s.getBoundingClientRect();
    if (x > r.left && x < r.right) s.scrollTop += y < r.top + 90 ? -(r.top + 90 - y) / 4 : y > r.bottom - 90 ? (y - r.bottom + 90) / 4 : 0;
    // Con la imagen quieta sobre la pestaña de otra ventana, esa ventana se abre para soltarla donde quieras
    const b = tabAt(x, y), k = b && takes(b.value) && b.value !== page ? b.value : null;
    if (k !== over) { over = k; overSince = Date.now(); }
    for (const t of $('#tabs').children) t.classList.toggle('drop-to', t.value === over);
    if (over && Date.now() - overSince > 600) { page = over; over = null; location.hash = page; render(); $('#stage').scrollTop = 0; node.classList.add('drag'); }
    mark(page === from ? hit(x, y, it) : hit(x, y));
  };
  const move = (e) => {
    x = e.clientX; y = e.clientY;
    if (!ghost) {
      if (Math.hypot(x - e0.clientX, y - e0.clientY) < 6) return;
      ghost = node.cloneNode(true); ghost.classList.add('ghost'); document.body.append(ghost);
      node.classList.add('drag'); timer = setInterval(tick, 16);
    }
    ghost.style.left = `${x}px`; ghost.style.top = `${y}px`;
    mark(page === from ? hit(x, y, it) : hit(x, y));
  };
  const moved = (to) => toast(`Imagen movida de ${PAGES[from].label} a ${PAGES[to].label}. Guarda para conservarlo.`, 'Deshacer', () => travel(undo, redo));
  const end = (drop) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', esc, true);
    clearInterval(timer); ghost?.remove(); node.classList.remove('drag'); mark(null);
    for (const t of $('#tabs').children) t.classList.remove('drop-to');
    if (!drop) return;
    if (!ghost) return select(it);
    // Soltada sobre la pestaña de otra ventana: va al final de esa ventana y te quedas donde estabas
    const b = tabAt(x, y);
    if (b && b.value !== page && takes(b.value)) {
      const to = b.value;
      if (sel === it) sel = null;
      change(() => moveTo(it, from, to)); return moved(to);
    }
    const h = page === from ? hit(x, y, it) : hit(x, y);
    if (page !== from) { // ya en la otra ventana: va justo donde la sueltas
      if (!h) return toast('No se ha movido: suéltala sobre la página.');
      const to = page;
      change(() => { moveTo(it, from, to, h.zone, h.at); if (h.zone.tray) it.visible = false; });
      select(it); return moved(to);
    }
    if (!h || (h.zone.tray && isHidden(it))) return;
    sel = it; change(() => place([it], h.zone, h.at)); select(it);
  };
  const up = (e) => { x = e.clientX; y = e.clientY; end(true); }, cancel = () => end(false), esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(false); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', esc, true);
}
const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); if (!$('#side').hidden) mark(hit(e.clientX, e.clientY)); } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) mark(null); });
addEventListener('drop', async (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault(); mark(null);
  if ($('#side').hidden) return toast('En esta página, usa los botones de imagen.');
  const h = hit(e.clientX, e.clientY), at = page;
  const r = await prepareAll([...e.dataTransfer.files]);
  if (r.length && h && page === at) addImages(r, h.zone, h.at);
});

/* ---------- Arranque ---------- */
let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  t.replaceChildren(el('span', { textContent: text }), ...(action ? [btn(action, () => { t.hidden = true; fn(); })] : []));
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 7000);
}
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase(), typing = e.target.matches?.('input:not([type=range], [type=checkbox]), textarea');
  if (k === 's') { e.preventDefault(); save(); }
  else if (!typing && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); travel(redo, undo); }
  else if (!typing && k === 'z') { e.preventDefault(); travel(undo, redo); }
});
addEventListener('beforeunload', (e) => { if (dirty().length) e.preventDefault(); });
$('#undo').onclick = () => travel(undo, redo);
$('#redo').onclick = () => travel(redo, undo);
$('#save').onclick = () => save();
// Publicar: guarda lo pendiente y pasa el borrador a la web
$('#publish').onclick = async () => {
  const b = $('#publish');
  if (b.disabled) return;
  if (dirty().length) { await save(); if (dirty().length) return toast('No se ha podido guardar, así que no se ha publicado.'); }
  b.disabled = true; b.textContent = 'Publicando…';
  try {
    const r = await GH.publish();
    if (r.nothing) toast('No hay cambios nuevos: la web publicada ya está al día.');
    else toast('¡Publicado! En uno o dos minutos lo verás en sergiomayo.art (recarga con Ctrl+F5).', 'Ver web', () => window.open('https://sergiomayo.art/', '_blank', 'noopener'));
  } catch (e) { console.error(e); toast(e.status === 401 ? 'Se ha cerrado la sesión de GitHub. Recarga la página y vuelve a entrar.' : 'No se ha podido publicar. Comprueba la conexión y vuelve a intentarlo.'); }
  b.disabled = false; b.textContent = 'Publicar'; unpublished();
};
$('#versions').onclick = versions;
// Ver web: la vista previa del borrador (lo guardado, aunque no esté publicado)
$('#view').onclick = (e) => { e.preventDefault(); if (dirty().length) toast('Lo que no has guardado no sale en la vista previa.'); window.open(GH.preview(PAGES[page].path), '_blank', 'noopener'); };
$('#logout').onclick = () => { if (dirty().length && !confirm('Tienes cambios sin guardar. ¿Salir igualmente?')) return; GH.logout(); location.reload(); };
// Pantalla de entrada: hasta que no entras con GitHub no se carga nada
function gate(msg) {
  return new Promise((ok) => {
    const go = btn('Entrar con GitHub', async () => {
      go.disabled = true; note.textContent = 'Se ha abierto una ventana de GitHub: entra con tu cuenta y autoriza.';
      try { await GH.login(); box.remove(); ok(); } catch (e) { go.disabled = false; note.textContent = e.message === 'popup' ? 'El navegador ha bloqueado la ventana. Permite las ventanas emergentes para sergiomayo.art y vuelve a pulsar.' : 'No se ha podido entrar. Vuelve a intentarlo.'; }
    }, 'main');
    const note = el('p', { className: 'hint', textContent: msg || '' });
    const box = el('div', { className: 'gate' }, el('div', {}, el('img', { src: '/media/favicon.png?v=2', alt: '' }), el('h1', { textContent: 'Editor de la web' }), el('p', { textContent: 'Entra con tu cuenta de GitHub para editar sergiomayo.art.' }), go, note));
    document.body.append(box);
  });
}
(async () => {
  try {
    if (!GH.token) await gate();
    $('#canvas').textContent = 'Abriendo…';
    try { await GH.start(); } catch (e) { if (e.status !== 401 && e.status !== 403) throw e; GH.logout(); await gate(e.status === 403 ? e.message : 'La sesión ha caducado. Vuelve a entrar.'); await GH.start(); }
    const get = (n) => GH.json(`data/${n}.json`);
    thumbs = await get('thumbs');
    await Promise.all(Object.keys(PAGES).map(async (n) => { docs[n] = await get(n); saved[n] = JSON.stringify(docs[n]); }));
    await Promise.all(Object.entries(docs.site.menu || {}).filter(([n, m]) => m.kind && !docs[n]).map(async ([n]) => { try { docs[n] = await get(n); saved[n] = JSON.stringify(docs[n]); } catch {} }));
    sync();
    if (PAGES[location.hash.slice(1)]) page = location.hash.slice(1);
    render(); unpublished();
    // ¿Quedaron cambios sin guardar la última vez (se cerró o se colgó)?
    const old = JSON.parse(localStorage.getItem('editor-draft') || 'null');
    if (old?.docs && Object.entries(old.docs).some(([k, v]) => docs[k] && JSON.stringify(v) !== saved[k])) {
      toast(`Hay cambios sin guardar del ${new Date(old.at).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}. Las imágenes nuevas de entonces no se recuperan.`, 'Recuperarlos', () => { change(() => { for (const [k, v] of Object.entries(old.docs)) if (docs[k]) docs[k] = v; }); toast('Cambios recuperados. Revisa y pulsa Guardar.'); });
    }
  } catch (e) { console.error(e); $('#canvas').textContent = 'No se ha podido abrir el contenido. Comprueba la conexión y recarga la página.'; }
})();
