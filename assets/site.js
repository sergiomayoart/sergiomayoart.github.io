// Todo el contenido sale de los archivos /data/*.json, que se editan desde /admin/
const ROOT = new URL('..', document.currentScript.src).href;
const PAGE = document.body.dataset.page;
let thumbs = {};
const $ = (s, el = document) => el.querySelector(s);
const main = $('main');

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.filter((x) => x != null && x !== ''));
  return n;
};
// Vista previa del borrador (desde el editor online): ?borrador=<commit> lee datos e imágenes de ese guardado, sin publicar
const DRAFT = new URLSearchParams(location.search).get('borrador');
const DATA = /^[0-9a-f]{40}$/.test(DRAFT || '') ? `https://raw.githubusercontent.com/sergiomayoart/sergiomayoart.github.io/${DRAFT}/` : ROOT;
if (DATA !== ROOT) {
  // Los enlaces de la web siguen en la vista previa
  addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || a.target || new URL(a.href).origin !== location.origin) return;
    const u = new URL(a.href); u.searchParams.set('borrador', DRAFT); a.href = u.href;
  }, true);
  const note = () => document.body.append(Object.assign(document.createElement('div'), { className: 'draft-note', textContent: 'Vista previa del borrador: así quedará cuando publiques' }));
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', note) : note();
}
const load = async (name) => {
  const r = await fetch(`${DATA}data/${name}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.json();
};
// "/media/x.jpg" -> URL real, funcione la web en la raíz o en una subcarpeta
const url = (p) => (!p ? '' : /^(https?:|mailto:)/i.test(p) ? p : (/^\/?media\//.test(p) ? DATA : ROOT) + encodeURI(p.replace(/^\//, '')));
// Los enlaces a otras webs (redes, cursos…) se abren en una pestaña nueva y el portfolio sigue abierto
const away = (u) => /^https?:/i.test(u) && new URL(u, location.href).origin !== location.origin;
const out = (u) => (away(u) ? ' target="_blank" rel="noopener"' : '');
const shown = (list) => (list || []).filter((x) => x && x.visible !== false);
const slug = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* Markdown básico: párrafos, títulos, listas, negrita, cursiva, enlaces e imágenes */
function md(text) {
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const safe = (u) => (/^(https?:\/\/|mailto:|\/|#)/i.test(u) ? (u[0] === '#' ? u : url(u)) : '#');
  const inline = (s) => esc(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (_, a, u) => `<img loading="lazy" alt="${a}" src="${safe(u)}">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (_, t, u) => `<a href="${safe(u)}"${out(safe(u))}>${t}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])[*_]([^*_]+)[*_](?!\w)/g, '$1<em>$2</em>')
    .replace(/\\([\\*_[\]()#.!&-])/g, '$1')
    .replace(/(?: {2}|\\)?\n/g, '<br>');
  return String(text || '').replace(/\r/g, '').split(/\n{2,}/).filter((b) => b.trim()).map((b) => {
    const h = b.match(/^(#{1,4}) (.+)$/);
    if (h) return `<h3>${inline(h[2])}</h3>`;
    if (/^[-*] /.test(b)) return `<ul>${b.split('\n').map((l) => `<li>${inline(l.replace(/^[-*] /, ''))}</li>`).join('')}</ul>`;
    return `<p>${inline(b.trim())}</p>`;
  }).join('');
}

/* Visor a pantalla completa */
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${d}</svg>`;
const lightbox = (() => {
  let set = [], i = 0, x0 = null;
  const img = el('img'), cap = el('p');
  const btn = (cls, label, d, fn) => el('button', { className: cls, type: 'button', ariaLabel: label, innerHTML: icon(d), onclick: fn });
  const prev = btn('prev', 'Previous image', '<path d="M15 4 7 12l8 8"/>', () => go(-1));
  const next = btn('next', 'Next image', '<path d="m9 4 8 8-8 8"/>', () => go(1));
  const box = el('dialog', { className: 'lb', ariaLabel: 'Image viewer' },
    btn('x', 'Close', '<path d="m5 5 14 14M19 5 5 19"/>', () => box.close()), prev, next, el('figure', {}, img), cap);
  const draw = () => {
    const it = set[i];
    img.src = url(it.image); img.alt = it.title || '';
    cap.replaceChildren(it.title || '', it.client ? el('span', {}, `${it.title ? ' - ' : ''}${it.client}`) : '');
    for (const d of [1, -1]) new Image().src = url(set[(i + d + set.length) % set.length].image);
  };
  const go = (d) => { i = (i + d + set.length) % set.length; draw(); };
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); });
  box.addEventListener('click', (e) => { if (e.target.tagName === 'FIGURE') box.close(); });
  box.addEventListener('touchstart', (e) => { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  });
  box.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
  document.body.append(box);
  return (items, at) => {
    set = items; i = at; prev.hidden = next.hidden = items.length < 2;
    draw(); document.documentElement.style.overflow = 'hidden'; box.showModal();
  };
})();

