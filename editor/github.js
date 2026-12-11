// Editor online: lee y guarda la web directamente en GitHub.
// «Guardar» guarda en la rama borrador (no se ve en la web); «Publicar» pasa el borrador a main (la web).
const GH = (() => {
  const OWNER = 'sergiomayoart', REPO = 'sergiomayoart.github.io', DRAFT = 'borrador', LIVE = 'main';
  const LOGIN = 'https://editor-login.sergiomayoart.workers.dev'; // pieza de Cloudflare (Worker) que hace el inicio de sesión con GitHub
  const API = `https://api.github.com/repos/${OWNER}/${REPO}/`;
  let token = localStorage.getItem('gh-token') || '';
  let head = ''; // último guardado del borrador
  const pending = {}; // archivos que acompañan al próximo guardado (ventanas nuevas)

  async function call(path, opt = {}, raw) {
    const r = await fetch(path.startsWith('https:') ? path : API + path, {
      ...opt, cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    if (r.status === 401) { logout(); throw Object.assign(new Error('login'), { status: 401 }); }
    if (!r.ok) throw Object.assign(new Error(`${path}: ${r.status}`), { status: r.status });
    if (r.status === 204) return null;
    return raw ? r.text() : r.json();
  }
  const post = (path, body, method = 'POST') => call(path, { method, body: JSON.stringify(body) });
  const sha = async (branch) => (await call(`git/ref/heads/${branch}`)).object.sha;
  const text = (path, ref) => call(`contents/${path}?ref=${ref || head}`, {}, true);
  const json = async (path, ref) => JSON.parse(await text(path, ref));
  const b64 = (blob) => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = no; f.readAsDataURL(blob); });
  const stamp = (d) => { const p = (n, l = 2) => String(n).padStart(l, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`; };

  // Un guardado = un commit con todos los archivos a la vez. files: { ruta: texto | Blob | null (borrar) }
  async function commit(branch, files, message) {
    const base = await sha(branch), c = await call(`git/commits/${base}`), tree = [];
    for (const [path, v] of Object.entries(files)) {
      if (v === null) tree.push({ path, mode: '100644', type: 'blob', sha: null });
      else if (typeof v === 'string') tree.push({ path, mode: '100644', type: 'blob', content: v });
      else tree.push({ path, mode: '100644', type: 'blob', sha: (await post('git/blobs', { content: await b64(v), encoding: 'base64' })).sha });
    }
    const t = await post('git/trees', { base_tree: c.tree.sha, tree });
    const n = await post('git/commits', { message, tree: t.sha, parents: [base] });
    await post(`git/refs/heads/${branch}`, { sha: n.sha }, 'PATCH');
    if (branch === DRAFT) head = n.sha;
    return n.sha;
  }

  function logout() { token = ''; localStorage.removeItem('gh-token'); }
  // Abre la ventana de GitHub y espera a que devuelva la llave de acceso
  function login() {
    return new Promise((ok, no) => {
      const w = window.open(`${LOGIN}/login`, 'gh-login', 'width=620,height=720');
      if (!w) return no(new Error('popup'));
      const on = (e) => {
        if (e.origin !== new URL(LOGIN).origin || !e.data) return;
        removeEventListener('message', on);
        if (e.data.token) { token = e.data.token; localStorage.setItem('gh-token', token); ok(); } else no(new Error(e.data.error || 'login'));
      };
      addEventListener('message', on);
    });
  }

  // Al entrar: comprueba la cuenta y deja el borrador al día con la web publicada
  async function start() {
    const repo = await call(API.slice(0, -1));
    if (!repo.permissions?.push) throw Object.assign(new Error('Esta cuenta de GitHub no puede editar la web.'), { status: 403 });
    const live = await sha(LIVE);
    let draft;
    try { draft = await sha(DRAFT); } catch (e) {
      if (e.status !== 404) throw e;
      await post('git/refs', { ref: `refs/heads/${DRAFT}`, sha: live }); draft = live;
    }
    if (draft !== live) {
      const cmp = await call(`compare/${DRAFT}...${LIVE}`);
      if (cmp.status === 'ahead') { await post(`git/refs/heads/${DRAFT}`, { sha: live }, 'PATCH'); draft = live; } // se publicó algo desde fuera: el borrador lo recoge
      else if (cmp.status === 'diverged') { const m = await post('merges', { base: DRAFT, head: LIVE, commit_message: 'Borrador al día con la web publicada' }); if (m) draft = m.sha; }
    }
    head = draft;
  }

  return {
    get token() { return token; }, get head() { return head; }, login, logout, start, json, pending,
    // Imagen de la web tal como está en el borrador (también las que aún no están publicadas)
    url: (p) => (/^\/media\//.test(p || '') && head ? `https://raw.githubusercontent.com/${OWNER}/${REPO}/${head}${encodeURI(p)}` : p),
    preview: (path) => { const [p, h] = path.split('#'); return `${p}?borrador=${head}${h ? `#${h}` : ''}`; },
    async save(files, message) {
      const all = { ...pending, ...files };
      for (const k of Object.keys(pending)) delete pending[k];
      return commit(DRAFT, all, message || 'Guardado desde el editor');
    },
    // Cuántos guardados hay sin publicar
    async unpublished() { const c = await call(`compare/${LIVE}...${DRAFT}`); return c.ahead_by || 0; },
    async publish() {
      const live = await sha(LIVE), draft = await sha(DRAFT);
      if (live === draft) return { nothing: true };
      try { await post(`git/refs/heads/${LIVE}`, { sha: draft, force: false }, 'PATCH'); } // lo normal: la web pasa a ser el borrador
      catch (e) { if (e.status !== 422) throw e; await post('merges', { base: LIVE, head: DRAFT, commit_message: 'Publicado desde el editor' }); }
      return { ok: true };
    },
    // Versiones con nombre: etiquetas de git sobre el borrador
    async versions() {
      let refs = [];
      try { refs = await call('git/matching-refs/tags/version-'); } catch {}
      const out = await Promise.all(refs.map(async (r) => {
        const id = r.ref.replace('refs/tags/version-', '');
        if (r.object.type !== 'tag') return { id, name: '', commit: r.object.sha };
        const t = await call(`git/tags/${r.object.sha}`);
        return { id, name: t.message.trim(), commit: t.object.sha };
      }));
      return out.sort((a, b) => (a.id < b.id ? 1 : -1));
    },
    async saveVersion(name) {
      const id = stamp(new Date());
      const t = await post('git/tags', { tag: `version-${id}`, message: name || 'Sin nombre', object: head, type: 'commit', tagger: { name: 'Sergio Mayo', email: 'sergiomayoart@users.noreply.github.com', date: new Date().toISOString() } });
      await post('git/refs', { ref: `refs/tags/version-${id}`, sha: t.sha });
      return { id, name: name || 'Sin nombre' };
    },
    async versionDoc(id, doc) { const v = (await this.versions()).find((x) => x.id === id); return json(`data/${doc}.json`, v.commit); },
    // Copias automáticas: cada guardado anterior de esa página
    async copies(doc) {
      const list = await call(`commits?sha=${DRAFT}&path=data/${doc}.json&per_page=40`);
      return list.slice(1).map((c, i) => ({ id: `${stamp(new Date(c.commit.author.date))}-${String(i).padStart(3, '0')}`, sha: c.sha }));
    },
    copyDoc: (doc, commitSha) => json(`data/${doc}.json`, commitSha),
    // Ventanas nuevas: su carpeta sale de la de Sketches; se guarda junto con lo demás
    async newPage(id, label, kind) {
      try { await text(`${id}/index.html`); throw Object.assign(new Error('exists'), { status: 409 }); } catch (e) { if (e.status !== 404) throw e; }
      const lab = label.slice(0, 60), safe = lab.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      let html = await text('sketches/index.html');
      html = html.replace(/\r?\n<link rel="canonical"[^>]*>|\r?\n<meta property="og:url"[^>]*>/g, '')
        .replace(/<title>[^<]*<\/title>/, `<title>${safe} | Sergio Mayo</title>`)
        .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*/g, `$1${safe} by Sergio Mayo.`)
        .replace(/(<meta property="og:title" content=")[^"]*/, `$1${safe} | Sergio Mayo`)
        .replace('data-page="sketches"', `data-page="${id}"`).replace(/ aria-current="page"/g, '')
        .replace('<h1 class="sr">Sketches</h1>', `<h1 class="sr">${safe}</h1>`);
      const data = kind === 'projects' ? { projects: [{ title: 'New project', visible: true, images: [] }] } : { items: [] };
      pending[`${id}/index.html`] = html;
      pending[`data/${id}.json`] = JSON.stringify(data, null, 2);
      return data;
    },
    // Borrar una ventana: fuera su carpeta y sus datos (siguen en el historial de GitHub)
    async dropPage(id) {
      const files = {};
      for (const p of [`${id}/index.html`, `data/${id}.json`]) { try { await text(p); files[p] = null; } catch {} }
      if (Object.keys(files).length) await commit(DRAFT, files, `Ventana ${id} borrada`);
    },
  };
})();
