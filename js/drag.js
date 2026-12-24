// Hold an item, then move it: changes the order of a list or a grid.
// Items carry data-drag="list|group|id". An item only trades places inside its own group (pinned with pinned).

const HOLD = 350, SLIP = 8, EDGE = 44;

export function sortable(root, drop, done) {
  let wait = 0, d = null, swallow = false, sx = 0, sy = 0;
  const at = (e) => (e.touches ? e.touches[0] || e.changedTouches[0] : e);
  const part = (el, k) => el.dataset.drag.split('|')[k];

  function down(e) {
    clearTimeout(wait);
    if (d) { finish(false); return; }
    swallow = false;
    if ((e.touches && e.touches.length > 1) || (e.button && e.button !== 0)) return;
    const el = e.target.closest('[data-drag]');
    if (!el) return;
    sx = at(e).clientX; sy = at(e).clientY;
    wait = setTimeout(() => lift(el), HOLD);
  }
  function lift(el) {
    if (!el.isConnected) return;
    const box = el.parentNode, items = [...box.children].filter((x) => x.dataset.drag && part(x, 0) === part(el, 0));
    const free = items.map((x, i) => i).filter((i) => part(items[i], 1) === part(el, 1));
    if (free.length < 2) return;
    const rects = items.map((x) => { const r = x.getBoundingClientRect(); return { x: r.left, y: r.top + box.scrollTop, w: r.width, h: r.height }; });
    const grid = rects[1].y === rects[0].y;
    d = { el, box, items, free, rects, grid, gap: grid ? 0 : rects[1].y - rects[0].y - rects[0].h, css: items.map((x) => x.style.cssText), scroll: box.scrollTop, x: sx, y: sy, order: items, raf: 0 };
    swallow = true;
    for (const x of items) if (x !== el) x.style.transition = 'transform 0.15s ease-out';
    el.style.zIndex = '5';
    el.style.borderColor = '#F0C35A';
    el.style.opacity = '0.94';
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.style.boxShadow = [el.style.boxShadow, '0 6px 12px rgba(0, 0, 0, 0.5)'].filter(Boolean).join(', ');
    follow();
    d.raf = requestAnimationFrame(glide);
  }
  // where every item sits for a given order; rows can have different heights
  function places(order) {
    if (d.grid) return d.rects;
    let y = d.rects[0].y;
    return order.map((x) => { const r = d.rects[d.items.indexOf(x)], p = { ...r, y }; y += r.h + d.gap; return p; });
  }
  function follow() {
    const { el, items, rects, free } = d, me = rects[items.indexOf(el)];
    const dx = d.grid ? d.x - sx : 0, dy = d.y - sy + d.box.scrollTop - d.scroll;
    el.style.transform = 'translate(' + dx + 'px, ' + dy + 'px)';
    const cx = me.x + me.w / 2 + dx, cy = me.y + me.h / 2 + dy;
    const far = (i) => Math.hypot(rects[i].x + rects[i].w / 2 - cx, rects[i].y + rects[i].h / 2 - cy);
    const to = free.reduce((a, b) => (far(b) < far(a) ? b : a));
    const group = free.map((i) => items[i]).filter((x) => x !== el);
    group.splice(free.indexOf(to), 0, el);
    d.order = items.map((x, i) => (free.includes(i) ? group[free.indexOf(i)] : x));
    const pos = places(d.order);
    d.order.forEach((x, i) => { const r = rects[items.indexOf(x)]; if (x !== el) x.style.transform = 'translate(' + (pos[i].x - r.x) + 'px, ' + (pos[i].y - r.y) + 'px)'; });
  }
  // near the top or bottom edge the list scrolls by itself
  function glide() {
    if (!d) return;
    const r = d.box.getBoundingClientRect(), was = d.box.scrollTop;
    const by = d.y < r.top + EDGE ? -5 : d.y > r.bottom - EDGE ? 5 : 0;
    const last = d.rects[d.rects.length - 1], end = last.y + last.h - r.bottom + 6;
    if (by && (by < 0 || was < end)) { d.box.scrollTop = was + by; if (d.box.scrollTop !== was) follow(); }
    d.raf = requestAnimationFrame(glide);
  }
  function move(e) {
    const p = at(e);
    if (!d) { if (Math.hypot(p.clientX - sx, p.clientY - sy) > SLIP) clearTimeout(wait); return; }
    e.preventDefault();
    d.x = p.clientX; d.y = p.clientY;
    follow();
  }
  function finish(keep) {
    clearTimeout(wait);
    if (!d) return;
    const { el, items, order, css, raf } = d;
    cancelAnimationFrame(raf);
    items.forEach((x, i) => { x.style.cssText = css[i]; });
    d = null;
    if (keep && order.some((x, i) => x !== items[i])) drop(part(el, 0), order.map((x) => part(x, 2)));
    done();
  }
  const up = (e) => { if (d && e.cancelable) e.preventDefault(); finish(true); };

  root.addEventListener('touchstart', down, { passive: true });
  root.addEventListener('touchmove', move, { passive: false });
  root.addEventListener('touchend', up);
  root.addEventListener('touchcancel', () => finish(false));
  root.addEventListener('mousedown', down);
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
  root.addEventListener('contextmenu', (e) => { if (d) e.preventDefault(); });
  // letting go of a moved item is not a tap
  root.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
  return { busy: () => !!d };
}