/* Lectura vertical (Design): el proyecto entero en una columna centrada, empezando por la imagen elegida */
const reader = (() => {
  const list = el('div', { className: 'col' });
  const box = el('dialog', { className: 'lb read' },
    el('button', { className: 'x', type: 'button', ariaLabel: 'Close', innerHTML: icon('<path d="m5 5 14 14M19 5 5 19"/>'), onclick: () => box.close() }), list);
  list.tabIndex = -1;
  box.addEventListener('click', (e) => { if (!e.target.closest('img, video, figcaption, button')) box.close(); });
  box.addEventListener('close', () => { if (box.open) return; document.documentElement.style.overflow = ''; list.replaceChildren(); });
  document.body.append(box);
  // Los vídeos se reproducen solos, sin sonido, mientras están a la vista
  const watch = new IntersectionObserver((list) => { for (const { target: v, isIntersecting: on } of list) on ? v.play().catch(() => {}) : v.pause(); }, { threshold: 0.4 });
  return (items, at, title) => {
    let moved = false; watch.disconnect();
    const figs = items.map((it, i) => {
      const t = thumbs[it.image], img = it.video ? el('video', { controls: true, loop: true, muted: true, playsInline: true, preload: 'none', poster: url(it.image), ariaLabel: it.title || 'Video' })
        : el('img', { alt: it.title || '', decoding: 'async', loading: t && Math.abs(i - at) > 1 ? 'lazy' : 'eager' });
      // Con las medidas conocidas se reserva el hueco; si no, se recoloca al cargar
      if (t) { img.style.aspectRatio = `${t.w} / ${t.h}`; img.style.setProperty('--w', `min(100%, ${t.h > t.w * 2 ? 860 : 1280}px, ${t.w}px)`); img.style.setProperty('--r', t.w / t.h); if (t.h > t.w * 2) img.className = 'strip'; } else img.onload = () => { if (!moved) start(); };
      img.src = url(it.video || it.image);
      if (it.video) watch.observe(img);
      return el('figure', {}, img, it.title ? el('figcaption', {}, it.title) : null);
    });
    const start = () => { list.scrollTop = at ? figs[at].offsetTop - 24 : 0; };
    for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) list.addEventListener(e, () => { moved = true; }, { once: true, passive: true });
    box.ariaLabel = title || 'Images'; list.replaceChildren(...figs);
    document.documentElement.style.overflow = 'hidden'; box.showModal(); list.focus(); start();
  };
})();

/* thumbs.json guarda miniatura y medidas de las imágenes iniciales; las que se suban
   después desde el panel usan el archivo original y se miden al cargar. */
