// Yürüme: oyuncu yerde bir dairedir; duvarlar ve eşyalar dönük dikdörtgenler ya da dairelerdir.
// Çarpışma bu basit şekillerle çözülür; dokunulan yere yürümek için ızgara üzerinde yol bulunur (A*).
// Koordinatlar dünya XZ düzlemindedir: p = {x, y} burada y, dünya Z'sidir.

export const CELL = 0.15;
const GRID_R = 0.19;    // ızgarada hücreyi kapatan uzaklık (dar aralıklar geçilebilsin)
export const RADIUS = 0.26;
const BUCKET = 2.0;

export class V2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  add(o) { return new V2(this.x + o.x, this.y + o.y); }
  sub(o) { return new V2(this.x - o.x, this.y - o.y); }
  mul(k) { return new V2(this.x * k, this.y * k); }
  len() { return Math.hypot(this.x, this.y); }
  dist(o) { return Math.hypot(this.x - o.x, this.y - o.y); }
  norm() { const l = this.len(); return l > 1e-6 ? this.mul(1 / l) : new V2(0, 0); }
  rot(a) { const c = Math.cos(a), s = Math.sin(a); return new V2(this.x * c - this.y * s, this.x * s + this.y * c); }
  lerp(o, t) { return new V2(this.x + (o.x - this.x) * t, this.y + (o.y - this.y) * t); }
  clone() { return new V2(this.x, this.y); }
}

/** 2B dönüşüm: alan ekseninden dünyaya (eksenler ve köken). */
export class Xform2 {
  constructor(ax, az, o) { this.ax = ax; this.az = az; this.o = o; }
  apply(p) { return new V2(this.o.x + this.ax.x * p.x + this.az.x * p.y, this.o.y + this.ax.y * p.x + this.az.y * p.y); }
  inverse(p) {
    const d = p.sub(this.o);
    const det = this.ax.x * this.az.y - this.az.x * this.ax.y;
    return new V2((d.x * this.az.y - this.az.x * d.y) / det, (this.ax.x * d.y - d.x * this.ax.y) / det);
  }
  static fromObject(obj) {
    // three.js nesnesinin dünya matrisinden XZ dönüşümü
    const e = obj.matrixWorld.elements;
    return new Xform2(new V2(e[0], e[2]), new V2(e[8], e[10]), new V2(e[12], e[14]));
  }
}

export class Nav {
  constructor() {
    this.solids = [];
    this.areas = [];
    this.origin = new V2(-19, -19);
    this.dims = [254, 254];
    this.solid = new Uint8Array(this.dims[0] * this.dims[1]).fill(1);
    this.buckets = new Map();
    this.opened = new Set();
  }

  addBox(c, half, rot, area, wall = false) {
    return this._add({ kind: 'box', c, h: half, rot, area, on: true, wall });
  }

  addCircle(c, r, area) {
    return this._add({ kind: 'circle', c, r, rot: 0, area, on: true, wall: false });
  }

  _add(s) {
    this.solids.push(s);
    const id = this.solids.length - 1;
    const ext = s.kind === 'box' ? s.h.len() : s.r;
    for (let bx = Math.floor((s.c.x - ext - RADIUS) / BUCKET); bx <= Math.floor((s.c.x + ext + RADIUS) / BUCKET); bx++) {
      for (let by = Math.floor((s.c.y - ext - RADIUS) / BUCKET); by <= Math.floor((s.c.y + ext + RADIUS) / BUCKET); by++) {
        const k = bx + ',' + by;
        if (!this.buckets.has(k)) this.buckets.set(k, []);
        this.buckets.get(k).push(id);
      }
    }
    return id;
  }

  setOn(id, on) {
    if (id >= 0 && id < this.solids.length) this.solids[id].on = on;
  }

  /** Bir alan: dünyaya dönüşümü ve alan eksenindeki yürünebilir dikdörtgen {x, y, w, h}. */
  addArea(id, xf, rect) {
    this.areas.push({ id, xf, rect });
  }

