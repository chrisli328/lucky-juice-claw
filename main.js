// Lucky Juice Claw: view, input, save, offline. Rules live in core.js.
// Test params: ?manual=1 (GAME.tick(ms) drives time), ?seed=N (fixed rolls), ?fresh=1 (start over once: the flag is removed from the address and the new game is saved).
// Round 8 layout: top bar, harvest
// bar, round field with 3 rings, flat wide claw box with the juicer at its right, the seed bag, then Auto / GRAB / x2 and four
// tabs (Saw, Claw, Seeds, Orchard). Panels are bottom sheets; nothing pops up in the middle of the screen.
(() => {
  'use strict';
  const L = window.LJCore;
  const params = new URLSearchParams(location.search);
  const MANUAL = params.get('manual') === '1';
  const FRESH = params.get('fresh') === '1';
  const SEED = +params.get('seed') || (Date.now() % 1e9) | 0;
  const SAVE_KEY = 'lucky-juice-claw-v2';
  const $ = (id) => document.getElementById(id);
  const app = $('app'), cv = $('cv'), ctx = cv.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 0, 0);

  // ---------- layout (app px) ----------
  const C = { x: 195, y: 250 }, FIELD_D = 356, HUB_R = 24;          // field.png: soil out to 0.897 of its half width
  const RING_R = [[24, 68], [68, 114], [114, 160]], TREE_AT = [46, 91, 137], TREE_W = [38, 38, 40];
  const BA = { x: 4, y: 410, w: 294 }; BA.s = BA.w / 820;            // box.png 820 x 492: rows 108 to 370 are the inside, stretched
  const BOX = { x: 17, y: 449, w: 267, h: 140 };
  const CHUTE = { x: C.x, top: 407, exit: BOX.y };                  // round 8b: hangs from the bottom of the field, as in the concept art (was the box centre, x 151)
  const JU = { x: 294, y: 500, w: 92 }; JU.k = JU.w / 152; JU.h = 157 * JU.k; // juicer.png 152 x 157, belt on its left
  const BELT = { x0: JU.x + 6, x1: JU.x + 66 * JU.k, y: JU.y + 92 * JU.k };
  const PLATE = { x: 20, y: 431, w: 74, h: 18 };                    // "Claw Lv" plate on the box frame
  const BAG_Y = 638;
  const GEO = { box: { w: BOX.w, h: BOX.h }, chuteX: Math.round(CHUTE.x - BOX.x), juicerX: BOX.w - 16, clawRestY: 16 };
  const SP_EN = { orange: 'Orange', apple: 'Apple', lemon: 'Lemon', strawberry: 'Strawberry', grape: 'Grape', cherry: 'Cherry', golden: 'Golden Tree' };
  const RAR_EN = ['White', 'Blue', 'Purple', 'Gold'];
  const RAR_COL = ['#ffffff', '#7fc4ff', '#d68cff', '#ffd84a'];
  const RAR_BG = ['#8f8f8f', '#2f7ad8', '#9a4ad6', '#d08a10'];
  const RING_NM = ['inner', 'middle', 'outer'];

  const ASSETS = ['grass', 'field', 'box_frame', 'chute', 'juicer', 't_orange', 't_apple', 't_lemon', 't_strawberry', 't_grape', 't_cherry', 't_golden', 'sprout',
    'r_orange', 'r_apple', 'r_lemon', 'r_strawberry', 'r_grape', 'r_cherry', 'r_golden',
    'f_orange', 'f_apple', 'f_lemon', 'f_strawberry', 'f_grape', 'f_cherry', 'f_gold', 'cap_0', 'cap_1', 'cap_2', 'cap_3',
    'j_orange', 'j_apple', 'j_lemon', 'j_strawberry', 'j_grape', 'j_cherry', 'j_gold', 'coin', 'seed',
    'claw_open', 'claw_closed', 'rod', 'hub', 'arm', 'saw', 'splash', 'lock', 'arrow_up', 'star'];
  const IMG = {};
  function loadAll() {
    return Promise.all(ASSETS.map((n) => new Promise((res) => {
      const im = new Image(); im.onload = res;
      im.onerror = () => { console.error('missing asset ' + n); res(); };
      im.src = 'assets/' + n + (n === 'grass' ? '.jpg' : '.png'); IMG[n] = im;
    })));
  }

  // ---------- helpers ----------
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function fmt(n) {
    n = Math.floor(n); if (n < 1000) return '' + n;
    const u = ['K', 'M', 'B', 'T']; let i = -1;
    while (n >= 1000 && i < 3) { n /= 1000; i++; }
    // round down, never up (round 5: the pill read "5K" at 4,960 coins and the 5K plot would not buy)
    return (n >= 100 ? Math.floor(n) : (Math.floor(n * 10) / 10).toFixed(1).replace(/\.0$/, '')) + u[i];
  }
  const fmtRate = (r) => (r < 10 ? r.toFixed(1) : fmt(r));
  const fmtX = (m) => (Math.round(m * 10) / 10).toFixed(1).replace(/\.0$/, '');
  const clock = (s) => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const pct1 = (v) => (Math.round(v * 1000) / 10) + '%';
  function draw(n, x, y, w, h) { const im = IMG[n]; if (im && im.naturalWidth) ctx.drawImage(im, x - w / 2, y - h / 2, w, h); }
  function drawW(n, x, y, w) { const im = IMG[n]; if (!im || !im.naturalWidth) return 0; const h = w * im.naturalHeight / im.naturalWidth; ctx.drawImage(im, x - w / 2, y - h / 2, w, h); return h; }
  function aspect(n) { const im = IMG[n]; return im && im.naturalWidth ? im.naturalHeight / im.naturalWidth : 1; }
  function text(s, x, y, size, fill, align) {
    ctx.font = `800 ${size}px ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif`;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.5, size / 4); ctx.strokeStyle = '#2a1608'; ctx.strokeText(s, x, y);
    ctx.fillStyle = fill || '#fff'; ctx.fillText(s, x, y);
  }
  function rrect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  const CAP_GLOW = ['255,255,255', '90,170,255', '190,110,255', '255,200,40'];
  let aimGhost = null; // where a GRAB drag points while the claw is still busy
  const slipMark = new Map(); // item id -> view time it slipped
  function itemSprite(it) { return it.kind === 'cap' ? 'cap_' + it.rar : it.kind === 'gold' ? 'f_gold' : 'f_' + it.sp; }

  let core, st, cfg;
  let vt = 0; // view clock (seconds), drives effects only
  const plotPop = {}, juiceFrom = new Map();
  let fx = [], lastCoinFx = null;
  let sheet = null, resetting = false;
  const sel = { plot: null, seed: null }; // the plot or the bag seed the pick sheet is about
  let pickMode = false;                    // Replant pressed: the next bag seed tapped goes into the chosen plot
  let newSeedId = null, newSeedT = 0;

  // ---------- field geometry ----------
  function treePos(i) { const r = L.ringOf(i), a = core.geo.plotAngles[i], R = TREE_AT[r]; return { x: C.x + R * Math.sin(a), y: C.y - R * Math.cos(a) }; }
  function plotAt(x, y) {
    const dx = x - C.x, dy = y - C.y, d = Math.hypot(dx, dy);
    if (d < HUB_R || d > RING_R[2][1] + 8) return null;
    const r = d < RING_R[0][1] ? 0 : d < RING_R[1][1] ? 1 : 2;
    const a = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2), n = L.RINGS[r].n;
    return L.RING_START[r] + (Math.floor(a / (Math.PI * 2 / n)) % n);
  }
  function sectorPath(i, pad) {
    const r = L.ringOf(i), n = L.RINGS[r].n, k = i - L.RING_START[r], w = Math.PI * 2 / n;
    const a0 = k * w - Math.PI / 2, a1 = a0 + w, r0 = RING_R[r][0] + pad, r1 = RING_R[r][1] - pad;
    ctx.beginPath(); ctx.arc(C.x, C.y, r1, a0 + pad / r1, a1 - pad / r1); ctx.arc(C.x, C.y, r0, a1 - pad / r0, a0 + pad / r0, true); ctx.closePath();
  }
  const bagXY = (k) => ({ x: 6 + 8 + k * 61 + 28, y: BAG_Y + 4 + 19 });
  const canUp = (tr, i) => tr.lv < core.treeCap() && st.coins >= core.upgradeCost(tr, i);

  // ---------- canvas drawing ----------
  function pricePill(tp, price) {
    const can = st.coins >= price, label = fmt(price);
    ctx.font = '800 10px ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
    const w = ctx.measureText(label).width + 19;
    rrect(tp.x - w / 2, tp.y - 7.5, w, 15, 7.5); ctx.fillStyle = can ? 'rgba(40, 120, 20, .95)' : 'rgba(30, 16, 6, .78)'; ctx.fill();
    if (can) { ctx.lineWidth = 1.5; ctx.strokeStyle = '#b8ff6a'; ctx.stroke(); }
    draw('coin', tp.x - w / 2 + 7.5, tp.y, 11, 11);
    text(label, tp.x + 5, tp.y + 0.5, 10, '#fff');
  }
  function drawField() {
    draw('field', C.x, C.y, FIELD_D, FIELD_D);
    const tint = [null, 'rgba(150, 230, 90, .10)', 'rgba(255, 214, 90, .13)'];
    for (let r = 0; r < 3; r++) { // ring tint; a ring not open yet is dark
      const [r0, r1] = RING_R[r], open = core.ringOpen(r);
      if (open && !tint[r]) continue;
      ctx.beginPath(); ctx.arc(C.x, C.y, r1, 0, Math.PI * 2); ctx.arc(C.x, C.y, r0, 0, Math.PI * 2, true);
      ctx.fillStyle = open ? tint[r] : 'rgba(20, 10, 2, .5)'; ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 236, 190, .38)'; ctx.lineWidth = 1.5;
    for (const R of [RING_R[0][1], RING_R[1][1]]) { ctx.beginPath(); ctx.arc(C.x, C.y, R, 0, Math.PI * 2); ctx.stroke(); }
    for (let r = 0; r < 3; r++) {
      const n = L.RINGS[r].n, [r0, r1] = RING_R[r];
      for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n; ctx.beginPath(); ctx.moveTo(C.x + r0 * Math.sin(a), C.y - r0 * Math.cos(a)); ctx.lineTo(C.x + r1 * Math.sin(a), C.y - r1 * Math.cos(a)); ctx.stroke(); }
    }
    const bagHas = st.bag.length > 0, firstLocked = [0, 1, 2].map((r) => { const p = st.plots.find((o) => o.ring === r && !o.open); return p ? p.i : -1; });
    for (const p of st.plots) {
      const q = treePos(p.i), r = p.ring;
      if (!core.ringOpen(r)) { ctx.globalAlpha = 0.4; draw('lock', q.x, q.y, 11, 14); ctx.globalAlpha = 1; continue; }
      // one price per ring (every locked plot in a ring costs the same): the pill sits on the first one, the rest show a lock
      if (!p.open) { if (p.i === firstLocked[r]) pricePill(q, core.plotPrice(p.i)); else { ctx.globalAlpha = 0.7; draw('lock', q.x, q.y, 12, 15); ctx.globalAlpha = 1; } continue; }
      if (!p.tree) { // empty plot: a green "+" while the bag has a seed for it, else the ring's multiplier
        if (bagHas) {
          const k = 0.5 + 0.5 * Math.sin(vt * 4 + p.i);
          ctx.beginPath(); ctx.arc(q.x, q.y, 11 + 2 * k, 0, Math.PI * 2); ctx.fillStyle = `rgba(120, 220, 60, ${0.55 + 0.3 * k})`; ctx.fill();
          ctx.lineWidth = 2; ctx.strokeStyle = '#eaffd0'; ctx.stroke(); text('+', q.x, q.y + 0.5, 16, '#fff');
        } else text('x' + L.RINGS[r].mult, q.x, q.y, 12, 'rgba(255, 247, 194, .85)');
        continue;
      }
      const tr = p.tree, pop = plotPop[p.i] != null ? vt - plotPop[p.i] : 9;
      const s = pop < 0.5 ? 1 + 0.35 * Math.sin(pop / 0.5 * Math.PI) * (1 - pop / 0.5) : 1, w = TREE_W[r] * s;
      if (tr.age < 1.0) drawW('sprout', q.x, q.y + 3, 24 * s);
      else {
        drawW('t_' + tr.sp, q.x, q.y - 2, w);
        const ripe = clamp((tr.g - 0.5) / 0.5, 0, 1);
        if (ripe > 0) { ctx.globalAlpha = ripe; drawW('r_' + tr.sp, q.x, q.y - 2, w); ctx.globalAlpha = 1; }
      }
      // level badge, green when an upgrade is affordable, gold at the level cap
      const bx = q.x + 13, by = q.y + 13, max = tr.lv >= core.treeCap(), can = canUp(tr, p.i);
      ctx.beginPath(); ctx.arc(bx, by, 9.5, 0, Math.PI * 2); ctx.fillStyle = max ? '#ffd84a' : can ? '#4fae2a' : '#fffdf2'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#3a2410'; ctx.stroke();
      ctx.font = '900 10px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = can ? '#fff' : '#4a2c0c'; ctx.fillText(String(tr.lv), bx, by + 0.5);
      if (can) draw('arrow_up', bx + 1, by - 19 - Math.abs(Math.sin(vt * 4 + p.i)) * 5, 15, 18); // round 8: the 10 px arrow went unseen
    }
    for (let r = 1; r < 3; r++) if (!core.ringOpen(r)) { // one label on a ring that is not open yet
      const y = C.y - TREE_AT[r];
      text(`x${L.RINGS[r].mult} ring  Orchard Lv ${L.RINGS[r].lv}`, C.x, y, 11, '#fff7c2');
    }
    if (sel.seed != null) for (const p of st.plots) { // a seed is chosen: where it can go
      if (!p.open) continue;
      sectorPath(p.i, 2); ctx.strokeStyle = p.tree ? 'rgba(255, 255, 255, .35)' : `rgba(160, 255, 90, ${0.6 + 0.4 * Math.sin(vt * 6)})`; ctx.lineWidth = p.tree ? 1.5 : 3; ctx.stroke();
    }
    if (sel.plot != null) { sectorPath(sel.plot, 1); ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 3.5; ctx.stroke(); }
  }
  function outerOpenRing() { for (let r = 2; r >= 0; r--) if (st.plots.some((p) => p.ring === r && p.open)) return r; return 0; }
  function drawArm() {
    const R = TREE_AT[outerOpenRing()];
    ctx.save(); ctx.translate(C.x, C.y); ctx.rotate(st.arm - Math.PI / 2);
    if (IMG.arm.naturalWidth) ctx.drawImage(IMG.arm, -R - 4, -5, (R + 4) * 2, 10);
    for (const sx of [-R, R]) { ctx.save(); ctx.translate(sx, 0); ctx.rotate(vt * 14); draw('saw', 0, 0, 30, 30); ctx.restore(); }
    ctx.restore();
    draw('hub', C.x, C.y, 46, 46);
    // the saw's own level; tap the hub for the Saw sheet
    rrect(C.x - 21, C.y + 9, 42, 15, 7.5); ctx.fillStyle = '#3a6ad6'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#1d2f66'; ctx.stroke();
    text('Lv ' + core.sawLevel(), C.x, C.y + 16.5, 10, '#fff');
    if (sawAffordable()) draw('arrow_up', C.x + 20, C.y - 20 - Math.abs(Math.sin(vt * 4)) * 4, 12, 14);
  }
  function drawFlying() {
    for (const f of st.flying) {
      const u = f.t / f.dur, sp = itemSprite(f.it), d = f.it.r * 2 + 2;
      const p0 = treePos(f.plot);
      let x, y;
      if (u < 0.72) { // arc from the tree to the chute mouth
        const k = u / 0.72, cx = (p0.x + CHUTE.x) / 2, cy = Math.min(p0.y, CHUTE.top) - 60;
        x = (1 - k) * (1 - k) * p0.x + 2 * (1 - k) * k * cx + k * k * CHUTE.x;
        y = (1 - k) * (1 - k) * p0.y + 2 * (1 - k) * k * cy + k * k * CHUTE.top;
      } else { const k = (u - 0.72) / 0.28; x = CHUTE.x; y = lerp(CHUTE.top, CHUTE.exit + 4, k * k); }
      draw(sp, x, y, d, d * aspect(sp));
    }
  }
  function drawBoxArt() {
    const im = IMG.box_frame; if (!im.naturalWidth) return;
    const h0 = BOX.y - BA.y, h2 = 122 * BA.s;
    ctx.drawImage(im, 0, 0, 820, 108, BA.x, BA.y, BA.w, h0);
    ctx.drawImage(im, 0, 108, 820, 262, BA.x, BOX.y, BA.w, BOX.h);
    ctx.drawImage(im, 0, 370, 820, 122, BA.x, BOX.y + BOX.h, BA.w, h2);
    drawChute();
  }
  function drawChute() { // chute.png is box.png columns 316-501, rows 29-171: straight walls, then the lip over the frame and into the box
    const im = IMG.chute; if (!im.naturalWidth) return;
    const w = 186 * BA.s, x = CHUTE.x - w / 2, ky = (BOX.y - BA.y) / 108, yLip = BA.y + 90 * ky;
    ctx.drawImage(im, 0, 0, 186, 61, x, CHUTE.top, w, yLip - CHUTE.top);       // walls, stretched up to the field rim
    ctx.drawImage(im, 0, 61, 186, 18, x, yLip, w, BOX.y - yLip);               // lip over the frame
    ctx.drawImage(im, 0, 79, 186, 64, x, BOX.y, w, 64 * BOX.h / 262);          // lip and shadow inside the box
  }
  function pileTop(x) { let top = BOX.h; for (const b of st.box) if (!b.held && Math.abs(b.x - x) < 20 + b.r * 0.5) top = Math.min(top, b.y - b.r); return top; }
  function drawBox() {
    const c = st.claw;
    if (c.state === 'idle' || c.state === 'aim') { // where the claw will land
      const ty = BOX.y + pileTop(c.x);
      ctx.fillStyle = c.state === 'aim' ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.12)';
      ctx.beginPath(); ctx.ellipse(BOX.x + c.x, ty + 4, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
    }
    const ghost = aimGhost != null ? aimGhost : c.next;
    if (ghost != null) { // the next grab, waiting for the claw to come back
      const gx = BOX.x + clamp(ghost, 0, BOX.w), ty = BOX.y + pileTop(ghost);
      ctx.strokeStyle = '#e8f6ff'; ctx.lineWidth = 3; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.ellipse(gx, ty + 4, 22, 7, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      const by = ty - 14 - 3 * Math.abs(Math.sin(vt * 5));
      ctx.fillStyle = '#e8f6ff'; ctx.beginPath(); ctx.moveTo(gx - 7, by - 8); ctx.lineTo(gx + 7, by - 8); ctx.lineTo(gx, by); ctx.closePath(); ctx.fill();
    }
    // what the claw will close on: a dashed drop line and a ring on each item it takes, green when centred (grips better)
    const px = c.state === 'aim' ? c.aimX : ghost;
    if (px != null) {
      const pv = core.previewGrab(px), gx = BOX.x + clamp(px, 22, BOX.w - 22);
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(gx, BOX.y + Math.max(c.y, 16) + 12); ctx.lineTo(gx, BOX.y + pv.y); ctx.stroke(); ctx.setLineDash([]);
      pv.items.forEach((b, k) => {
        const ctr = Math.abs(b.x - clamp(px, 22, BOX.w - 22)) <= L.CENTRE_PX;
        ctx.strokeStyle = ctr ? '#8dff5a' : k === 0 ? '#ffffff' : 'rgba(255,255,255,.6)'; ctx.lineWidth = k === 0 || ctr ? 3.5 : 2;
        ctx.beginPath(); ctx.arc(BOX.x + b.x, BOX.y + b.y, b.r + 4, 0, Math.PI * 2); ctx.stroke();
      });
    }
    for (const b of st.box) { // seeds glow in their rarity colour so they stand out in a pile; gold sparkles
      if (b.kind !== 'cap' && b.kind !== 'gold') continue;
      const x = BOX.x + b.x, y = BOX.y + b.y, col = b.kind === 'gold' ? '255,214,64' : CAP_GLOW[b.rar], pul = 0.5 + 0.5 * Math.sin(vt * 5 + b.id);
      const rad = b.r + (b.kind === 'cap' ? 7 + 3 * pul : 5), g = ctx.createRadialGradient(x, y, b.r * 0.5, x, y, rad);
      g.addColorStop(0, `rgba(${col},${b.kind === 'cap' ? 0.75 : 0.55})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    for (const b of st.box) {
      const sp = itemSprite(b); let d = b.r * 2 + 3;
      if (b.kind === 'cap' && b.rar >= 2) d *= 1 + 0.07 * Math.sin(vt * 6);
      if (b.kind === 'cap' && b.rar === 3) d *= 1.15; else if (b.kind === 'gold') d *= 1.1;
      draw(sp, BOX.x + b.x, BOX.y + b.y, d, d * aspect(sp));
      if ((b.kind === 'cap' && b.rar === 3) || b.kind === 'gold') {
        const a = vt * 2.2 + b.id, sx = BOX.x + b.x + Math.cos(a) * (b.r + 3), sy = BOX.y + b.y + Math.sin(a) * (b.r + 3);
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(vt * 8 + b.id); draw('star', sx, sy, 9, 9); ctx.globalAlpha = 1;
      }
    }
    for (const [id, t0] of slipMark) { // the item that slipped flashes red for 0.8 s
      const b = st.box.find((o) => o.id === id), k = (vt - t0) / 0.8;
      if (!b || k >= 1) { slipMark.delete(id); continue; }
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(BOX.x + b.x, BOX.y + b.y, b.r + 5 + 6 * k, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // the claw's own level plate on the frame; tap it for the Claw sheet
    rrect(PLATE.x, PLATE.y, PLATE.w, PLATE.h, 9); ctx.fillStyle = '#3a6ad6'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#1d2f66'; ctx.stroke();
    text('Claw Lv ' + core.clawLevel(), PLATE.x + PLATE.w / 2, PLATE.y + PLATE.h / 2 + 0.5, 11, '#fff');
    if (clawAffordable()) draw('arrow_up', PLATE.x + PLATE.w + 4, PLATE.y + 2 - Math.abs(Math.sin(vt * 4)) * 3, 11, 13);
    if (st.combo >= 1) { // hand combo meter, on the grass right of the box top: the bar is the time left before it ends
      const left = clamp(1 - (st.t - st.comboAt) / L.COMBO_GAP, 0, 1), x1 = 386, y0 = 434;
      text(st.combo >= L.COMBO_MAX ? `Combo ${st.combo} max` : `Combo ${st.combo}`, x1, y0, 13, st.combo >= 2 ? '#ffe14d' : '#fff7c2', 'right');
      if (st.combo >= 2) text(`coins x${core.comboMult().toFixed(1)}`, x1, y0 + 14, 11, '#ffe14d', 'right');
      const by = y0 + (st.combo >= 2 ? 23 : 10);
      rrect(x1 - 60, by, 60, 5, 2.5); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill();
      rrect(x1 - 60, by, 60 * left, 5, 2.5); ctx.fillStyle = '#ffe14d'; ctx.fill();
      if (st.tickets >= core.ticketMax() && (st.claw.state === 'idle' || st.claw.state === 'aim'))
        text('Tickets full: grab!', x1, by + 14, 12, 0.5 + 0.5 * Math.sin(vt * 6) > 0.3 ? '#ffe14d' : '#fff7c2', 'right');
    }
  }
  function drawClaw() {
    const c = st.claw, x = BOX.x + c.x, y = BOX.y + c.y;
    const closed = c.state === 'rise' || c.state === 'carry' || (c.state === 'close' && c.timer < 0.14);
    const n = closed ? 'claw_closed' : 'claw_open', h = 44, w = h / aspect(n), top = y + 13 - h;
    const rodTop = BOX.y - 12;
    if (IMG.rod.naturalWidth) ctx.drawImage(IMG.rod, x - 2.5, rodTop, 5, Math.max(4, top + 6 - rodTop));
    if (IMG[n].naturalWidth) ctx.drawImage(IMG[n], x - w / 2, top, w, h);
  }
  function drawJuicer() { if (IMG.juicer.naturalWidth) ctx.drawImage(IMG.juicer, JU.x, JU.y, JU.w, JU.h); }
  function drawBelt() { // claw catches (and box-full sales) hop onto the juicer belt and go in
    const tags = []; // x of each "30%" drawn this frame: two cheap sales side by side printed "30%30%" over each other
    for (const j of st.belt) {
      const u = j.t / j.dur, it = j.it, from = juiceFrom.get(it.id) || { x: CHUTE.x, y: CHUTE.exit + 6 };
      const sp = itemSprite(it), d = it.r * 2 + 2;
      let x, y, sc = 1, a = 1;
      if (u < 0.3) { const k = u / 0.3; x = lerp(from.x, BELT.x0, k); y = lerp(from.y, BELT.y - 9, k) - Math.sin(k * Math.PI) * 30; }
      else if (u < 0.8) { const k = (u - 0.3) / 0.5; x = lerp(BELT.x0, BELT.x1, k); y = BELT.y - 9; sc = 0.85; }
      else { const k = (u - 0.8) / 0.2; x = BELT.x1 + 6 * k; y = BELT.y - 9; sc = 0.85 * (1 - k); a = 1 - k; }
      ctx.globalAlpha = j.cheap ? a * 0.75 : a; draw(sp, x, y, d * sc, d * sc * aspect(sp)); ctx.globalAlpha = 1;
      if (j.cheap && u < 0.8 && tags.every((t) => Math.abs(t - x) > 24)) { tags.push(x); text(Math.round(cfg.autoSellPct * 100) + '%', x, y - 14, 9, '#ffb3a8'); }
    }
  }
  function addFx(o) { const f = Object.assign({ t: 0, dur: 1 }, o); fx.push(f); return f; }
  function floatText(x, y, s, col, size, dur) { return addFx({ kind: 'text', x, y, s, col: col || '#fff', size: size || 16, dur: dur || 1.1 }); } // returns the drawn one, so later events can merge into it
  function drawFx(dt) {
    fx = fx.filter((f) => (f.t += dt) < f.dur);
    for (const f of fx) {
      const k = f.t / f.dur;
      if (f.kind === 'text') { // kept inside the screen
        ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
        ctx.font = `800 ${f.size}px ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif`;
        let sz = f.size, tw = ctx.measureText(f.s).width; // round 8 playtest: a long "Got 3: ..." ran off the left edge
        if (tw > 370) { sz = Math.max(9, Math.floor(f.size * 370 / tw)); ctx.font = `800 ${sz}px ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", system-ui, sans-serif`; tw = ctx.measureText(f.s).width; }
        const hw = tw / 2 + 6, x = clamp(f.x, hw, 390 - hw);
        text(f.s, x, f.y - k * 24, sz, f.col); ctx.globalAlpha = 1;
      } else if (f.kind === 'sprite') { ctx.globalAlpha = 1 - k; draw(f.n, f.x, f.y, f.w * (1 + k * 0.4), f.w * (1 + k * 0.4) * aspect(f.n)); ctx.globalAlpha = 1; }
      else if (f.kind === 'burst') { ctx.globalAlpha = 1 - k; draw('cap_' + f.rar, f.x, f.y, 28 * (1 + k), 28 * (1 + k)); ctx.globalAlpha = 1; }
      else if (f.kind === 'fly') { // a new seed flies from the claw down into its bag slot
        const e = k * k * (3 - 2 * k), x = lerp(f.x0, f.x1, e), y = lerp(f.y0, f.y1, e) - Math.sin(k * Math.PI) * 50, w = f.w * (1 - 0.2 * k);
        draw(f.n, x, y, w, w * aspect(f.n));
      }
    }
  }

  // ---------- real earnings: coins that actually arrived, smoothed over about 30 s ----------
  let rateEma = 0, rateT = null, rateFrom = null;
  const rateTau = () => clamp(st.t - rateFrom, 10, 30); // round 8: a 5 s window made the number jump
  function earned(c) { if (rateFrom == null) rateFrom = st.t; rateEma += c / rateTau(); }
  function earnedRate() {
    if (rateFrom == null || st.t < rateFrom) { rateFrom = st.t; rateEma = 0; }
    if (rateT != null && st.t > rateT) rateEma *= Math.exp(-(st.t - rateT) / rateTau());
    rateT = st.t; return rateEma;
  }

  // ---------- HUD ----------
  const last = {};
  function setText(id, s) { if (last[id] !== s) { last[id] = s; $(id).textContent = s; } }
  function setHTML(id, s) { if (last['h_' + id] !== s) { last['h_' + id] = s; $(id).innerHTML = s; return true; } return false; }
  function bump(id, cls) { const el = $(id); el.classList.remove(cls || 'bump'); void el.offsetWidth; el.classList.add(cls || 'bump'); }
  const sawAffordable = () => Object.keys(L.SAW).some((k) => core.sawCost(k) != null && st.coins >= core.sawCost(k));
  const clawAffordable = () => Object.keys(L.CLAW).some((k) => core.clawCost(k) != null && st.drops >= core.clawCost(k));
  function hud() {
    setText('coins', fmt(st.coins));
    const n = core.freeCount(), cap = core.boxCap(), full = n >= cap, pct = Math.round(cfg.autoSellPct * 100);
    setText('rate', '+' + fmtRate(earnedRate()) + '/s'); $('rate').classList.toggle('full', full);
    setText('drops', fmt(st.drops));
    const tmax = core.ticketMax(), wait = st.tickets < tmax ? core.ticketRegen() - st.regenT : 0;
    setText('tix', st.tickets + '/' + tmax);
    $('tixFill').style.width = (st.tickets >= tmax ? 100 : 100 * st.regenT / core.ticketRegen()).toFixed(0) + '%';
    $('grabBtn').classList.toggle('off', st.tickets < 1);
    setText('grabSub', st.tickets < 1 ? 'next ticket ' + clock(wait) : st.auto ? (st.tickets > L.AUTO_KEEP ? 'Auto is grabbing fruit' : `${st.tickets} kept for you`) : 'hold, drag, let go');
    setText('autoLb', st.auto ? 'ON' : 'Auto');
    setText('fastLb', st.fast ? 'x2 ON' : 'x2');
    const near = !full && n >= cap - 6, canGrab = st.tickets >= 1;
    // round 8 playtest: a player read the red "sells at 30%" as a penalty with no way out: say what helps, and the label opens the Claw tab
    setText('boxPill', full ? (canGrab ? `Box full: grab! Extra sells at ${pct}%` : `Box full: Bigger box in Claw tab`) : near ? `Box ${n}/${cap} almost full` : `Box ${n}/${cap}`);
    $('boxPill').classList.toggle('full', full && canGrab); $('boxPill').classList.toggle('near', near || (full && !canGrab));
    setText('lvTag', 'Orchard ' + st.orchardLv);
    setText('hvText', `${fmt(st.questN)}/${fmt(st.questTarget)} fruit`);
    $('hvFill').style.width = (100 * st.questN / st.questTarget).toFixed(1) + '%';
    setText('hvTo', 'Lv ' + (st.orchardLv + 1)); setText('hvRwN', '+' + fmt(core.questReward()));
    setText('hvNext', nextGoal());
    setText('sawLvT', 'Lv ' + core.sawLevel()); setText('clawLvT', 'Lv ' + core.clawLevel());
    setText('machLvT', 'Lv ' + st.machineLv); setText('orchLvT', st.fruitBonus > 0 ? 'x' + fmtX(core.fruitMult()) : '');
    const mc = core.machineCost();
    $('tabSaw').classList.toggle('can', sawAffordable()); $('tabClaw').classList.toggle('can', clawAffordable());
    $('tabSeeds').classList.toggle('can', mc != null && st.coins >= mc); $('tabOrch').classList.toggle('can', core.rebirthGain() > 0);
    for (const el of document.querySelectorAll('.tab')) el.classList.toggle('on', sheet === el.dataset.s);
    $('autoBtn').classList.toggle('on', st.auto); $('fastBtn').classList.toggle('on', st.fast);
    renderBag(); renderSheet();
  }
  function nextGoal() {
    const lv = st.orchardLv, goals = [];
    for (let r = 1; r < 3; r++) if (lv < L.RINGS[r].lv) goals.push([L.RINGS[r].lv, `${RING_NM[r]} ring opens (x${L.RINGS[r].mult})`]);
    if (lv < L.REBIRTH_LV) goals.push([L.REBIRTH_LV, 'Rebirth opens']);
    goals.sort((a, b) => a[0] - b[0]);
    return goals.length ? `Orchard Lv ${goals[0][0]}:\n${goals[0][1]}` : `Next Orchard Lv:\ntrees up to Lv ${core.treeCap() + L.TREE_CAP_STEP}`;
  }

  // ---------- seed bag ----------
  function renderBag() {
    if (newSeedId != null && vt > newSeedT) newSeedId = null;
    const key = JSON.stringify([st.bag, sel.seed, pickMode, newSeedId]);
    if (last.bagKey === key) return; last.bagKey = key;
    let h = '<div id="bagLb" class="ols">Seed bag</div>';
    for (let k = 0; k < L.BAG_MAX; k++) {
      const s = st.bag[k], left = 8 + k * 61;
      if (!s) { h += `<button class="slot" data-k="${k}" style="left:${left}px"></button>`; continue; }
      const rar = L.SPECIES[s.sp].rar;
      h += `<button class="slot full r${rar}${sel.seed === k ? ' sel' : ''}${s.id === newSeedId ? ' new' : ''}" data-k="${k}" style="left:${left}px">` +
        `<img src="assets/r_${s.sp}.png" alt="">${s.lv > 1 ? `<span class="sl ols">Lv ${s.lv}</span>` : ''}</button>`;
    }
    $('bag').innerHTML = h;
    $('bag').classList.toggle('pick', pickMode);
  }
  $('bag').addEventListener('click', (e) => { const b = e.target.closest('.slot'); if (b) bagTap(+b.dataset.k); });
  function bagTap(k) {
    if (isModal()) return;
    if (!st.bag[k]) { toast('Seeds from capsules you grab land here.\nThe glowing balls in the box are seed capsules.', 2.6); return; }
    const p = sel.plot != null ? st.plots[sel.plot] : null;
    if (sheet === 'pick' && p && p.open) { // plant into the chosen plot; a tree there swaps into the bag (round 8b: no Replant tap needed)
      pickMode = false;
      if (core.plant(p.i, k)) { handle(core.drain()); writeSave(); }
      return;
    }
    pickMode = false;
    if (sel.seed === k && sheet === 'pick') { closeSheet(); return; }
    sel.seed = k; sel.plot = null; showPick();
  }

  // ---------- sheets ----------
  const isModal = () => sheet === 'setS' || sheet === 'offS';
  function openSheet(id) {
    if (sheet === id) return;
    closeSheet(); clearToast();
    sheet = id; $(id).classList.add('on');
    if ($(id).classList.contains('modal')) $('mask').classList.add('on');
    renderSheet();
  }
  function closeSheet() {
    if (!sheet) return;
    $(sheet).classList.remove('on'); $('mask').classList.remove('on');
    if (sheet === 'pick') { sel.plot = null; sel.seed = null; pickMode = false; }
    sheet = null;
  }
  const toggleSheet = (id) => { if (sheet === id) closeSheet(); else openSheet(id); };
  function showPick() { if (sheet !== 'pick') openSheet('pick'); else renderSheet(); }
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = closeSheet; });
  document.querySelectorAll('.tab').forEach((b) => { b.onclick = () => toggleSheet(b.dataset.s); });
  $('pickX').onclick = closeSheet;
  function renderSheet() {
    if (sheet === 'pick') renderPick(); else if (sheet === 'sawS') renderSaw(); else if (sheet === 'clawS') renderClaw();
    else if (sheet === 'machS') renderMach(); else if (sheet === 'orchS') renderOrch();
  }
  const coinI = '<img class="coinI" src="assets/coin.png" alt="">';
  function maxUps(tr, i) { // levels the coins buy right now, and their total cost
    let n = 0, c = 0, lv = tr.lv; const cap = core.treeCap();
    while (lv < cap) { const k = core.upgradeCost({ sp: tr.sp, lv }, i); if (c + k > st.coins) break; c += k; lv++; n++; }
    return { n, c };
  }
  const plainSeeds = () => st.bag.map((s, k) => k).filter((k) => L.SPECIES[st.bag[k].sp].rar === 0 && st.bag[k].lv === 1); // Lv 1 only: a picked-up tree keeps its levels
  function renderPick() {
    if (sel.seed != null && !st.bag[sel.seed]) { sel.seed = null; closeSheet(); return; }
    let icon, lvTxt = '', name, tag, tagCls = '', tagBg = '', line, btns = '';
    if (sel.seed != null) { // a bag seed
      const s = st.bag[sel.seed], rar = L.SPECIES[s.sp].rar;
      icon = 'r_' + s.sp; lvTxt = s.lv > 1 ? 'Lv ' + s.lv : '';
      name = `${SP_EN[s.sp]} seed`; tag = RAR_EN[rar]; tagBg = RAR_BG[rar];
      const r3 = [0, 1, 2].map((r) => fmtRate(core.treeRate({ sp: s.sp, lv: s.lv }, L.RING_START[r])));
      line = `Earns ${r3[0]}/s in x1, ${r3[1]}/s in x2, <b>${r3[2]}/s in x3</b>.\nTap an empty plot to plant it, or a tree to swap.`;
      const w = plainSeeds();
      btns = `<button class="bbtn ol" data-a="juice">Juice it<small>+${L.DROPS[rar]} drops</small></button>` +
        (rar === 0 && s.lv === 1 && w.length >= 2 ? `<button class="bbtn ol" data-a="juiceW">Juice all ${w.length}<small>White seeds</small></button>` : '') + // round 8b: clearing white seeds took 2 taps each
        `<button class="ybtn ol" data-a="cancel">Keep</button>`;
    } else {
      const p = st.plots[sel.plot], r = p.ring, ringTxt = `x${L.RINGS[r].mult} ring`;
      tag = ringTxt; tagCls = 'r' + r;
      if (!core.ringOpen(r)) {
        icon = 'lock'; name = 'Locked plot';
        line = `The ${RING_NM[r]} ring opens at Orchard Lv ${L.RINGS[r].lv}.\nFill the Harvest bar at the top to level up.`;
      } else if (!p.open) {
        const c = core.plotPrice(p.i);
        icon = 'lock'; name = 'Locked plot';
        line = `Buy it, then plant a seed here.\nFruit from this ring pays <b>x${L.RINGS[r].mult}</b>.`;
        btns = `<button class="gbtn ol${st.coins < c ? ' off' : ''}" data-a="buy">Buy plot<small>${coinI} ${fmt(c)}</small></button>`;
      } else if (!p.tree) {
        icon = 'sprout'; name = 'Empty plot';
        line = st.bag.length ? `Tap a seed in your bag to plant it here.\nFruit from this ring pays <b>x${L.RINGS[r].mult}</b>.`
          : 'Your seed bag is empty.\nGrab the glowing seed capsules in the box.';
      } else {
        const tr = p.tree, cap = core.treeCap(), max = tr.lv >= cap;
        icon = 'r_' + tr.sp; lvTxt = 'Lv ' + tr.lv; name = `${SP_EN[tr.sp]} Lv ${tr.lv}`;
        const now = core.treeRate(tr, p.i), nx = core.treeRate({ sp: tr.sp, lv: tr.lv + 1 }, p.i);
        line = pickMode ? 'Tap a seed in your bag to plant it here.\nThis tree goes into your bag, level kept.'
          : max ? `${fmtRate(now)}/s. Top level for Orchard Lv ${st.orchardLv}.\nEach Orchard level lets trees grow ${L.TREE_CAP_STEP} more.`
            : `${fmtRate(now)}/s  →  <b>${fmtRate(nx)}/s</b> at Lv ${tr.lv + 1}\nTrees go up to Lv ${cap} at Orchard Lv ${st.orchardLv}`; // round 8: "Top level now: 5" was unclear
        const c1 = core.upgradeCost(tr, p.i), m = maxUps(tr, p.i);
        const c2 = tr.lv + 2 <= cap ? c1 + core.upgradeCost({ sp: tr.sp, lv: tr.lv + 1 }, p.i) : 0; // round 8: show what x2 costs instead of "not yet"
        btns = `<button class="gbtn ol${max || st.coins < c1 ? ' off' : ''}" data-a="up">${max ? 'Top Lv' : 'Upgrade'}<small>${max ? '' : coinI + ' ' + fmt(c1)}</small></button>` +
          `<button class="gbtn ol${m.n < 2 ? ' off' : ''}" data-a="upMax">Up x${Math.max(m.n, 2)}<small>${m.n >= 2 ? coinI + ' ' + fmt(m.c) : c2 ? coinI + ' ' + fmt(c2) : 'near top'}</small></button>` +
          `<button class="bbtn ol${st.bag.length >= L.BAG_MAX ? ' off' : ''}" data-a="pickup">Pick up<small>to bag</small></button>` +
          `<button class="obtn ol${!st.bag.length ? ' off' : ''}" data-a="replant">Replant<small>tap a seed</small></button>`;
      }
    }
    setText('pkLv', lvTxt);
    const ic = $('pkIcon'), src = 'assets/' + icon + '.png'; if (ic.getAttribute('src') !== src) ic.setAttribute('src', src);
    setText('pkName', name); setText('pkTag', tag);
    $('pkTag').className = tagCls; $('pkTag').style.background = tagBg;
    setHTML('pkLine', line); setHTML('pkBtns', btns);
  }
  $('pkBtns').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a, p = sel.plot != null ? st.plots[sel.plot] : null;
    if (a === 'cancel') { closeSheet(); return; }
    if (a === 'juice') { core.juiceSeed(sel.seed); handle(core.drain()); sel.seed = null; closeSheet(); writeSave(); return; }
    if (a === 'juiceW') {
      const ks = plainSeeds(); let d = 0; for (let j = ks.length - 1; j >= 0; j--) d += core.juiceSeed(ks[j]);
      handle(core.drain().filter((e) => e.type !== 'juiceSeed'));
      floatText(195, BAG_Y - 8, `${ks.length} White seeds juiced +${d} drops`, '#e7d2ff', 13, 1.2); bump('dropPill');
      sel.seed = null; closeSheet(); writeSave(); return;
    }
    if (!p) return;
    if (a === 'buy') {
      const c = core.plotPrice(p.i); if (st.coins < c) { toast(`Need ${fmt(c)} coins`); return; }
      core.buyPlot(p.i); handle(core.drain()); writeSave(); return;
    }
    if (!p.tree) return;
    if (a === 'up' || a === 'upMax') {
      if (p.tree.lv >= core.treeCap()) { toast(`Top level for Orchard Lv ${st.orchardLv}. Fill the Harvest bar to raise it.`, 2.4); return; }
      const c = core.upgradeCost(p.tree, p.i);
      if (st.coins < c) { toast(`Need ${fmt(c)} coins`); return; }
      core.upgradeTree(p.i, a === 'up' ? 1 : 99); handle(core.drain()); writeSave(); return;
    }
    if (a === 'pickup') {
      if (st.bag.length >= L.BAG_MAX) { toast('Your seed bag is full. Plant or juice a seed first.', 2.4); return; }
      core.pickUp(p.i); handle(core.drain()); writeSave(); return;
    }
    if (a === 'replant') {
      if (!st.bag.length) { toast('No seeds in your bag. Grab seed capsules in the box.', 2.4); return; }
      pickMode = !pickMode; return;
    }
  });

  // ---------- saw upgrades (coins) ----------
  const SAW_UI = {
    speed: { nm: 'Spin speed', ic: 'saw', now: () => `saw and trees x${(1 / core.speedF()).toFixed(2)} speed`, nx: () => `x${(1 / (core.speedF() * 0.9)).toFixed(2)}` },
    sharp: { nm: 'Sharp blades', ic: 'f_apple', now: () => `fruit +${20 * st.sawLv.sharp}%`, nx: () => `+${20 * (st.sawLv.sharp + 1)}%` },
    lucky: { nm: 'Lucky cut', ic: 'f_gold', now: () => `gold fruit ${pct1(core.goldChanceNow())}`, nx: () => pct1(core.goldChanceNow() + 0.02) },
  };
  function upRows(table, ui, lvs, costOf, wallet, icon) {
    return Object.keys(table).map((k) => {
      const u = ui[k], c = costOf(k), lv = lvs[k];
      const btn = c == null ? '<button class="ybtn ol cb" disabled>Top level</button>'
        : `<button class="gbtn ol cb${wallet < c ? ' off' : ''}" data-k="${k}">${icon} ${fmt(c)}</button>`;
      return `<div class="crow" data-k="${k}"><img class="ci" src="assets/${u.ic}.png" alt=""><div class="ct">${u.nm}  Lv ${lv}<small>${u.now()}` +
        (c != null ? `  →  <b>${u.nx()}</b>` : '') + `</small></div>${btn}</div>`;
    }).join('');
  }
  function renderSaw() {
    setText('sawHd', 'Saw Lv ' + core.sawLevel()); setText('sawCoins', fmt(st.coins));
    setHTML('sawRows', upRows(L.SAW, SAW_UI, st.sawLv, core.sawCost, st.coins, coinI));
  }
  $('sawRows').addEventListener('click', (e) => {
    const row = e.target.closest('.crow'); if (!row) return; const k = row.dataset.k, c = core.sawCost(k);
    if (c == null) return; if (st.coins < c) { toast(`Need ${fmt(c)} coins`); return; }
    core.upgradeSaw(k); handle(core.drain()); writeSave();
  });

  // ---------- claw upgrades (drops) ----------
  const perMin = (sec) => (60 / sec).toFixed(1).replace(/\.0$/, '');
  const CLAW_UI = {
    tank: { nm: 'Ticket tank', ic: 'ico_claw', now: () => `holds ${core.ticketMax()} tickets`, nx: () => `${core.ticketMax() + 3}` },
    refill: { nm: 'Fast refill', ic: 'ico_claw', now: () => `${perMin(core.ticketRegen())} tickets a minute`, nx: () => perMin(core.ticketRegen() * 0.8) },
    grip: { nm: 'Strong grip', ic: 'claw_closed', now: () => `${pct1(core.slipChance())} slip per item, half if centred`, nx: () => pct1(Math.max(0.02, core.slipChance() * 0.7)) },
    big: { nm: 'Big claw', ic: 'claw_open', now: () => `grabs ${core.holdMax()} items, Auto ${core.holdMax(null, true)}`, nx: () => `${core.holdMax() + 1}` },
    box: { nm: 'Bigger box', ic: 'f_apple', now: () => `box holds ${core.boxCap()}`, nx: () => `${core.boxCap() + 5}` },
    night: { nm: 'Night shift', ic: 'r_orange', now: () => `${core.offlineCapH()}h paid while away`, nx: () => `${core.offlineCapH() + 1}h` },
    juice: { nm: 'Juice press', ic: 'j_orange', now: () => `claw juice pays x${core.juiceMult().toFixed(1)}`, nx: () => `x${(core.juiceMult() + 0.2).toFixed(1)}` },
  };
  function renderClaw() {
    setText('clawHd', 'Claw Lv ' + core.clawLevel()); setText('clawDrops', fmt(st.drops));
    setHTML('clawRows', upRows(L.CLAW, CLAW_UI, st.clawLv, core.clawCost, st.drops, '<img src="assets/ico_drop.png" alt="">'));
  }
  $('clawRows').addEventListener('click', (e) => {
    const row = e.target.closest('.crow'); if (!row) return; const k = row.dataset.k, c = core.clawCost(k);
    if (c == null) return; if (st.drops < c) { toast(`Need ${fmt(c)} drops`); return; }
    core.upgradeClaw(k); handle(core.drain()); writeSave();
  });

  // ---------- seed machine (coins) ----------
  function renderMach() {
    const lv = st.machineLv, cur = core.rarityWeights(), nx = lv < L.MACHINE_MAX ? L.MACHINE[lv + 1].w : null;
    const sum = (w) => w.reduce((a, b) => a + b, 0), ct = sum(cur), nt = nx ? sum(nx) : 1;
    setText('machLv', nx ? `Lv ${lv}  →  ${lv + 1}` : `Lv ${lv} (max)`);
    setHTML('machRows', RAR_EN.map((nm, i) => {
      const a = 100 * cur[i] / ct, b = nx ? 100 * nx[i] / nt : null;
      const up = b != null && b > a + 0.01, f = (v) => (v < 10 && v % 1 ? v.toFixed(1) : Math.round(v)) + '%';
      return `<div class="mrow"><img src="assets/cap_${i}.png" alt=""><span class="nm">${nm}</span><span class="cur">${f(a)}</span>` +
        (b != null ? `<span class="to">→</span><span class="nx">${f(b)}</span>${up ? '<img class="ar" src="assets/arrow_up.png" alt="">' : ''}` : '') + '</div>';
    }).join(''));
    const g0 = cur[3] / ct, g1 = nx ? nx[3] / nt : 0, oneIn = (g) => `1 in ${Math.round(1 / g)} seeds`; // round 8b: "1.6% → 2%" was hard to value
    const gold = (g0 > 0 ? `Gold: ${oneIn(g0)} now` : 'Gold: none at this level') + (nx && g1 > g0 ? `, ${oneIn(g1)} after upgrade.` : '.');
    setText('machNote', cfg.rarityOverride ? 'The settings panel is overriding these odds right now.'
      : gold + `\n${Math.round(cfg.capChance * 100)}% of harvests drop a capsule, more while a plot is empty.` +
        (st.stats.guaranteeId ? '\nYour first Gold seed was a gift. Later ones come at these odds.' : '\nYour first Gold seed is a gift: it comes early.'));
    const c = core.machineCost();
    setHTML('machBuy', c == null ? 'Max level' : `Upgrade ${coinI} ${fmt(c)}`);
    $('machBuy').classList.toggle('off', c == null || st.coins < c);
  }
  $('machBuy').onclick = () => {
    const c = core.machineCost(); if (c == null) return;
    if (st.coins < c) { toast(`Need ${fmt(c)} coins`); return; }
    core.upgradeMachine(); handle(core.drain()); writeSave();
  };

  // ---------- orchard: level goals and Rebirth ----------
  let rebArm = 0; // the Rebirth button needs a second tap within 3 s

  function renderOrch() {
    const lv = st.orchardLv;
    setText('orchHd', 'Orchard Lv ' + lv); setText('orchSub', st.fruitBonus > 0 ? `fruit x${fmtX(core.fruitMult())}` : '');
    const row = (a, b, done) => `<div class="orow${done ? ' done' : ''}"><span>${a}</span>${b}</div>`;
    const rows = [
      row('Harvest', `<b>${fmt(st.questN)}/${fmt(st.questTarget)} fruit</b>`),
      row(`Lv ${lv + 1} reward`, `<b>+${fmt(core.questReward())} coins  +${core.questDrops()} drops</b>`),
      row('Trees top level', `<b>Lv ${core.treeCap()}</b><span class="dim">  +${L.TREE_CAP_STEP} each Lv</span>`),
    ];
    for (let r = 1; r < 3; r++) { const R = L.RINGS[r], open = lv >= R.lv; rows.push(row(`${RING_NM[r][0].toUpperCase() + RING_NM[r].slice(1)} ring  x${R.mult}, ${R.n} plots`, open ? '<b>open</b>' : `<span class="dim">Orchard Lv ${R.lv}</span>`, open)); }
    rows.push(row('Rebirth', lv >= L.REBIRTH_LV ? '<b>open</b>' : `<span class="dim">Orchard Lv ${L.REBIRTH_LV}</span>`, lv >= L.REBIRTH_LV));
    setHTML('orchRows', rows.join(''));
    const gain = core.rebirthGain(), now = st.fruitBonus, b = $('rebGo');
    if (!core.canRebirth()) {
      setHTML('rebBox', `<div class="note">Rebirth at Orchard Lv ${L.REBIRTH_LV}: start a new orchard and all fruit pays +${Math.round(L.REBIRTH_STEP * 100)}% more for each Orchard Lv from ${L.REBIRTH_LV}, forever.\nYou keep claw upgrades and drops.</div>`);
      b.style.display = 'none'; return;
    }
    const pct = (v) => Math.round(v * 100) + '%';
    setHTML('rebBox', [
      row('Rebirth now', `<b>+${pct(gain)} fruit, forever</b>`),
      row('After Rebirth', `<b>all fruit x${fmtX(1 + now + gain)}</b>${now ? `<span class="dim">  now x${fmtX(1 + now)}</span>` : ''}`),
      row(`At Orchard Lv ${lv + 1}`, `<b>+${pct(gain + L.REBIRTH_STEP)}</b>`),
    ].join('') + '<div class="note">Starts over: coins, plots, trees, seed bag, saw, Seed Machine, Orchard Lv.\nYou keep claw upgrades, drops and the fruit bonus.</div>');
    b.style.display = 'block'; b.classList.toggle('off', !gain);
    const t = !gain ? 'Not yet' : rebArm > vt ? 'Tap again to Rebirth' : `Rebirth: +${Math.round(now * 100)}% → +${Math.round((now + gain) * 100)}%`;
    if (b.textContent !== t) b.textContent = t;
  }
  $('rebGo').onclick = () => {
    if (!core.rebirthGain()) return;
    if (rebArm <= vt) { rebArm = vt + 3; renderSheet(); return; }
    rebArm = 0; closeSheet(); core.rebirth(); handle(core.drain()); writeSave();
  };

  // ---------- toast and banner (never take a tap) ----------
  let toastT = 0, bannerT = 0; const bannerQ = [];
  function toast(s, dur) { const el = $('toast'); el.textContent = s; el.classList.add('on'); toastT = dur || 2; }
  function clearToast() { toastT = 0; $('toast').classList.remove('on'); }
  const BANNER_DUR = 2.2;
  let bannerDur = BANNER_DUR;
  function banner(big, small, dur, pos) { bannerQ.push([big, small, dur, pos]); }
  function showBanner([big, small, dur, pos]) { const b = $('banner'); b.innerHTML = ''; b.classList.toggle('low', pos === 'low'); b.append(big); if (small) { const e = document.createElement('small'); e.textContent = small; b.append(e); } bannerT = bannerDur = dur || BANNER_DUR; }
  function bannerStep(dt) {
    const b = $('banner');
    if (bannerT <= 0 && bannerQ.length && !isModal()) showBanner(bannerQ.shift());
    if (bannerT <= 0) { if (b.style.opacity !== '0') b.style.opacity = '0'; return; }
    bannerT = Math.max(0, bannerT - dt);
    const k = 1 - bannerT / bannerDur;
    const sc = k < 0.12 ? 0.5 + 0.6 * k / 0.12 : k < 0.2 ? 1.1 - 0.1 * (k - 0.12) / 0.08 : 1;
    b.style.opacity = String(k < 0.12 ? k / 0.12 : k > 0.8 ? (1 - k) / 0.2 : 1);
    b.style.transform = `scale(${sc.toFixed(3)})`;
  }
  $('rate').parentElement.onclick = () => toast(core.freeCount() >= core.boxCap()
    ? `Income counts coins that arrive. The box is full, so new fruit sells at ${Math.round(cfg.autoSellPct * 100)}%.\nGrab, or upgrade the claw (Claw tab).`
    : 'Income counts coins that arrive, from the claw and the juicer.', 3.5);
  $('tixPill').onclick = () => toast(st.tickets >= core.ticketMax() ? `Claw tickets full (${core.ticketMax()}). Grab!`
    : `Next claw ticket in ${clock(core.ticketRegen() - st.regenT)}. One comes every ${clock(core.ticketRegen())}.\nClaw tab: Fast refill, Ticket tank.`, 3);
  $('boxPill').onclick = () => { if (core.freeCount() >= core.boxCap()) toggleSheet('clawS'); };
  $('harvest').onclick = () => toast(`Harvest: every fruit the saws cut counts. Full bar: +${fmt(core.questReward())} coins, +${core.questDrops()} drops, Orchard Lv ${st.orchardLv + 1}.`, 3);

  // ---------- settings ----------
  const SETTINGS = [
    ['capChance', 'Seed capsule chance per harvest (%)', 100], ['goldChance', 'Gold fruit chance (%)', 100],
    ['slipChance', 'Slip chance per held item (%)', 100], ['ticketRegen', 'Seconds per claw ticket', 1],
    ['ticketMax', 'Max claw tickets', 1], ['boxCap', 'Box size before upgrades', 1], ['autoSellPct', 'Box-full sell price (%)', 100],
    ['offlineCapH', 'Offline hours before upgrades', 1], ['guaranteeAt', 'Gold seed guaranteed after (sec)', 1],
  ];
  function renderSet() {
    const rows = SETTINGS.map(([k, label, mul]) =>
      `<div class="srow"><span>${label}</span><input type="number" step="any" data-k="${k}" data-m="${mul}" value="${+(cfg[k] * mul).toFixed(2)}"></div>`);
    const w = cfg.rarityOverride || core.rarityWeights();
    rows.push(`<div class="srow rr"><span><input type="checkbox" id="rrOn" ${cfg.rarityOverride ? 'checked' : ''}> Seed odds</span><span>` +
      RAR_EN.map((n, i) => `<input type="number" step="any" data-r="${i}" value="${w[i]}" title="${n}">`).join(' ') + '</span></div>');
    rows.push('<div class="note">Seed odds: tick to use your own white, blue, purple, gold weights. Unticked = the Seed Machine table.</div>');
    $('setRows').innerHTML = rows.join('');
    $('setRows').querySelectorAll('input[data-k]').forEach((el) => { el.onchange = () => {
      const v = parseFloat(el.value); if (!isFinite(v)) { toast('Not a number'); return; }
      cfg[el.dataset.k] = v / +el.dataset.m; writeSave();
    }; });
    const applyR = () => {
      if (!$('rrOn').checked) { cfg.rarityOverride = null; writeSave(); return; }
      const w2 = [...$('setRows').querySelectorAll('input[data-r]')].map((e) => Math.max(0, parseFloat(e.value) || 0));
      if (!w2.some((v) => v > 0)) { toast('Odds need at least one number above 0'); return; }
      cfg.rarityOverride = w2; writeSave();
    };
    $('rrOn').onchange = applyR;
    $('setRows').querySelectorAll('input[data-r]').forEach((el) => { el.onchange = applyR; });
  }
  $('gear').onclick = () => { renderSet(); openSheet('setS'); };
  $('setAway').onclick = () => { closeSheet(); core.offline(3600); handle(core.drain()); writeSave(); };
  $('setReset').onclick = () => { resetting = true; localStorage.removeItem(SAVE_KEY); location.reload(); };

  function showOffline(r) {
    const hm = (x) => { const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60); return (h ? h + 'h ' : '') + m + 'm'; };
    const rows = [['Away', hm(r.awaySecs || r.secs)]]; // round 8: the real time away, then how long the orchard worked
    if (r.capped) rows.push(['Orchard worked', hm(r.secs)]);
    rows.push(
      ['Claw tickets', `refilled ${core.ticketMax()}/${core.ticketMax()}`]);
    if (r.seedsSold) rows.push(['Extra seeds sold', `+${fmt(r.seedCoins || 0)} (best ${L.SEED_CAP} kept)`]);
    $('offBig').innerHTML = `<img src="assets/coin.png" alt="">+${fmt(r.coins)}`;
    setText('offSub', !r.sold ? 'Your fruit is waiting in the box.'
      : `Your juicer sold the fruit the box could not hold. Grab yourself for full price.`);
    setText('offNote', (r.capped && core.clawCost('night') != null ? `Night shift (Claw tab) keeps your orchard working 1 more hour a level (now ${core.offlineCapH()}h).`
      : `Your orchard works up to ${core.offlineCapH()} hours while you are away.`) +
      (st.rebirths || st.orchardLv >= L.REBIRTH_LV ? ' These coins count toward your next Rebirth.' : ''));
    $('offNote').classList.toggle('capped', !!r.capped);
    $('offRows').innerHTML = rows.map(([a, b]) => `<div class="orow"><span>${a}</span><b>${b}</b></div>`).join('');
    openSheet('offS');
  }
  $('offClaim').onclick = () => { closeSheet(); bump('coinPill'); floatText(80, 56, '+' + fmt(last.offCoins || 0), '#ffe14d', 18); };
  $('mask').addEventListener('pointerdown', () => { if (sheet === 'offS') $('offClaim').onclick(); else closeSheet(); });

  // ---------- events from the rules ----------
  let comboWas = 0, giftSaid = false, seedSaidOnce = false, lastGrabFx = null, lastSeedFx = null, giftToast = false;
  let lastBagFx = null, bagFullN = 0, bagFullDrops = 0;
  // Bag full: seeds juiced by one grab share one line (two lines were printed over each other: "Bag fBag full ... dropsdrops")
  function bagFullText(s, drops) {
    if (lastBagFx && fx.includes(lastBagFx) && lastBagFx.t < 0.3) { bagFullN += 1; bagFullDrops += drops; lastBagFx.s = `Bag full: ${bagFullN} seeds juiced +${bagFullDrops} drops`; }
    else { bagFullN = 1; bagFullDrops = drops; lastBagFx = floatText(195, BAG_Y - 30, s, '#e7d2ff', 12, 1.6); } // a row above the seed names
    bump('dropPill');
  }
  // one grab's seeds on one line: "2 Strawberry seeds", "Apple + 2 Strawberry seeds" (was "Strawberry + Strawberry seeds")
  function seedLine(names) {
    const n = new Map(); for (const k of names) n.set(k, (n.get(k) || 0) + 1);
    return [...n].map(([k, c]) => (c > 1 ? `${c} ${k}` : k)).join(' + ') + ' seeds';
  }
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function itemName(it) { return it.kind === 'cap' ? RAR_EN[it.rar].toLowerCase() + ' seed' : it.kind === 'gold' ? 'gold fruit' : (SP_EN[it.sp] || 'fruit').toLowerCase(); }
  function clawPos() { return { x: BOX.x + st.claw.x, y: BOX.y + st.claw.y }; }
  const hints = () => (st.hints || (st.hints = {}));
  function handle(evs) {
    for (const e of evs) {
      switch (e.type) {
        case 'cut': { const p = treePos(e.plot); addFx({ kind: 'sprite', n: 'splash', x: p.x, y: p.y - 6, w: 26, dur: 0.35 }); break; }
        case 'quest':
          bump('lvTag', 'punch'); bump('harvest', 'done'); bump('coinPill'); bump('dropPill');
          if (e.ring) banner(`${RING_NM[e.ring].toUpperCase()} RING OPEN!`, `${L.RINGS[e.ring].n} plots, fruit x${L.RINGS[e.ring].mult}  +${fmt(e.reward)} coins`);
          else if (e.lv === L.REBIRTH_LV && !st.rebirths) banner('REBIRTH OPEN!', `See the Orchard tab  +${fmt(e.reward)} coins`);
          else banner(`ORCHARD LV ${e.lv}`, `Trees up to Lv ${e.treeCap}  +${fmt(e.reward)} coins  +${e.drops} drops`, 1.8);
          break;
        case 'seed': { // no card: the seed flies down into the bag
          const p = clawPos(); addFx({ kind: 'burst', x: p.x, y: p.y, rar: e.rar, dur: 0.5 });
          if (e.into === 'bag') {
            const k = Math.max(0, st.bag.findIndex((s) => s.id === e.id)), to = bagXY(k);
            addFx({ kind: 'fly', n: 'r_' + e.sp, x0: p.x, y0: p.y, x1: to.x, y1: to.y, w: 30, dur: 0.6 });
            newSeedId = e.id; newSeedT = vt + 1.2;
            if (e.gift) { if (giftToast) { giftToast = false; clearToast(); } banner('GOLD SEED!', 'In your bag: tap it, then tap a tree to swap', 3, 'low'); }
            else if (!hints().seed) { hints().seed = true; toast(`${SP_EN[e.sp]} seed in your bag!\nTap it, then tap a plot to plant it.`, 3.5); }
            else if (lastSeedFx && fx.includes(lastSeedFx) && lastSeedFx.t < 0.3) { lastSeedFx.names.push(SP_EN[e.sp]); lastSeedFx.s = seedLine(lastSeedFx.names); lastSeedFx.x = 195; }
            else { lastSeedFx = floatText(to.x, to.y - 30, `${SP_EN[e.sp]} seed`, RAR_COL[e.rar], 12, 0.9); lastSeedFx.names = [SP_EN[e.sp]]; } // round 8: two seeds printed over each other
            if (e.juicedSp) bagFullText(`Bag full: juiced your cheapest seed (${SP_EN[e.juicedSp]}) +${e.drops} drops`, e.drops);
          } else bagFullText(`Bag full: new ${SP_EN[e.sp]} seed juiced +${e.drops} drops`, e.drops);
          break; }
        case 'juiceSeed': floatText(195, BAG_Y - 8, `${SP_EN[e.sp]} seed juiced +${e.drops} drops`, '#e7d2ff', 13, 1.2); bump('dropPill'); break;
        case 'clawUp': toast(`${CLAW_UI[e.k].nm} Lv ${e.lv}: ${CLAW_UI[e.k].now()}`, 1.6); break;
        case 'sawUp': toast(`${SAW_UI[e.k].nm} Lv ${e.lv}: ${SAW_UI[e.k].now()}`, 1.6); break;
        case 'treeUp': { plotPop[e.plot] = vt; hints().up = true; const q = treePos(e.plot); floatText(q.x, q.y - 26, `Lv ${e.lv}!`, '#c8ff8a', 14, 0.9); break; }
        case 'seedSold': {
          const x = BOX.x + (e.x || BOX.w / 2), y = BOX.y + Math.max(20, e.y || 20); addFx({ kind: 'burst', x, y, rar: 0, dur: 0.4 });
          if (!seedSaidOnce) { seedSaidOnce = true; toast(`The box keeps your best ${L.SEED_CAP} seed capsules. Extra ones sell at ${Math.round(cfg.autoSellPct * 100)}%`, 3); }
          floatText(x, y - 18, `+${fmt(e.coins || 1)}`, '#e8f6ff', 12, 0.9); break; }
        case 'enter':
          if (e.kind === 'cap' && e.id === st.stats.guaranteeId && !giftSaid) { giftSaid = true; giftToast = true; toast(st.auto ? 'Gold seed in the box! Grab it before Auto does' : 'Gold seed in the box! Grab it', 3); }
          break;
        case 'closed': { if (!e.n) { const p = clawPos(); floatText(p.x, p.y - 26, 'Missed!' + (st.claw.byHand && comboWas >= 2 ? '  Combo lost' : ''), '#ffe0e0', 14); if (st.claw.byHand) comboWas = 0; } break; }
        case 'lifted': {
          const p = clawPos(), names = e.lostItems.map(itemName), what = e.lost <= 2 ? names.join(' and ') : `${e.lost} items`;
          const ki = e.keptItems || [], sp1 = ki.find((k) => k.kind !== 'fruit');
          // round 8: "Got 3: white seed + orange + blue seed  coins x2.0" ran off the screen; the seed line under the box names the seeds
          const nSeed = ki.filter((k) => k.kind === 'cap').length, nGold = ki.filter((k) => k.kind === 'gold').length;
          const got = ki.length === 1 ? itemName(ki[0]) + '!' : ki.length && sp1 ? `${ki.length}` + (nSeed ? `, ${nSeed} seed${nSeed > 1 ? 's' : ''}` : '') + (nGold ? `, ${nGold} gold` : '') + '!' : `${e.kept} fruit!`;
          if (ki.some((k) => k.kind === 'gold')) addFx({ kind: 'burst', x: p.x, y: p.y, rar: 3, dur: 0.6 });
          let s2 = !e.lost ? `Got ${got}` : e.kept ? `Got ${e.kept}, ${what} slipped` : `${cap1(what)} slipped!`;
          if (e.byHand && !e.kept && comboWas >= 1) s2 += '  combo -1';
          else if (e.byHand && e.kept && e.combo >= 2) s2 += `  coins x${core.comboMult(e.combo).toFixed(1)}`;
          comboWas = e.byHand ? e.combo : comboWas;
          if (lastGrabFx) { const i = fx.indexOf(lastGrabFx); if (i >= 0) fx.splice(i, 1); } // round 8: two grab lines overlapped. Round 8c: starts at box top + 60 (was 44)
          // so it ends under the claw parked in the middle chute
          lastGrabFx = floatText(p.x, Math.max(p.y - 22, BOX.y + 60), s2, e.lost ? (e.kept ? '#ffe7a0' : '#ff8a7a') : e.combo >= 2 ? '#ffe14d' : '#c8ff8a', 14, e.lost ? 1.3 : 0.9); break; }
        case 'slip': {
          const b = st.box.find((o) => o.id === e.id), p = b ? { x: BOX.x + b.x, y: BOX.y + b.y } : clawPos();
          slipMark.set(e.id, vt); addFx({ kind: 'burst', x: p.x, y: p.y, rar: 0, dur: 0.35 }); break; }
        case 'comboEnd':
          if (comboWas >= 1) floatText(300, BOX.y - 6, `Combo ended: tickets sat full ${L.COMBO_GAP} s`, '#ffe0e0', 11, 1.8);
          comboWas = 0; break;
        case 'rebirth':
          comboWas = 0; for (const k in plotPop) delete plotPop[k]; plotPop[0] = vt; plotPop[3] = vt;
          for (let i = fx.length - 1; i >= 0; i--) if (fx[i].kind === 'text') fx.splice(i, 1);
          rateEma = 0; rateFrom = st.t; rateT = st.t;
          banner('REBIRTH!', `All fruit +${Math.round(e.bonus * 100)}% forever`); bump('lvTag', 'punch');
          break;
        case 'queued': floatText(BOX.x + e.x, BOX.y + pileTop(e.x) - 20, 'next grab', '#e8f6ff', 12, 0.9); break;
        case 'emptyBox': toast('The box is empty: wait for fruit to fall in'); break;
        case 'juice': juiceFrom.set(e.id, clawPos()); break;
        case 'plant': {
          plotPop[e.plot] = vt;
          if (e.sp === 'golden' && !hints().goldTree) { hints().goldTree = true; banner('GOLDEN TREE!', `Every fruit is gold: x${cfg.goldMult} coins`); bump('rate', 'punch'); }
          else { const q = treePos(e.plot); floatText(q.x, q.y - 26, e.swapped ? `Swapped! ${SP_EN[e.swapped.sp]} to bag` : 'Planted!', '#c8ff8a', 13, 1); }
          break; }
        case 'pickUp': { const q = treePos(e.plot); floatText(q.x, q.y - 22, `${SP_EN[e.sp]} Lv ${e.lv} to bag`, '#c8ff8a', 13, 1); newSeedId = st.bag[st.bag.length - 1].id; newSeedT = vt + 1.2; break; }
        case 'coins': {
          earned(e.coins);
          if (lastCoinFx && lastCoinFx.t < 0.3 && lastCoinFx.cheap === e.cheap) { lastCoinFx.n += e.coins; lastCoinFx.s = '+' + fmt(lastCoinFx.n); }
          else { lastCoinFx = floatText(JU.x + JU.w / 2, JU.y - (e.cheap ? 0 : 14), '+' + fmt(e.coins), e.cheap ? '#ffd2c8' : '#ffe14d', e.cheap ? 12 : 16, 1.1); lastCoinFx.n = e.coins; lastCoinFx.cheap = e.cheap; }
          bump('coinPill');
          break;
        }
        case 'buyPlot': { plotPop[e.plot] = vt; const q = treePos(e.plot); floatText(q.x, q.y - 16, 'Plot open!', '#c8ff8a', 13); break; }
        case 'machine': toast(`Seed Machine Lv ${e.lv}: better seeds`, 1.6); break;
        case 'noTicket': toast(`No claw tickets: next in ${clock(core.ticketRegen() - st.regenT)}`); break;
        case 'offline': last.offCoins = e.coins; if (e.secs >= 1) showOffline(e); break;
      }
    }
  }
  function hintStep() { // one-time nudges toward the plot sheet
    if (!hints().up && !sheet && toastT <= 0 && bannerT <= 0 && st.plots.some((p) => p.tree && canUp(p.tree, p.i))) {
      hints().up = true; toast('A green arrow on a tree: you can upgrade it.\nTap the tree.', 3.2);
    }
  }

  // ---------- input (hold, drag to aim, let go to drop) ----------
  function appXY(e) { const r = app.getBoundingClientRect(), s = r.width / 390; return [(e.clientX - r.left) / s, (e.clientY - r.top) / s]; }
  let drag = null, handX = null;
  function inBox(x, y) { return x > BOX.x - 12 && x < BOX.x + BOX.w + 10 && y > BOX.y - 16 && y < BOX.y + BOX.h + 22; }
  const onPlate = (x, y) => x > PLATE.x - 4 && x < PLATE.x + PLATE.w + 6 && y > PLATE.y - 6 && y < PLATE.y + PLATE.h + 4;
  cv.addEventListener('pointerdown', (e) => {
    if (isModal()) return;
    const [x, y] = appXY(e);
    if (onPlate(x, y)) { toggleSheet('clawS'); return; }
    if (x > JU.x + 30 && x < JU.x + JU.w && y > JU.y && y < JU.y + JU.h) { // round 8: the juicer looked tappable and did nothing
      toast(`Juicer: fruit the claw drops in pays full price${core.juiceMult() > 1 ? ` x${core.juiceMult().toFixed(1)}` : ''}.\nWhen the box is full, it sells new fruit at ${Math.round(cfg.autoSellPct * 100)}%.\nJuice press (Claw tab) pays more.`, 3.5); return; }
    if (Math.hypot(x - C.x, y - C.y) < HUB_R + 2) { toggleSheet('sawS'); return; }
    if (inBox(x, y)) {
      if (sheet) closeSheet();
      drag = { mode: 'box', id: e.pointerId }; cv.setPointerCapture(e.pointerId);
      core.aim(x - BOX.x); return;
    }
    const i = plotAt(x, y);
    if (i != null) { plotTap(i); return; }
    if (sheet) closeSheet();
  });
  cv.addEventListener('pointermove', (e) => { if (drag && drag.mode === 'box') core.aim(appXY(e)[0] - BOX.x); });
  const endBox = (e) => { if (!drag || drag.mode !== 'box') return; drag = null; handX = appXY(e)[0] - BOX.x; core.release(handX); handle(core.drain()); };
  cv.addEventListener('pointerup', endBox);
  cv.addEventListener('pointercancel', () => { drag = null; if (st.claw.state === 'aim') st.claw.state = 'idle'; });
  function plotTap(i) {
    const p = st.plots[i];
    if (sel.seed != null && sheet === 'pick' && p.open) { // a bag seed is chosen: plant it here (a tree here swaps into the bag)
      const s = sel.seed; sel.seed = null;
      if (core.plant(i, s)) { handle(core.drain()); writeSave(); }
    }
    sel.plot = i; sel.seed = null; pickMode = false; showPick();
  }
  const gb = $('grabBtn');
  const clawFree = () => st.claw.state === 'idle' || st.claw.state === 'aim';
  gb.addEventListener('pointerdown', (e) => {
    if (isModal()) return;
    const a0 = handX != null ? handX : clawFree() ? st.claw.x : (st.claw.lastX != null ? st.claw.lastX : st.claw.x);
    const [x] = appXY(e); drag = { mode: 'grab', x0: x, aim0: a0 }; gb.setPointerCapture(e.pointerId);
    core.aim(a0);
  });
  gb.addEventListener('pointermove', (e) => { if (drag && drag.mode === 'grab') { const x = drag.aim0 + (appXY(e)[0] - drag.x0); core.aim(x); if (!clawFree()) aimGhost = x; } });
  gb.addEventListener('pointerup', (e) => { if (!drag || drag.mode !== 'grab') return; const x = drag.aim0 + (appXY(e)[0] - drag.x0); drag = null; aimGhost = null; handX = x; core.release(x); handle(core.drain()); });
  gb.addEventListener('pointercancel', () => { drag = null; if (st.claw.state === 'aim') st.claw.state = 'idle'; });
  $('autoBtn').onclick = () => { core.setAuto(!st.auto); toast(st.auto ? `Auto ON: grabs for you, keeps your last ${L.AUTO_KEEP} tickets.\nNew seeds wait ${L.AUTO_SEED_AGE} s for your own grab, unless a plot is empty.\nAuto never plants: that is up to you.` : 'Auto off', 3.6); };
  $('fastBtn').onclick = () => { core.setFast(!st.fast); toast(st.fast ? 'x2 ON: the claw moves twice as fast' : 'x2 off: normal claw speed', 2.2); };

  // ---------- save and offline ----------
  let hiddenAt = 0;
  function writeSave() { if (resetting || !core) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify({ at: hiddenAt || Date.now(), save: core.save() })); } catch (e) { console.error('save failed', e); } }
  function settleAway(since) {
    const secs = (Date.now() - since) / 1000;
    if (secs <= 0) return;
    if (secs < 30) {
      if (!paused()) { let n = Math.round(secs * 60); while (n-- > 0) { core.tick(1 / 60); handle(core.drain()); } }
      return;
    }
    const capped = secs > core.offlineCapH() * 3600;
    core.offline(secs);
    const evs = core.drain(); for (const e of evs) if (e.type === 'offline') { e.capped = capped; e.awaySecs = secs; }
    handle(evs);
  }

  // ---------- loop ----------
  let acc = 0, lastNow = 0;
  function paused() { return isModal(); }
  function advance(dt, cap) {
    if (paused()) { acc = 0; return; }
    acc += dt; let n = 0;
    while (acc >= 1 / 60 && n++ < cap) { acc -= 1 / 60; core.tick(1 / 60); handle(core.drain()); }
  }
  function render(dt) {
    vt += dt;
    if (toastT > 0 && (toastT -= dt) <= 0) clearToast();
    bannerStep(dt); hintStep();
    ctx.clearRect(0, 0, 390, 844);
    if (IMG.grass.naturalWidth) ctx.drawImage(IMG.grass, 0, 0, 390, 844);
    drawField(); drawArm(); drawBoxArt(); drawBox(); drawClaw(); drawJuicer(); drawFlying(); drawBelt(); drawFx(dt);
    hud();
    for (const id of juiceFrom.keys()) if (!st.belt.some((j) => j.it.id === id)) juiceFrom.delete(id);
  }
  function tick(ms) { const dt = ms / 1000; advance(dt, MANUAL ? 1e7 : 30); render(dt); }
  function frame(now) {
    if (hiddenAt) { lastNow = 0; requestAnimationFrame(frame); return; }
    const dt = Math.min(0.1, (now - (lastNow || now)) / 1000); lastNow = now;
    tick(dt * 1000);
    requestAnimationFrame(frame);
  }
  function fit() { const s = Math.min(innerWidth / 390, innerHeight / 844); app.style.transform = `translate(-50%, -50%) scale(${s})`; }
  addEventListener('resize', fit); fit();

  // ---------- boot ----------
  loadAll().then(() => {
    core = L.create({ seed: SEED, geo: GEO }); st = core.st; cfg = core.cfg;
    const raw = FRESH ? null : localStorage.getItem(SAVE_KEY);
    let savedAt = null;
    if (raw) {
      let o = null;
      try { o = JSON.parse(raw); } catch (e) { console.error('save unreadable, starting fresh', e); }
      if (o && core.load(o.save)) { savedAt = o.at; st = core.st; }
    }
    core.drain();
    if (FRESH && !MANUAL) {
      params.delete('fresh'); const q = params.toString();
      history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
      writeSave();
    }
    if (savedAt && !MANUAL) settleAway(savedAt);
    if (!MANUAL) {
      setInterval(writeSave, 4000);
      addEventListener('pagehide', writeSave);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (!hiddenAt) hiddenAt = Date.now(); writeSave(); return; }
        if (!hiddenAt) return;
        const since = hiddenAt; hiddenAt = 0; lastNow = 0; settleAway(since); writeSave();
      });
    }
    window.GAME = {
      get st() { return st; }, core, tick, save: writeSave, handle,
      away(secs) { const capped = secs > core.offlineCapH() * 3600; core.offline(secs); const evs = core.drain(); for (const e of evs) if (e.type === 'offline') { e.capped = capped; e.awaySecs = secs; } handle(evs); },
      get modal() { return sheet; },
      get sel() { return { plot: sel.plot, seed: sel.seed, pickMode }; },
      get fxTexts() { return fx.filter((f) => f.kind === 'text').map((f) => f.s); }, // for the screen checks
      plotXY(i) { return treePos(i); }, bagXY, box: BOX, hub: C, plate: PLATE,
    };
    render(0);
    if (!raw || FRESH) toast('The saws cut ripe fruit into the box.\nGrab it with the claw! Tap a tree to manage it.', 5);
    if (!MANUAL) requestAnimationFrame(frame);
  });
})();