function tile(items, i, { ratio = false, onsize, read, pool = items } = {}) {
  const it = items[i], t = thumbs[it.image];
  // Con etiquetas (tags) se abren en vertical todas las de la página que compartan alguna. Sin ellas, en Design se abre
  // solo esa imagen. Lo que haya dentro de cada imagen (more) sale siempre justo debajo de ella
  // Miniatura única de un proyecto (whole): abre todas sus imágenes, cada una con lo que lleve dentro
  const whole = it.whole?.flatMap((x) => [x, ...shown(x.more)]);
  const inside = whole || (read ? shown(it.more) : []), many = whole ? whole.length : inside.length + 1;
  const open = () => {
    if (whole) return reader(whole, 0, it.client);
    // pool incluye las ocultas en la página: ocultar en la página y ocultar en la etiqueta (tagHidden) son independientes
    const tags = it.tags || [], kin = tags.length ? pool.filter((x) => x === it || (!x.tagHidden && (x.tags || []).some((t) => tags.includes(t)))) : read ? [it] : items;
    if (!read && (!tags.length || kin.length < 2)) return lightbox(items, i);
    const all = kin.flatMap((x) => [x, ...(read ? shown(x.more) : [])]);
    reader(all, all.indexOf(it), it.client);
  };
  const img = el('img', { alt: it.title || '', loading: i < 4 ? 'eager' : 'lazy', decoding: 'async' });
  img.onload = () => {
    img.classList.add('on');
    if (!t && onsize) onsize(img.naturalWidth, img.naturalHeight);
  };
  img.src = url(t ? t.t : it.image);
  const b = el('button', { className: 'tile', type: 'button', ariaLabel: `View ${it.title || 'image'}${inside.length ? `, ${many} images` : ''}`, onclick: open }, img,
    it.video ? el('span', { className: 'stack play', innerHTML: icon('<path d="M7 4v16l13-8z" fill="currentColor"/>') }) : null,
    inside.length ? el('span', { className: 'stack', innerHTML: icon('<path d="M8 4h12v12M4 8h12v12H4z"/>') }, String(many)) : null,
    it.title ? el('span', { className: 'over', ariaHidden: 'true' }, el('b', {}, it.title, it.client ? el('i', {}, ` - ${it.client}`) : null)) : null);
  // Encuadre de la miniatura: focus la desplaza, zoom la amplía y shape es su proporción (ancho / alto). Al abrirla se ve entera
  if (it.focus) img.style.objectPosition = img.style.transformOrigin = it.focus;
  if (it.zoom > 1) img.style.transform = `scale(${it.zoom})`;
  if (ratio && (it.shape || t)) b.style.aspectRatio = it.shape || `${t.w} / ${t.h}`;
  return b;
}

/* Cada imagen va a la columna elegida en el editor (col) o, si no tiene, a la más corta */
function masonry(all, maxCols) {
  const items = shown(all);
  const wrap = el('div', { className: 'masonry' });
  const size = items.map((it) => { const t = thumbs[it.image]; return it.shape ? 1 / it.shape : t ? t.h / t.w : null; });
  let cols = 0, timer;
  const tiles = items.map((_, i) => tile(items, i, {
    ratio: true, pool: all,
    onsize: (w, h) => { if (size[i]) return; size[i] = h / w; tiles[i].style.aspectRatio = `${w} / ${h}`; clearTimeout(timer); timer = setTimeout(() => place(true), 60); },
  }));
  const place = (force) => {
    const n = innerWidth <= 640 ? 1 : Math.min(maxCols, innerWidth <= 1080 ? 2 : maxCols);
    if (n === cols && !force) return;
    cols = n;
    const c = Array.from({ length: n }, () => ({ node: el('div'), h: 0 }));
    tiles.forEach((t, i) => {
      const s = (n === maxCols && c[items[i].col - 1]) || c.reduce((a, b) => (b.h < a.h - 0.001 ? b : a));
      s.node.append(t); s.h += (size[i] || 0.75) + 0.02;
    });
    wrap.replaceChildren(...c.map((x) => x.node));
  };
  place();
  addEventListener('resize', () => place());
  return wrap;
}
const figure = (items, i, opt) => {
  const f = el('figure', {}, tile(items, i, opt), items[i].title ? el('figcaption', {}, items[i].title) : null);
  if (items[i].shape) f.style.setProperty('--r', items[i].shape);
  return f;
};

/* Barra de texto en movimiento (marquee): el texto se repite y cruza la pantalla de derecha a izquierda.
   Se usa como separador de la sección de Thumbnails; el texto se edita desde el panel. */