  areaAt(p) {
    for (const a of this.areas) {
      const l = a.xf.inverse(p);
      if (l.x >= a.rect.x && l.x <= a.rect.x + a.rect.w && l.y >= a.rect.y && l.y <= a.rect.y + a.rect.h) return a.id;
    }
    return -100;
  }

  _near(p) {
    return this.buckets.get(Math.floor(p.x / BUCKET) + ',' + Math.floor(p.y / BUCKET)) || [];
  }

  /** Şeklin p'ye en yakın noktası; içerideyse en yakın kenara itilmiş nokta. */
  _closest(s, p) {
    if (s.kind === 'circle') {
      const d = p.sub(s.c), l = d.len();
      if (l < 1e-4) return [s.c.add(new V2(s.r, 0)), true];
      return [s.c.add(d.mul(s.r / l)), l < s.r];
    }
    const q = p.sub(s.c).rot(-s.rot);
    const inside = Math.abs(q.x) < s.h.x && Math.abs(q.y) < s.h.y;
    const k = new V2(Math.min(s.h.x, Math.max(-s.h.x, q.x)), Math.min(s.h.y, Math.max(-s.h.y, q.y)));
    if (inside) {
      if (s.h.x - Math.abs(q.x) < s.h.y - Math.abs(q.y)) k.x = s.h.x * (q.x < 0 ? -1 : 1);
      else k.y = s.h.y * (q.y < 0 ? -1 : 1);
    }
    return [s.c.add(k.rot(s.rot)), inside];
  }

  /** Daireyi şekillerin dışına iter (kaydırarak). */
  pushOut(p, r = RADIUS) {
    for (let it = 0; it < 4; it++) {
      let moved = false;
      for (const id of this._near(p)) {
        const s = this.solids[id];
        if (!s.on) continue;
        const [q, inside] = this._closest(s, p);
        const d = p.sub(q), l = d.len();
        if (inside) { p = l > 1e-4 ? q.sub(d.mul(r / l)) : q.add(new V2(r, 0)); moved = true; }
        else if (l < r) { p = q.add(d.mul(r / Math.max(l, 1e-4))); moved = true; }
      }
      if (!moved) break;
    }
    return p;
  }

  blocked(p, r = RADIUS) {
    for (const id of this._near(p)) {
      const s = this.solids[id];
      if (!s.on) continue;
      const [q, inside] = this._closest(s, p);
      if (inside || p.dist(q) < r) return true;
    }
    return false;
  }

  /** a'dan b'ye giden doğru bir duvarı kesiyor mu (görüş hattı; eşyalar sayılmaz). */
  wallBetween(a, b) {
    const n = Math.max(2, Math.floor(a.dist(b) / 0.12));
    for (let i = 1; i < n; i++) {
      const p = a.lerp(b, i / n);
      for (const id of this._near(p)) {
        const s = this.solids[id];
        if (s.on && s.wall && this._closest(s, p)[1]) return true;
      }
    }
    return false;
  }

  _cell(p) { return [Math.floor((p.x - this.origin.x) / CELL), Math.floor((p.y - this.origin.y) / CELL)]; }
  _point(cx, cy) { return new V2(this.origin.x + (cx + 0.5) * CELL, this.origin.y + (cy + 0.5) * CELL); }
  _in(cx, cy) { return cx >= 0 && cy >= 0 && cx < this.dims[0] && cy < this.dims[1]; }
  _isSolid(cx, cy) { return !this._in(cx, cy) || this.solid[cy * this.dims[0] + cx] === 1; }

