/* Cuadrados negros que flotan, giran sobre sí mismos y se desvanecen.
   Nacen en las curvas negras de arriba y abajo y en los márgenes, por detrás de las imágenes.
   Al pasar el ratón por una miniatura se desprenden de sus bordes y suben también dentro de ella, sobre el oscurecido.
   site.js lo carga cuando la página ya está lista. Se apaga desde el editor: Ajustes > Partículas. */
(() => {
  const R = (a, b) => a + Math.random() * (b - a);
  const layer = (cls) => { const c = document.createElement('canvas'); c.className = cls; c.setAttribute('aria-hidden', 'true'); return c; };
  const back = layer('dust'), g = back.getContext('2d'), front = layer('dust-in'), f = front.getContext('2d');
  document.body.prepend(back);
  const soft = document.body.classList.contains('paper') ? 0.3 : 0.85; // en las páginas claras, mucho más tenue
  const P = [], Q = []; // P: por detrás de todo; Q: dentro de la miniatura
  let W, H, amount, hot = null, last = 0, lastY = scrollY, owed = 0, owedIn = 0;
  const size = () => { W = back.width = innerWidth; H = back.height = innerHeight; amount = W < 700 ? 16 : 40; };

  const make = (x, y, vx, vy, life, s) => ({ x, y, vx, vy, life, s, t: 0, turn: R(0, 6.3), spin: R(-0.5, 0.5), flip: R(0, 6.3), roll: R(1.2, 3.2), sway: R(0, 6.3), deep: R(0.55, 1) });
  const add = (...a) => P.push(make(...a));

  // Borde de cada curva negra: lee la curva (cuadrática) que site.js dibuja en su SVG
  const curve = (cls) => {
    const box = document.querySelector(`.${cls}`), path = box?.querySelector('path');
    if (!path) return null;
    const n = (path.getAttribute('d') || '').match(/-?\d+(\.\d+)?/g)?.map(Number);
    if (!n || n.length < 7) return null;
    const [l, m, r] = cls === 'wave-top' ? [n[2], n[4], n[6]] : [n[1], n[3], n[5]];
    const b = box.getBoundingClientRect(), t = Math.random(), y = (1 - t) ** 2 * l + 2 * t * (1 - t) * m + t * t * r;
    return { x: b.left + t * b.width, y: b.top + (y / 100) * b.height, depth: b.height * (cls === 'wave-top' ? y : 100 - y) / 100 };
  };
  const float = (t = 0) => {
    const k = Math.random();
    if (k < 0.3) { // de la curva de arriba: se sueltan hacia abajo y se pierden
      const c = curve('wave-top');
      if (c && c.depth > 6) { add(c.x, c.y - R(2, 8), R(-6, 6), R(6, 18), R(3, 6), R(5, 12)); return; }
    } else if (k < 0.65) { // de la curva de abajo: suben
      const c = curve('wave-low');
      if (c && c.y < H && c.depth > 6) { add(c.x, c.y + R(2, 10), R(-5, 5), R(-26, -10), R(5, 9), R(5, 13)); return; }
    }
    const edge = Math.max(26, W * 0.05); // y si no, por los márgenes, que es donde hay hueco
    add(Math.random() < 0.5 ? R(0, edge) : R(W - edge, W), R(H * 0.15, H * 1.05), R(-5, 5), R(-24, -9), R(5, 10), R(5, 13));
    P[P.length - 1].t = t;
  };
  // Del borde de la miniatura hacia fuera
  const shed = (b) => {
    const k = Math.random();
    if (k < 0.5) add(R(b.left, b.right), b.top + 5, R(-8, 8), R(-34, -16), R(1.1, 2.2), R(5, 12));
    else { const left = k < 0.75; add(left ? b.left + 5 : b.right - 5, R(b.top, b.bottom), (left ? -1 : 1) * R(9, 20), R(-26, -8), R(1.1, 2.2), R(5, 12)); }
  };
  // Dentro de la miniatura: suben despacio desde la mitad de abajo
  const rise = (w, h) => Q.push(make(R(0, w), R(h * 0.45, h + 6), R(-4, 4), R(-30, -14), R(1.2, 2.4), R(4, 9)));
  const enter = (tile) => {
    hot = tile; Q.length = 0;
    if (!tile) return front.remove();
    front.width = tile.clientWidth; front.height = tile.clientHeight;
    tile.append(front);
    for (let i = 0; i < 5; i++) { rise(front.width, front.height); Q[i].t = R(0, 1); }
  };

  const draw = (ctx, p, dt, k, alpha) => {
    const a = p.turn + p.spin * p.t, s = p.s * (1 - k * 0.45), turn = Math.cos(p.flip + p.roll * p.t); // turn: vuelta de canto a canto
    ctx.globalAlpha = alpha * Math.min(1, k * 5, (1 - k) * 2);
    ctx.setTransform(Math.cos(a) * turn, Math.sin(a) * turn, -Math.sin(a), Math.cos(a), p.x, p.y);
    ctx.fillRect(-s / 2, -s / 2, s, s);
  };
  const step = (list, dt, dy, ctx, alpha, w, h) => {
    for (let i = list.length; i--;) {
      const p = list[i], k = (p.t += dt) / p.life;
      p.x += (p.vx + Math.sin(p.sway + p.t * 1.3) * 7) * dt; p.y += p.vy * dt - dy * p.deep;
      if (k >= 1 || p.y < -20 || p.y > h + 90 || p.x < -20 || p.x > w + 20) { list[i] = list[list.length - 1]; list.pop(); continue; }
      draw(ctx, p, dt, k, alpha);
    }
  };
  const frame = (now) => {
    requestAnimationFrame(frame); // el navegador lo detiene solo si la pestaña no se ve
    if (now - last < 30) return; // 30 imágenes por segundo bastan
    const dt = Math.min(0.1, (now - last) / 1000), dy = scrollY - lastY;
    last = now; lastY = scrollY;
    if (document.querySelector('dialog[open]')) return;
    if (P.length < amount && Math.random() < 0.35) float();
    if (hot && !hot.isConnected) enter(null);
    if (hot) {
      if (P.length < amount + 30) for (owed += dt * 14; owed > 1; owed--) shed(hot.getBoundingClientRect());
      if (Q.length < 14) for (owedIn += dt * 7; owedIn > 1; owedIn--) rise(front.width, front.height);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = '#000';
    step(P, dt, dy, g, soft, W, H);
    if (hot) {
      f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, front.width, front.height); f.fillStyle = '#000';
      step(Q, dt, 0, f, 0.9, front.width, front.height);
    }
  };
  size(); for (let i = 0; i < amount / 2; i++) float(R(0, 3));
  addEventListener('resize', size);
  if (matchMedia('(hover: hover)').matches) document.addEventListener('pointerover', (e) => {
    const t = e.target.closest?.('.tile') || null;
    if (t !== hot) enter(t);
  }, { passive: true });
  requestAnimationFrame((t) => { last = t; frame(t); });
})();