function marquee(text) {
  const band = el('div', { className: 'marquee', role: 'marquee', ariaLabel: text });
  const track = el('div', { className: 'mq-track', ariaHidden: 'true' });
  const group = el('div', { className: 'mq-group' });
  band.append(track);
  const unit = () => [el('span', { className: 'mq-item' }, text), el('span', { className: 'mq-sep' }, '✶')];
  const build = () => {
    track.replaceChildren(group); group.replaceChildren();
    let guard = 0;
    do { group.append(...unit()); } while (group.scrollWidth < band.clientWidth + 120 && ++guard < 60);
    const w = group.scrollWidth;
    track.append(group.cloneNode(true)); // segunda copia idéntica para un bucle sin saltos
    band.style.setProperty('--dur', `${Math.max(16, Math.round(w / 55))}s`); // velocidad ~constante
  };
  let t; requestAnimationFrame(build);
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(build, 150); });
  return band;
}

// Páginas por proyectos (Design y las ventanas nuevas de ese tipo).
// La línea de cada proyecto lleva su logo o, si no tiene, el título: izquierda, derecha, centro y vuelta a empezar
async function board(name) {
  const projects = shown((await load(name)).projects).map((p) => ({ ...p, all: p.images.map((x) => ({ ...x, client: p.title })) }));
  for (const p of projects) p.items = shown(p.all);
  const pool = projects.flatMap((p) => p.all);
  for (const [n, p] of projects.entries()) {
    const side = ['left', 'right', 'center'].includes(p.align) ? p.align : ['left', 'right', 'center'][n % 3];
    // Con portada (cover) el proyecto entero cabe en una sola miniatura
    const items = p.cover && p.items.length ? [{ image: p.cover, title: p.title, focus: p.coverFocus, client: p.title, whole: p.items }] : p.items;
    main.append(el('section', { className: 'project' },
      el('header', { className: `rule ${side}` }, el('h2', {}, p.logo ? el('img', { src: url(p.logo), alt: p.title }) : p.title)),
      el('div', { className: 'grid' }, ...items.map((_, i) => figure(items, i, { read: true, pool })))));
  }
  if (!projects.length) main.append(el('p', { className: 'note' }, 'Coming soon.'));
}
// Cartel para una ventana que aún no quieres enseñar: sustituye su contenido, el resto de la web sigue igual
function wip(s, label) {
  const text = s.wip_text || 'I am working on this section so I can show you this work very soon. Thank you for your patience!';
  main.append(el('section', { className: 'wip' },
    el('div', { className: 'wip-frame', ariaHidden: 'true', innerHTML: '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect x=".5" y=".5" width="99" height="99" pathLength="100"/></svg>' }),
    el('p', { className: 'wip-kicker' }, label || ''),
    el('h1', {}, s.wip_title || 'Work in progress'),
    el('div', { className: 'prose', innerHTML: md(text) }),
    el('a', { className: 'btn', href: ROOT }, 'See illustration')));
}

/* Portada: diapositivas a pantalla completa, con fundido, sobre la página de inicio.
   Sale al entrar en la web desde fuera y al pulsar el logo (cada cosa se activa en el editor, pestaña Portada).
   Se cierra con «Enter», la rueda, deslizando hacia arriba o con el teclado. */