  /** Alanın hücrelerini ızgarada açar (alan ilk kez kullanılacağı zaman). */
  openArea(id) {
    for (const a of this.areas) {
      if (a.id !== id) continue;
      const r = a.rect;
      const pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => a.xf.apply(new V2(x, y)));
      const lo = new V2(Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y)));
      const hi = new V2(Math.max(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.y)));
      const [x0, y0] = this._cell(lo), [x1, y1] = this._cell(hi);
      for (let x = Math.max(x0, 0); x <= Math.min(x1, this.dims[0] - 1); x++) {
        for (let y = Math.max(y0, 0); y <= Math.min(y1, this.dims[1] - 1); y++) {
          const p = this._point(x, y), l = a.xf.inverse(p);
          if (l.x >= r.x && l.x <= r.x + r.w && l.y >= r.y && l.y <= r.y + r.h) this.solid[y * this.dims[0] + x] = this.blocked(p, GRID_R) ? 1 : 0;
        }
      }
    }
    this.opened.add(id);
  }

  isOpen(id) { return this.opened.has(id); }

  /** Bir bölgedeki hücreleri yeniden hesaplar (kapı açıldığında, eşya yer değiştirdiğinde). */
  refresh(center, radius) {
    const [x0, y0] = this._cell(new V2(center.x - radius, center.y - radius));
    const [x1, y1] = this._cell(new V2(center.x + radius, center.y + radius));
    for (let x = Math.max(x0, 0); x <= Math.min(x1, this.dims[0] - 1); x++) {
      for (let y = Math.max(y0, 0); y <= Math.min(y1, this.dims[1] - 1); y++) {
        const p = this._point(x, y), aid = this.areaAt(p);
        if (aid !== -100 && this.opened.has(aid)) this.solid[y * this.dims[0] + x] = this.blocked(p, GRID_R) ? 1 : 0;
      }
    }
  }

  _freeNear(cx, cy) {
    if (!this._isSolid(cx, cy)) return [cx, cy];
    for (let r = 1; r < 8; r++) {
      let best = null, bd = Infinity;
      for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== r) continue;
        if (!this._isSolid(cx + x, cy + y)) { const d = Math.hypot(x, y); if (d < bd) { bd = d; best = [cx + x, cy + y]; } }
      }
      if (best) return best;
    }
    return null;
  }

  /** A* (8 yön, köşe kesmeden). Hücre listesi ya da null. */
  _astar(a, b) {
    const W = this.dims[0];
    const start = a[1] * W + a[0], goal = b[1] * W + b[0];
    const g = new Map([[start, 0]]), came = new Map();
    const open = new Heap();
    const h = (i) => { const dx = Math.abs((i % W) - b[0]), dy = Math.abs(Math.floor(i / W) - b[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
    open.push(start, h(start));
    const closed = new Set();
    let guard = 0;
    while (open.size && guard++ < 60000) {
      const cur = open.pop();
      if (cur === goal) {
        const out = [cur];
        let c = cur;
        while (came.has(c)) { c = came.get(c); out.push(c); }
        return out.reverse().map((i) => [i % W, Math.floor(i / W)]);
      }
      if (closed.has(cur)) continue;
      closed.add(cur);
      const cx = cur % W, cy = Math.floor(cur / W);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (this._isSolid(nx, ny)) continue;
        if (dx && dy && (this._isSolid(cx + dx, cy) || this._isSolid(cx, cy + dy))) continue;
        const ni = ny * W + nx, ng = g.get(cur) + (dx && dy ? 1.4142 : 1);
        if (ng < (g.has(ni) ? g.get(ni) : Infinity)) { g.set(ni, ng); came.set(ni, cur); open.push(ni, ng + h(ni)); }
      }
    }
    return null;
  }

  /** a'dan b'ye yürüme yolu (V2 listesi). Bulunamazsa boş dizi. */
  path(a, b) {
    const ca = this._freeNear(...this._cell(a)), cb = this._freeNear(...this._cell(b));
    if (!ca || !cb) return [];
    const cells = this._astar(ca, cb);
    if (!cells) return [];
    const pts = [a, ...cells.map(([x, y]) => this._point(x, y))];
    pts.push(this.blocked(b, RADIUS * 0.9) ? this._point(...cb) : b);
    return this._smooth(pts);
  }

  _smooth(pts) {
    if (pts.length <= 2) return pts;
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this._clear(pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }

  _clear(a, b) {
    const n = Math.max(2, Math.floor(a.dist(b) / 0.1));
    for (let k = 1; k < n; k++) if (this.blocked(a.lerp(b, k / n), RADIUS * 0.85)) return false;
    return true;
  }
}

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(v, p) {
    const a = this.a; a.push([p, v]);
    let i = a.length - 1;
    while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; }
  }
  pop() {
    const a = this.a, top = a[0][1], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}