async function intro(force) {
  if (intro.on) return;
  let d;
  const skip = () => { if (!intro.on) document.documentElement.classList.remove('intro-wait'); };
  try { d = await load('intro'); } catch { return skip(); }
  const items = shown(d.items).filter((x) => x.image);
  const fromOutside = !document.referrer || new URL(document.referrer).origin !== location.origin;
  if (!items.length || !(force ? d.logo !== false : d.show !== false && fromOutside)) return skip();
  intro.on = true;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, ms = Math.max(2, +d.seconds || 5) * 1000;
  const slides = items.map((x) => {
    const img = el('img', { alt: x.title || '', decoding: 'async' });
    img.style.objectPosition = x.focus || '50% 50%';
    return el('figure', { className: 'slide' }, img, d.captions !== false && x.title ? el('figcaption', {}, x.title) : null);
  });
  const fill = (i) => { const img = $('img', slides[i]); if (!img.src) img.src = url(items[i].image); return img; };
  const bars = items.map(() => el('i'));
  const box = el('section', { className: `intro${d.motion === 'zoom' && !still ? ' zoom' : ''}`, ariaLabel: 'Featured work' },
    ...slides,
    items.length > 1 ? el('div', { className: 'bars', ariaHidden: 'true' }, ...bars) : null,
    el('button', { className: 'enter', type: 'button', ariaLabel: 'Enter the portfolio', innerHTML: '<span>Enter</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' }));
  box.style.setProperty('--t', `${ms}ms`);
  document.body.append(box); document.documentElement.classList.add('intro-open');
  let i = -1, timer = 0;
  const show = (n) => {
    const prev = i; i = (n + items.length) % items.length;
    const img = fill(i);
    const go = () => {
      slides.forEach((s, k) => s.classList.toggle('on', k === i));
      bars.forEach((b, k) => { b.className = k < i ? 'done' : k === i ? 'run' : ''; });
      if (items.length > 1) { fill((i + 1) % items.length); clearTimeout(timer); timer = setTimeout(() => show(i + 1), ms); }
    };
    img.complete && img.naturalWidth ? go() : (img.onload = img.onerror = go);
  };
  const close = () => {
    if (!intro.on) return;
    intro.on = false; clearTimeout(timer);
    box.classList.add('out'); document.documentElement.classList.remove('intro-open');
    removeEventListener('wheel', wheel); removeEventListener('keydown', key);
    setTimeout(() => box.remove(), 700);
  };
  const wheel = (e) => { if (e.deltaY > 0) close(); };
  const key = (e) => { if (['Escape', 'Enter', ' ', 'ArrowDown', 'PageDown'].includes(e.key)) { e.preventDefault(); close(); } };
  let y0 = null;
  box.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', (e) => { if (y0 != null && y0 - e.changedTouches[0].clientY > 40) close(); y0 = null; });
  $('.enter', box).onclick = close;
  addEventListener('wheel', wheel, { passive: true }); addEventListener('keydown', key);
  // El fondo negro sale ya; cada imagen entra con fundido cuando ha cargado
  requestAnimationFrame(() => { box.classList.add('in'); document.documentElement.classList.remove('intro-wait'); });
  show(0);
}

const pages = {
  async illustration() {
    const d = await load('illustration');
    main.append(masonry(d.items, 2));
    // Al final: sección Thumbnails (se llena desde el panel; vacía muestra "Coming soon")
    const extra = shown(d.thumbnails);
    const sec = el('section', { className: 'thumbs', id: 'thumbnails' },
      marquee(d.thumbnails_marquee || d.thumbnails_title || 'Thumbnails'),
      el('h2', { className: 'sr-only' }, d.thumbnails_title || 'Thumbnails'),
      el('p', { className: 'thumbs-note' }, d.thumbnails_note || 'The ones that made it to the final and the ones that did not'),
      extra.length ? masonry(d.thumbnails, 4) : el('p', { className: 'note' }, 'Coming soon.'));
    main.append(sec);
    // Botón flotante que baja hasta los thumbnails y se esconde al llegar
    const fab = el('a', { className: 'thumbs-fab', href: '#thumbnails', ariaLabel: 'Go to thumbnails', innerHTML: '<svg class="thumbs-word" viewBox="0 0 160 52" aria-hidden="true"><defs><path id="tp" d="M8 40Q80 20 152 40"/></defs><text text-anchor="middle"><textPath href="#tp" startOffset="50%">Thumbnails</textPath></text></svg><span class="scrawl" aria-hidden="true"></span>' });
    fab.addEventListener('click', (e) => { e.preventDefault(); sec.scrollIntoView({ behavior: 'smooth' }); });
    document.body.append(fab);
    new IntersectionObserver((es) => { for (const e of es) fab.classList.toggle('gone', e.isIntersecting); }, { threshold: .12 }).observe(sec);
  },
  async sketches() { main.append(masonry((await load('sketches')).items, 3)); },
  async design() { await board('design'); },
  async blog() {
    const posts = shown((await load('blog')).posts).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (!posts.length) main.append(el('p', { className: 'note' }, 'New posts coming soon.'));
    for (const p of posts) {
      const id = slug(p.title), imgs = p.images || [];
      const d = p.date ? new Date(`${String(p.date).slice(0, 10)}T12:00:00`) : null;
      main.append(el('article', { className: 'post', id },
        d ? el('time', { dateTime: String(p.date).slice(0, 10) }, d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })) : null,
        el('h2', {}, el('a', { href: `#${id}` }, p.title)),
        el('div', { className: 'prose', innerHTML: md(p.body) }),
        imgs.length ? el('div', { className: 'shots' }, ...imgs.map((_, i) => figure(imgs, i, { ratio: true }))) : null));
    }
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  },
  async about() {
    // Presentación con foto enmarcada a la izquierda; debajo, clientes y trayectoria en dos columnas
    const [a, s] = await Promise.all([load('about'), load('site').catch(() => ({}))]);
    const jobs = a.experience || [], clients = a.clients || [];
    main.append(el('div', { className: 'bio' },
      el('section', { className: 'bio-hero' },
        a.portrait ? el('figure', { className: 'bio-photo' }, el('img', { src: url(a.portrait), alt: a.portrait_alt || 'Sergio Mayo' })) : null,
        el('div', { className: 'bio-text' },
          el('p', { className: 'bio-kicker' }, 'About'),
          el('h1', {}, a.greeting),
          el('div', { className: 'prose', innerHTML: md(a.body) }),
          s.email ? el('a', { className: 'btn', href: `mailto:${s.email}` }, 'Start a project') : null)),
      clients.length || jobs.length ? el('div', { className: 'bio-more' },
        clients.length ? el('section', {}, el('h2', { className: 'bio-label' }, a.clients_title || 'Clients'),
          el('ul', { className: 'bio-clients' }, ...clients.map((c) => el('li', {}, c)))) : null,
        jobs.length ? el('section', {}, el('h2', { className: 'bio-label' }, a.experience_title || 'Experience'),
          el('ol', { className: 'bio-path' }, ...jobs.map((j) => el('li', {}, el('span', { className: 'bio-dates' }, j.dates || ''), el('div', {}, el('b', {}, j.role), el('span', {}, j.company || '')))))) : null) : null));
  },
  async class() {
    const c = await load('class');
    main.append(el('h1', { className: 'page-title' }, c.title));
    const cards = shown(c.items);
    main.append(cards.length ? el('div', { className: 'cards' }, ...cards.map((x) => el('article', { className: 'card' },
      el('div', { className: 'pic' }, x.image ? el('img', { src: url(x.image), alt: '' }) : null),
      el('h2', {}, x.title), el('div', { innerHTML: md(x.text) }),
      x.info ? el('p', { className: 'info' }, x.info) : null,
      x.link ? el('a', { className: 'btn', href: url(x.link), ...(away(url(x.link)) ? { target: '_blank', rel: 'noopener' } : {}) }, x.button || 'More info') : null)))
      : el('p', { className: 'note' }, 'Coming soon.'));
  },
};

/* Cabecera y pie */
const ICONS = {
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.2" cy="6.8" r=".8" fill="currentColor"/>',
  artstation: '<path d="m3 16 2.2 3.8h11.3L14.300 16ZM9.500 4h4.300l7.400 12.800-2.200 3.600ZM8.600 6 4.700 12.800h7.800Z"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7.500 10.500V17M7.500 7v.2M11.500 17v-6.500m0 2.800c0-3.700 5-3.700 5 0V17"/>',
  email: '<rect x="3" y="5" width="18" height="14"/><path d="m3 6 9 7 9-7"/>',
};
function chrome(s) {
  if (s.accent) document.documentElement.style.setProperty('--brand', s.accent);
  // El menú sale de Ajustes, en su orden, con las ventanas nuevas incluidas (el del HTML solo queda para quien no tenga JavaScript)
  if (s.menu) $('.nav').replaceChildren(...Object.entries(s.menu).map(([k, m]) => {
    const a = el('a', { href: ROOT + (k === 'illustration' ? '' : `${k}/`) }, m.label || k);
    a.dataset.id = k; a.hidden = m.visible === false;
    if (k === PAGE) a.setAttribute('aria-current', 'page');
    return a;
  }));
  const links = [['instagram', 'Instagram', s.instagram], ['artstation', 'ArtStation', s.artstation], ['linkedin', 'LinkedIn', s.linkedin], ['email', 'Email', s.email && `mailto:${s.email}`]];
  $('.social').replaceChildren(...links.filter((l) => l[2]).map(([k, label, href]) => el('a', { href, className: k === 'artstation' || k === 'linkedin' ? 'extra' : '', ariaLabel: label, title: label, innerHTML: icon(ICONS[k]), ...(away(href) ? { target: '_blank', rel: 'noopener' } : {}) })));
  const star = () => el('span', { className: 'star', ariaHidden: 'true' }, '✶');
  $('.foot').replaceChildren(star(), `© ${new Date().getFullYear()} ${s.name}. ${s.footer || ''}`, star(), el('a', { href: `mailto:${s.email}` }, s.email), star(),
    el('span', { className: 'foot-links' }, ...links.slice(0, 3).filter((l) => l[2]).map(([, label, href]) => el('a', { href, ...(away(href) ? { target: '_blank', rel: 'noopener' } : {}) }, label))));
}

/* Curvas negras de arriba y abajo: se inclinan con el ratón y ondulan con el scroll.
   La de arriba cuelga de la cabecera y se recoge al bajar; la de abajo sube al llegar al final. */
(() => {
  const head = $('.head'), foot = $('.foot');
  let mouse = 0, lastY = scrollY, run = false, t0 = 0;
  const make = (cls, rest, shape, level, goal) => {
    const box = el('div', { className: `wave ${cls}`, ariaHidden: 'true', innerHTML: '<svg viewBox="0 0 1000 100" preserveAspectRatio="none"><path/></svg>' });
    return {
      box, rest, goal,
      pts: [0, 1, 2].map(() => ({ y: rest, v: 0 })), // izquierda, centro y derecha, cada uno con su muelle
      level: () => Math.max(0, Math.min(1, level(box))),
      draw: (p) => $('path', box).setAttribute('d', shape(...p.map((n) => n.toFixed(2)))),
    };
  };
  const top = make('wave-top', 0, (l, m, r) => `M0 -1V${l}Q500 ${m} 1000 ${r}V-1Z`,
    () => 1 - scrollY / 260,
    (up, b) => [up * (14 - mouse * 46), up * (18 + b + Math.abs(mouse) * 8), up * (86 + mouse * 28)]);
  const low = make('wave-low', 99, (l, m, r) => `M0 ${l}Q500 ${m} 1000 ${r}V101H0Z`,
    (box) => (innerHeight - box.getBoundingClientRect().top) / (box.offsetHeight + foot.offsetHeight),
    (up, b) => [99 - up * (88 + mouse * 34), 99 - up * (14 - b + Math.abs(mouse) * 8), 99 - up * (14 + mouse * 50)]);
  const all = [top, low];
  foot.before(low.box);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    head.after(top.box);
    for (const w of all) w.draw(w.goal(1, 0));
    return;
  }
  head.append(top.box);
  const live = (w) => w.level() > 0 || w.pts.some((p) => Math.abs(p.y - w.rest) > 0.3 || Math.abs(p.v) > 0.05);
  const step = (t) => {
    const dt = Math.max(0, Math.min(2, (t - t0) / 16.7)), on = all.filter(live);
    t0 = t;
    for (const w of on) {
      const goal = w.goal(w.level(), Math.sin(t / 1700) * 3);
      w.pts.forEach((p, i) => {
        p.v = (p.v + (goal[i] - p.y) * 0.02 * dt) * 0.88 ** dt;
        p.y = Math.max(i === 1 ? -30 : 0, Math.min(i === 1 ? 130 : 100, p.y + p.v * dt));
      });
      w.draw(w.pts.map((p) => p.y));
    }
    if (on.length) requestAnimationFrame(step); else run = false;
  };
  const wake = () => { if (!run && all.some(live)) { run = true; t0 = performance.now(); requestAnimationFrame(step); } };
  addEventListener('pointermove', (e) => { mouse = e.clientX / innerWidth - 0.5; wake(); }, { passive: true });
  addEventListener('scroll', () => {
    const push = Math.max(-5, Math.min(5, (scrollY - lastY) * 0.06));
    for (const w of all) if (w.level() > 0) w.pts[1].v += push;
    lastY = scrollY; wake();
  }, { passive: true });
  addEventListener('resize', wake);
  wake();
})();

/* Aparición de las miniaturas al entrar en pantalla (reveal al hacer scroll) y pista de "scroll" */
(() => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('reveal-on');
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -6% 0px', threshold: .06 });
    const watch = (n) => { if (n.nodeType !== 1) return; if (n.classList.contains('tile')) io.observe(n); n.querySelectorAll('.tile').forEach((t) => io.observe(t)); };
    new MutationObserver((ms) => { for (const m of ms) m.addedNodes.forEach(watch); }).observe(main, { childList: true, subtree: true });
    watch(main);
  }
})();

// Estadísticas de visitas (Cloudflare Web Analytics, sin cookies). Solo en la web publicada, no en vistas previas
if (location.hostname === 'sergiomayo.art' && DATA === ROOT) {
  document.head.append(el('script', { defer: true, src: 'https://static.cloudflareinsights.com/beacon.min.js', 'data-cf-beacon': '{"token": "56123da549c7427c9908be82b6e12427"}' }));
}
// Protección de las imágenes: sin menú de «Guardar imagen», sin arrastrarlas y sin Ctrl+S
const guarded = (t) => t?.closest?.('img, video, .tile, .lb, .intro, .arch');
addEventListener('contextmenu', (e) => { if (guarded(e.target)) e.preventDefault(); });
addEventListener('dragstart', (e) => { if (guarded(e.target)) e.preventDefault(); });
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') e.preventDefault(); });

const burger = $('.burger'), nav = $('.nav');
burger.onclick = () => burger.setAttribute('aria-expanded', nav.classList.toggle('open'));

(async () => {
  // La portada se pide antes que nada; mientras decide, la página espera tapada para que no se vea un instante debajo
  if (PAGE === 'illustration' && (location.hash === '#intro' || !document.referrer || new URL(document.referrer).origin !== location.origin)) {
    document.documentElement.classList.add('intro-wait');
    setTimeout(() => document.documentElement.classList.remove('intro-wait'), 2500);
  }
  const [site, th] = await Promise.all([load('site').catch(() => ({})), load('thumbs').catch(() => ({}))]);
  thumbs = th;
  try { chrome(site); } catch (e) { console.error(e); }
  const m = site.menu?.[PAGE];
  // El logo abre la portada: en la página de inicio sin recargar, desde las demás volviendo a ella
  const logo = $('.logo'), home = PAGE === 'illustration';
  if (logo) logo.href = `${ROOT}#intro`;
  if (home) {
    const wanted = location.hash === '#intro';
    if (wanted) history.replaceState(null, '', location.pathname + location.search);
    intro(wanted);
    logo?.addEventListener('click', (e) => { e.preventDefault(); scrollTo(0, 0); intro(true); });
  }
  try {
    if (m?.wip) wip(site, m.label);
    else if (pages[PAGE]) await pages[PAGE]();
    else if (m?.kind === 'projects') await board(PAGE);
    else if (m?.kind) main.append(masonry((await load(PAGE)).items, +m.cols || 3));
  } catch (e) {
    console.error(e);
    main.append(el('p', { className: 'note' }, 'This page could not be loaded. Please refresh.'));
  }
  // Partículas: un detalle que no compite con la carga ni sale si el visitante pide menos movimiento o ahorro de datos
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  if (calm || site.dust === false) return;
  const dust = () => (window.requestIdleCallback || setTimeout)(() => document.body.append(el('script', { src: `${ROOT}assets/dust.js` })));
  document.readyState === 'complete' ? dust() : addEventListener('load', dust, { once: true });
})();
