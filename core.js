// Lucky Juice Claw: rules only (no DOM). Browser: window.LJCore. Node: require('./core.js').
// Field: 3 rings of plots, x1 / x2 / x3 fruit price. An arm with 2 saws
// turns; ripe trees get cut when a saw passes. Fruit flies to the chute and drops into the claw box.
// Box full -> new fruit is sold cheap. Claw: hold + drag to aim, release to drop; items may slip on the way up.
// Round 8: trees no longer star up by themselves and there are no seed cards. Seeds go into a
// seed bag; the player taps a plot to plant, upgrade (coins), pick up or replant it. The saw has its own coin upgrades.
(function (root) {
  'use strict';

  const SPECIES = {
    orange:     { zh: '橙',     rar: 0, value: 10,  grow: 4.8 },
    apple:      { zh: '蘋果',   rar: 0, value: 24,  grow: 5.5 },
    lemon:      { zh: '檸檬',   rar: 1, value: 40,  grow: 6.0 },
    strawberry: { zh: '士多啤梨', rar: 1, value: 55, grow: 6.8 },
    grape:      { zh: '提子',   rar: 2, value: 160, grow: 7.0 },
    cherry:     { zh: '車厘子', rar: 2, value: 220, grow: 7.5 },
    golden:     { zh: '金樹',   rar: 3, value: 60,  grow: 4.8, allGold: true },
  };
  const RARITY = ['white', 'blue', 'purple', 'gold'];
  const RARITY_ZH = ['白', '藍', '紫', '金'];
  const BY_RARITY = [['orange', 'apple'], ['lemon', 'strawberry'], ['grape', 'cherry'], ['golden']];

  // Seed machine level -> capsule rarity weights (white, blue, purple, gold), percent.
  const MACHINE = [
    null,
    // round 8: 30 plots see many more seeds than round 7's 12, so Gold stays rare (the first one is a gift, see guaranteeAt)
    { w: [85, 13, 2, 0],        cost: 200 },
    { w: [75, 20, 4.6, 0.4],    cost: 800 },
    { w: [66, 25, 8.2, 0.8],    cost: 3000 },
    { w: [58, 28, 12.8, 1.2],   cost: 10000 },
    { w: [50, 30, 18.4, 1.6],   cost: 35000 },
    { w: [44, 31, 23, 2],       cost: 120000 },
    { w: [38, 32, 27.5, 2.5],   cost: 400000 },
    { w: [33, 33, 31, 3],       cost: 1500000 },
    { w: [29, 34, 33.5, 3.5],   cost: 5000000 },
    { w: [25, 35, 36, 4],       cost: null },
  ];
  const MACHINE_MAX = MACHINE.length - 1;

  // Three rings. Rings pay x1 / x2 / x3 on every fruit, so moving a strong tree outward pays. A ring opens at an Orchard level,
  // then each plot in it is bought with coins; the k-th plot bought in a ring costs price[k] or base x grow^k.
  const RINGS = [
    { n: 6,  mult: 1, lv: 1, price: [100, 300, 800, 2000] }, // inner: 2 start trees, 4 to buy
    { n: 12, mult: 2, lv: 3, base: 4000,   grow: 1.45 },
    { n: 12, mult: 3, lv: 8, base: 150000, grow: 1.4 },
  ];
  const RING_START = []; { let s = 0; for (const r of RINGS) { RING_START.push(s); s += r.n; } }
  const N_PLOTS = RINGS.reduce((a, r) => a + r.n, 0);
  function ringOf(i) { let r = RINGS.length - 1; while (i < RING_START[r]) r--; return r; }
  const START_TREES = { 0: 'apple', 3: 'orange' };
  function newPlot(i) { const ring = ringOf(i); return { i, ring, k: i - RING_START[ring], open: i in START_TREES, tree: null }; }

  // Trees level up with coins (each level x1.25 on the fruit price). Max level grows with the Orchard
  // level, so the Harvest bar still matters. Cost follows the ring (round 8 sim: a flat price let outer-ring trees run away).
  const LV_MULT = 1.25, UP_K = 5, UP_G = 1.4, TREE_CAP0 = 5, TREE_CAP_STEP = 2;
  function treeCapAt(lv) { return TREE_CAP0 + TREE_CAP_STEP * (lv - 1); }
  // Seeds the claw brings up go into the seed bag. Bag full: the weakest new seed (level 1) is juiced into drops instead.
  const BAG_MAX = 6;
  const DROPS = [1, 3, 8, 20];    // drops for juicing a seed, per rarity: white, blue, purple, gold
  // Saw upgrades, paid with coins. Speed turns the arm and grows
  // the trees faster together (the arm also waters), so every tree's cut cycle gets shorter by the same factor.
  const SAW = {
    speed: { max: 6,  cost: (lv) => 2000 * Math.pow(4, lv) },            // arm and growth x0.9 per level
    sharp: { max: 15, cost: (lv) => Math.round(800 * Math.pow(2, lv)) }, // every fruit +20% per level
    lucky: { max: 5,  cost: (lv) => 3000 * Math.pow(3, lv) },            // gold fruit chance +2 points per level
  };
  // Claw upgrades, paid with drops. Round 8: the box is wide and low, so Bigger box stops at +20.
  const CLAW = {
    tank:   { max: 6,  cost: (lv) => 5 * Math.pow(2, lv) },                  // +3 ticket slots per level
    refill: { max: 6,  cost: (lv) => 6 * Math.pow(2, lv) },                  // a ticket takes 20% less time per level
    grip:   { max: 6,  cost: (lv) => 5 * Math.pow(2, lv) },                  // slip x0.7 per level, 15% -> 10.5% -> 7.4% ... 2%
    big:    { max: 2,  cost: (lv) => Math.round(20 * Math.pow(4, lv)) },     // holds 1 more item and reaches 5 px wider per level
    box:    { max: 4,  cost: (lv) => Math.round(8 * Math.pow(1.8, lv)) },    // +5 box slots per level
    night:  { max: 6,  cost: (lv) => 20 * Math.pow(2, lv) },                 // the orchard works 1 more hour while you are away
    juice:  { max: 30, cost: (lv) => Math.round(15 * Math.pow(1.17, lv)) },  // fruit the claw brings to the juicer pays 20% more per level
  };
  const AUTO_KEEP = 3;            // Auto leaves this many tickets for the player's own grabs
  const AUTO_SEED_AGE = 30;      // ...and leaves a new seed capsule to the player for this many seconds
  // The box keeps at most SEED_CAP capsules waiting (the gift gold seed not counted). One more sells the weakest, oldest one at
  // the box-full price, here and while away.
  const SEED_CAP = 5;
  const OFFLINE_SEEDS = SEED_CAP;
  const GIFT_WAIT = 15;   // Auto leaves the gift gold seed to the player this many seconds
  const CENTRE_PX = 8;    // a hand drop within this many px of an item's centre halves its slip chance
  const CAP_EMPTY = 0.25; // seed capsule chance while one open plot is empty and the bag has nothing to plant there
  const CAP_EMPTY_EACH = 0.12, CAP_EMPTY_MAX = 0.6;
  // Hand combo: each hand grab that keeps something adds 1, up to COMBO_MAX; a hand drop that closes on nothing ends it,
  // so does COMBO_GAP seconds with the ticket tank full and unused; one where everything slips costs one step.
  const COMBO_MAX = 6, COMBO_STEP = 0.2, COMBO_GAP = 20;
  // Rebirth (round 3 to 7 called it Replant; round 8 gives that name to the plot action): from Orchard Lv REBIRTH_LV the
  // player may start a new orchard. Coins, plots, trees, the seed bag, saw upgrades, the seed machine and the orchard level
  // start over; claw upgrades and drops stay. Every Rebirth adds a permanent fruit price bonus:
  // +50% at Orchard Lv 10 and +50% more for each level above it. Round 8 sim: the round 7 rule (sqrt of coins earned) ran away
  // once tree levels compound (x136 fruit after an hour); levels come from fruit cut, which plots and saw speed bound.
  const REBIRTH_LV = 10, REBIRTH_STEP = 0.5;
  function rebirthGainFor(lv) { return lv >= REBIRTH_LV ? REBIRTH_STEP * (lv - REBIRTH_LV + 1) : 0; }

  function defaults() {
    return {
      capChance: 0.12,      // each cut fruit becomes a seed capsule
      goldChance: 0.03,     // each normal fruit becomes a gold fruit (x5)
      goldMult: 5,
      slipChance: 0.15,     // each held item, once, half way up
      ticketMax: 10,
      ticketRegen: 6,       // seconds per ticket
      boxCap: 40,
      autoSellPct: 0.3,
      offlineCapH: 2,
      armRev: 10,           // seconds per full turn, 2 saws
      reachPx: 30,          // the claw takes items whose centre is within this + their radius of the tip
      grabMax: 3,           // the claw takes every item in reach up to this many (+1 per Big claw level, Auto one less)
      guaranteeAt: 45,      // seconds: next cut after this is a gold capsule (once)
      clawSpeed: 1,         // x2 button doubles
      rarityOverride: null, // [w,b,p,g] from the settings panel, replaces the machine table
    };
  }

  function plotAnglesFor() { // clockwise from up, radians
    const out = [];
    RINGS.forEach((r) => { for (let k = 0; k < r.n; k++) out.push((k + 0.5) * Math.PI * 2 / r.n); });
    return out;
  }
  // Geometry (renderer can override before create): box-local px for the claw box.
  function defaultGeo() {
    return {
      box: { w: 272, h: 161 },
      chuteX: 136,          // where fruit enters the box (box-local x)
      juicerX: 252,         // claw carries to here at the top, then items go to the juicer
      plotAngles: plotAnglesFor(),
      itemR: { fruit: 12, gold: 12, cap: 13 },
      clawHalfW: 22, grabR: 30, clawRestY: 18,
    };
  }

  function rngFrom(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(opts) {
    opts = opts || {};
    const cfg = Object.assign(defaults(), opts.cfg || {});
    const geo = Object.assign(defaultGeo(), opts.geo || {});
    geo.plotAngles = plotAnglesFor(); // the rings decide the angles, whatever box size the renderer passes
    const st = {
      t: 0, seed: opts.seed || 12345, coins: opts.coins || 0, totalEarned: 0,
      tickets: cfg.ticketMax, regenT: 0,
      plots: [], bag: [],
      arm: 0,
      box: [], flying: [], belt: [], nextId: 1,
      claw: { x: geo.chuteX, y: geo.clawRestY, state: 'idle', aimX: geo.chuteX, held: [], timer: 0, slipChecked: false, next: null },
      auto: false, fast: false,
      machineLv: 1, drops: 0, clawLv: { tank: 0, refill: 0, grip: 0, big: 0, box: 0, night: 0, juice: 0 },
      sawLv: { speed: 0, sharp: 0, lucky: 0 },
      harvested: 0, questN: 0, questTarget: 60, orchardLv: 1,
      guaranteeDone: false,
      combo: 0, comboAt: -1e9,
      rebirths: 0, fruitBonus: 0, runT0: 0, runEarned0: 0,
      stats: { grabs: 0, grabbed: 0, slips: 0, sold: 0, juiced: 0, caps: 0, firstGoldTreeAt: null, overflow: 0 },
    };
    let rng = rngFrom(st.seed);
    const events = [];
    const emit = (type, data) => events.push(Object.assign({ type, t: st.t }, data || {}));
    function freshOrchard() {
      st.plots = Array.from({ length: N_PLOTS }, (_, i) => newPlot(i));
      for (const k in START_TREES) st.plots[k].tree = newTree(START_TREES[k]);
      st.plots[0].tree.g = 0.55; st.plots[3].tree.g = 0.85; // first cuts come fast
    }
    function newTree(sp, lv) { return { sp, lv: lv || 1, g: 0, age: 0 }; }
    freshOrchard();

    const speedF = () => Math.pow(0.9, st.sawLv.speed);
    const sharpMult = () => 1 + 0.2 * st.sawLv.sharp;
    const goldChanceNow = () => cfg.goldChance + 0.02 * st.sawLv.lucky;
    function fruitMult() { return 1 + st.fruitBonus; } // Rebirth bonus, on every fruit, seed sale and offline coin
    const ringMult = (i) => RINGS[ringOf(i)].mult;
    const baseValue = (sp) => SPECIES[sp].value * (SPECIES[sp].allGold ? cfg.goldMult : 1);
    // price of one plain fruit from this tree on plot i (gold fruit x goldMult on top)
    function treeValue(tr, i) { return SPECIES[tr.sp].value * Math.pow(LV_MULT, (tr.lv || 1) - 1) * (i == null ? 1 : ringMult(i)) * sharpMult() * fruitMult(); }
    function treeGrow(tr) { return SPECIES[tr.sp].grow * speedF(); }
    function visitGap() { return cfg.armRev * speedF() / 2; } // two saws: every plot is passed once per half turn
    // A ripe tree is cut by the next saw pass, so a tree is cut once every whole number of passes.
    // Grow times are kept away from exact multiples of the pass gap (tools/check.cjs checks) so this matches tick().
    function treePeriod(tr) { const gap = visitGap(); return gap * Math.max(1, Math.ceil(treeGrow(tr) / gap - 1e-9)); }
    function treeRate(tr, i) { // coins per second at full (juiced) price, gold fruit counted at their chance
      const g = SPECIES[tr.sp].allGold ? cfg.goldMult : 1 + goldChanceNow() * (cfg.goldMult - 1);
      return treeValue(tr, i) * g / treePeriod(tr);
    }
    function incomeRate() { let r = 0; for (const p of st.plots) if (p.tree) r += treeRate(p.tree, p.i); return r; }
    function treeCap() { return treeCapAt(st.orchardLv); }
    // priced on what the tree's fruit is worth where it stands (ring and all-gold count, global boosts do not), so a level pays
    // back in about UP_K / (LV_MULT - 1) fruit at Lv 1 and slower each level (UP_G > LV_MULT)
    function upgradeCost(tr, i) { return Math.round(baseValue(tr.sp) * (i == null ? 1 : ringMult(i)) * UP_K * Math.pow(UP_G, (tr.lv || 1) - 1)); }
    function upgradeTree(i, n) { // n levels, or as many as coins and the cap allow
      const p = st.plots[i]; if (!p || !p.tree) return 0;
      let done = 0; n = n == null ? 1 : n;
      while (done < n && p.tree.lv < treeCap() && st.coins >= upgradeCost(p.tree, i)) { st.coins -= upgradeCost(p.tree, i); p.tree.lv++; done++; }
      if (done) emit('treeUp', { plot: i, lv: p.tree.lv, n: done });
      return done;
    }
    // claw numbers after upgrades (cfg holds the starting values, the settings panel edits those)
    function ticketMax() { return cfg.ticketMax + 3 * st.clawLv.tank; }
    function ticketRegen() { return cfg.ticketRegen * Math.pow(0.8, st.clawLv.refill); }
    function slipChance() { return Math.max(0.02, cfg.slipChance * Math.pow(0.7, st.clawLv.grip)); }
    function boxCap() { return cfg.boxCap + 5 * st.clawLv.box; }
    function offlineCapH() { return cfg.offlineCapH + st.clawLv.night; }
    function holdMax(lv, auto) { return Math.max(1, cfg.grabMax + (lv == null ? st.clawLv.big : lv) - (auto ? 1 : 0)); }
    function reach(lv) { return cfg.reachPx + 5 * (lv == null ? st.clawLv.big : lv); } // px around the claw tip
    function juiceMult() { return 1 + 0.2 * st.clawLv.juice; }
    function comboMult(n) { return 1 + COMBO_STEP * Math.max(0, (n == null ? st.combo : n) - 1); }
    function clawCost(k) { const u = CLAW[k]; return st.clawLv[k] >= u.max ? null : u.cost(st.clawLv[k]); }
    function upgradeClaw(k) {
      const c = clawCost(k); if (c == null || st.drops < c) return false;
      st.drops -= c; st.clawLv[k]++; emit('clawUp', { k, lv: st.clawLv[k] }); return true;
    }
    function clawLevel() { let s = 1; for (const k in st.clawLv) s += st.clawLv[k]; return s; }
    function sawCost(k) { const u = SAW[k]; return st.sawLv[k] >= u.max ? null : u.cost(st.sawLv[k]); }
    function upgradeSaw(k) {
      const c = sawCost(k); if (c == null || st.coins < c) return false;
      // the arm keeps its angle; growth already done stays done (g is a fraction of the grow time)
      st.coins -= c; st.sawLv[k]++; emit('sawUp', { k, lv: st.sawLv[k] }); return true;
    }
    function sawLevel() { let s = 1; for (const k in st.sawLv) s += st.sawLv[k]; return s; }
    function questReward() { // coins for finishing the harvest bar: grows with the bar, capped at 45 s of income
      return Math.round(Math.min(st.questTarget * 5 * Math.pow(1.6, st.orchardLv - 1), Math.max(300, 45 * incomeRate())));
    }
    function questDrops() { return 4 + 2 * st.orchardLv; }

    // ---- plots ----
    function ringOpen(r) { return st.orchardLv >= RINGS[r].lv; }
    function ringBought(r) { return st.plots.filter((p) => p.ring === r && p.open && !(p.i in START_TREES)).length; }
    function ringPrice(r) {
      const R = RINGS[r], k = ringBought(r);
      if (R.price) return k < R.price.length ? R.price[k] : null;
      return k < R.n ? Math.round(R.base * Math.pow(R.grow, k) / 100) * 100 : null;
    }
    function plotPrice(i) { const p = st.plots[i]; return !p || p.open ? null : ringPrice(p.ring); }
    function buyPlot(i) {
      const p = st.plots[i]; if (!p || p.open || !ringOpen(p.ring)) return false;
      const c = ringPrice(p.ring); if (c == null || st.coins < c) return false;
      st.coins -= c; p.open = true; emit('buyPlot', { plot: i, cost: c }); return true;
    }

    function rarityWeights() { return cfg.rarityOverride || MACHINE[st.machineLv].w; }
    function rollRarity() {
      const w = rarityWeights(); const tot = w.reduce((a, b) => a + b, 0);
      let x = rng() * tot; for (let i = 0; i < 4; i++) { if ((x -= w[i]) < 0) return i; } return 0;
    }

    function makeItem(kind, plot, extra) {
      const tr = plot != null && st.plots[plot].tree;
      const it = Object.assign({ id: st.nextId++, kind, sp: tr ? tr.sp : 'orange', value: tr ? treeValue(tr, plot) : 10, plot, ring: plot != null ? ringOf(plot) : 0 }, extra || {});
      if (kind === 'gold') it.value *= cfg.goldMult;
      it.r = geo.itemR[kind];
      return it;
    }

    // seeds wanted: open empty plots the bag cannot fill yet
    function seedNeed() { return st.plots.filter((q) => q.open && !q.tree).length - st.bag.length; }
    function capChanceNow() {
      const need = seedNeed();
      return need > 0 ? Math.max(cfg.capChance, Math.min(CAP_EMPTY_MAX, CAP_EMPTY + CAP_EMPTY_EACH * (need - 1))) : cfg.capChance;
    }
    function cut(p) {
      const tr = p.tree; const sp = SPECIES[tr.sp];
      tr.g = 0;
      let kind;
      if (!st.guaranteeDone && st.t - st.runT0 >= cfg.guaranteeAt) { kind = 'cap'; st.guaranteeDone = true; }
      else if (rng() < capChanceNow()) kind = 'cap';
      else kind = (sp.allGold || rng() < goldChanceNow()) ? 'gold' : 'fruit';
      const it = makeItem(kind, p.i);
      if (kind === 'cap') { it.rar = (st.guaranteeDone && !st.stats.guaranteeId) ? 3 : rollRarity(); if (it.rar === 3 && !st.stats.guaranteeId) st.stats.guaranteeId = it.id; st.stats.caps++; }
      st.harvested++; st.questN++;
      st.flying.push({ it, plot: p.i, t: 0, dur: 1.3 });
      emit('cut', { plot: p.i, id: it.id, kind, rar: it.rar });
      if (st.questN >= st.questTarget) levelUp();
    }

    function levelUp() {
      const reward = questReward(), drops = questDrops();
      st.coins += reward; st.totalEarned += reward; st.drops += drops;
      st.orchardLv++; st.questN = 0; st.questTarget = Math.round(st.questTarget * 1.25 / 5) * 5;
      const ring = RINGS.findIndex((r) => r.lv === st.orchardLv);
      emit('quest', { reward, drops, lv: st.orchardLv, ring: ring > 0 ? ring : null, treeCap: treeCap() });
    }

    // items taking a box slot: ones in the claw keep their slot until delivered, so a slip can never push the box past the cap
    function freeCount() { return st.box.length; }

    function capValue(it) { return SPECIES[BY_RARITY[it.rar][0]].value * 3 * fruitMult(); }
    function sellToBelt(it, pct, why) {
      const boost = why === 'juice' && it.kind !== 'cap' ? juiceMult() * (it.mult || 1) : 1;
      const coins = Math.max(1, Math.round((it.kind === 'cap' ? capValue(it) * pct : it.value * pct) * boost));
      st.belt.push({ it, t: 0, dur: 1.2, coins, cheap: pct < 1, why });
      if (pct < 1) st.stats.sold++;
      return coins;
    }

    // A new capsule and SEED_CAP waiting in the box: which one is sold. The weakest colour goes first, the oldest of that
    // colour. The gift gold seed and held ones never count.
    function extraSeed(it) {
      const caps = st.box.filter((b) => !b.held && b.kind === 'cap' && b.id !== st.stats.guaranteeId);
      if (caps.length < SEED_CAP) return null;
      return caps.concat([it]).reduce((v, b) => (b.rar < v.rar ? b : v));
    }
    function enterBox(it) {
      if (it.kind === 'cap' && it.id !== st.stats.guaranteeId) {
        const v = extraSeed(it);
        if (v) {
          st.stats.seedsSold = (st.stats.seedsSold || 0) + 1;
          if (v === it) { const c = sellToBelt(it, cfg.autoSellPct, 'full'); emit('seedSold', { id: it.id, rar: it.rar, x: geo.chuteX, y: 10, coins: c }); return; }
          st.box.splice(st.box.indexOf(v), 1); const c = sellToBelt(v, cfg.autoSellPct, 'full'); emit('seedSold', { id: v.id, rar: v.rar, x: v.x, y: v.y, coins: c });
        }
      }
      if (freeCount() >= boxCap()) {
        // full box: new fruit (plain or gold) goes straight to the juicer at the cheap price;
        // a seed capsule gets in and pushes out the oldest plain fruit
        if (it.kind !== 'cap') { sellToBelt(it, cfg.autoSellPct, 'full'); st.stats.overflow++; emit('overflow', { id: it.id }); return; }
        const idx = st.box.findIndex((b) => !b.held && b.kind === 'fruit');
        if (idx >= 0) { const old = st.box.splice(idx, 1)[0]; sellToBelt(old, cfg.autoSellPct, 'full'); st.stats.overflow++; emit('overflow', { id: old.id, pushed: true }); }
        else { sellToBelt(it, cfg.autoSellPct, 'full'); emit('overflow', { id: it.id }); return; }
      }
      it.x = geo.chuteX + (rng() - 0.5) * 16; it.y = -it.r; it.vx = (rng() - 0.5) * 40; it.vy = 120; it.held = false;
      it.fresh = true; it.inAt = st.t;
      st.box.push(it);
      emit('enter', { id: it.id, kind: it.kind });
    }

    // ---- box physics (box-local px, y down) ----
    const G = 900;
    function physics(dt) {
      const W = geo.box.w, H = geo.box.h, items = st.box;
      for (const a of items) {
        if (a.held) continue;
        a.vy += G * dt; a.vx *= 0.995;
        a.x += a.vx * dt; a.y += a.vy * dt;
      }
      for (let it = 0; it < 3; it++) {
        for (let i = 0; i < items.length; i++) {
          const a = items[i];
          for (let j = i + 1; j < items.length; j++) {
            const b = items[j]; if (a.held && b.held) continue;
            const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
            if (d2 >= rr * rr || d2 < 1e-6) continue;
            const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = rr - d;
            if (a.fresh && ny > 0.5 && !b.fresh) a.fresh = false; if (b.fresh && ny < -0.5 && !a.fresh) b.fresh = false;
            const wa = a.held ? 0 : (b.held ? 1 : 0.5), wb = b.held ? 0 : (a.held ? 1 : 0.5);
            a.x -= nx * pen * wa; a.y -= ny * pen * wa; b.x += nx * pen * wb; b.y += ny * pen * wb;
            const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rv < 0) { const imp = -rv * 0.6; a.vx -= nx * imp * wa; a.vy -= ny * imp * wa; b.vx += nx * imp * wb; b.vy += ny * imp * wb; }
          }
        }
        for (const a of items) {
          if (a.held) continue;
          if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx) * 0.3; }
          if (a.x > W - a.r) { a.x = W - a.r; a.vx = -Math.abs(a.vx) * 0.3; }
          if (a.y > H - a.r) { a.y = H - a.r; if (a.vy > 0) a.vy = -a.vy * 0.15; a.vx *= 0.8; a.fresh = false; }
        }
      }
    }

    // ---- claw ----
    function clampX(x) { return Math.max(geo.clawHalfW, Math.min(geo.box.w - geo.clawHalfW, x)); }
    function canGrab() { return st.claw.state === 'idle' && st.tickets >= 1; }
    function aim(x) { if (st.claw.state === 'idle' || st.claw.state === 'aim') { st.claw.aimX = clampX(x); st.claw.state = 'aim'; } }
    // byHand: the player's own grab (counts for the combo); Auto calls with false
    function release(x, byHand) {
      const c = st.claw;
      if (c.state !== 'aim' && c.state !== 'idle') { // claw still busy: this grab goes next (one in line), Auto waits for it
        if (st.tickets < 1) { emit('noTicket'); return false; }
        c.next = x != null ? clampX(x) : (c.lastX != null ? c.lastX : c.aimX); c.nextHand = !!byHand; emit('queued', { x: c.next }); return true;
      }
      if (x != null) c.aimX = clampX(x);
      if (st.tickets < 1) { c.state = 'idle'; emit('noTicket'); return false; }
      if (!st.box.some((b) => !b.held)) { c.state = 'idle'; emit('emptyBox'); return false; } // nothing to grab: keep the ticket
      st.tickets -= 1; st.stats.grabs++; c.lastX = c.aimX; c.byHand = !!byHand;
      if (byHand) st.stats.handGrabs = (st.stats.handGrabs || 0) + 1;
      c.state = 'move'; c.held = []; c.slipChecked = false;
      emit('grab', { x: c.aimX, byHand: !!byHand });
      return true;
    }
    function falling(b) { return !!b.fresh; }
    function topBelow(x) { // y of the highest free item surface under the claw column
      let top = geo.box.h;
      for (const b of st.box) if (!b.held && !falling(b) && Math.abs(b.x - x) < geo.clawHalfW * 0.9 + b.r * 0.5) top = Math.min(top, b.y - b.r);
      return top;
    }
    // what the claw closes on at (x, y): items within reach, nearest first. A hand grab ranks a seed capsule 10 px nearer
    function grabCands(x, y, byHand) {
      return st.box.filter((b) => !b.held && !falling(b)).map((b) => ({ b, d: Math.hypot(b.x - x, b.y - (y + 6)) }))
        .filter((o) => o.d < reach() + o.b.r).map((o) => ({ b: o.b, d: o.d, k: o.d - (byHand && o.b.kind === 'cap' ? 10 : 0) }))
        .sort((p, q) => p.k - q.k);
    }
    function previewGrab(x) {
      x = clampX(x); const y = Math.min(geo.box.h - 8, topBelow(x) + 10);
      return { y, items: grabCands(x, y, true).slice(0, holdMax()).map((o) => o.b) };
    }
    function clawStep(dt) {
      const c = st.claw, sp = cfg.clawSpeed * (st.fast ? 2 : 1);
      const H = geo.box.h;
      switch (c.state) {
        case 'idle': case 'aim': {
          const d = c.aimX - c.x; c.x += Math.sign(d) * Math.min(Math.abs(d), 900 * dt);
          c.y += (geo.clawRestY - c.y) * Math.min(1, dt * 10);
          break;
        }
        case 'move': {
          const d = c.aimX - c.x; c.x += Math.sign(d) * Math.min(Math.abs(d), 700 * dt * sp);
          if (Math.abs(d) < 1) { c.state = 'drop'; }
          break;
        }
        case 'drop': {
          c.y += 300 * dt * sp;
          const stop = Math.min(H - 8, topBelow(c.x) + 10);
          if (c.y >= stop) { c.y = stop; c.state = 'close'; c.timer = 0.28; emit('touch', { x: c.x, y: c.y }); }
          break;
        }
        case 'close': {
          c.timer -= dt * sp;
          if (c.timer <= 0) {
            const cand = grabCands(c.x, c.y, c.byHand);
            const n = Math.min(holdMax(null, !c.byHand), cand.length);
            c.held = cand.slice(0, n).map((o, k) => { o.b.held = true; o.b.byHand = !!c.byHand; o.b.centred = !!c.byHand && Math.abs(o.b.x - c.x) <= CENTRE_PX; o.b.hx = (k - (n - 1) / 2) * 15; o.b.hy = 10 + (k === 1 ? 6 : 0); return o.b; });
            st.stats.grabbed += c.held.length;
            if (c.byHand && !n) st.combo = 0;
            c.state = 'rise';
            emit('closed', { n: c.held.length, ids: c.held.map((b) => b.id) });
          }
          break;
        }
        case 'rise': {
          c.y -= 240 * dt * sp;
          if (!c.slipChecked && c.y < H * 0.45) {
            c.slipChecked = true;
            const keep = [], lost = [], had = c.held.length;
            for (const b of c.held) {
              const ch = b.slipped ? 0 : slipChance() * (b.centred ? 0.5 : 1);
              if (b.id !== st.stats.guaranteeId && rng() < ch) { b.held = false; b.fresh = true; b.slipped = true; b.vx = (rng() - 0.5) * 60; b.vy = 0; st.stats.slips++; lost.push({ id: b.id, kind: b.kind, rar: b.rar, sp: b.sp }); emit('slip', { id: b.id, kind: b.kind, rar: b.rar, sp: b.sp }); }
              else keep.push(b);
            }
            c.held = keep;
            let mult = 1;
            if (c.byHand && had) {
              if (keep.length) { st.combo = Math.min(COMBO_MAX, st.combo + 1); st.comboAt = st.t; mult = comboMult(); st.stats.bestCombo = Math.max(st.stats.bestCombo || 0, st.combo); }
              else { st.combo = Math.max(0, st.combo - 1); st.comboAt = st.t; }
              for (const b of keep) b.mult = mult;
            }
            if (had) emit('lifted', { kept: keep.length, lost: had - keep.length, lostItems: lost, keptItems: keep.map((b) => ({ id: b.id, kind: b.kind, rar: b.rar, sp: b.sp })), byHand: !!c.byHand, combo: c.byHand ? st.combo : 0, mult });
          }
          if (c.y <= geo.clawRestY) { c.y = geo.clawRestY; c.state = c.held.length ? 'carry' : 'return'; }
          break;
        }
        case 'carry': {
          const d = geo.juicerX - c.x; c.x += Math.sign(d) * Math.min(Math.abs(d), 600 * dt * sp);
          if (Math.abs(d) < 1) {
            for (const b of c.held) { const i = st.box.indexOf(b); if (i >= 0) st.box.splice(i, 1); deliver(b); }
            c.held = []; c.state = 'return';
          }
          break;
        }
        case 'return': {
          const tx = st.auto ? c.x : geo.chuteX; const d = tx - c.x; c.x += Math.sign(d) * Math.min(Math.abs(d), 600 * dt * sp);
          c.aimX = c.x;
          if (Math.abs(d) < 1) {
            c.state = 'idle';
            if (c.next != null) { const nx = c.next, hand = c.nextHand; c.next = null; c.nextHand = false; c.aimX = nx; release(null, hand); }
          }
          break;
        }
      }
      for (const b of c.held) { b.x = c.x + b.hx; b.y = c.y + b.hy; b.vx = 0; b.vy = 0; }
    }

    function deliver(b) {
      st.stats.delivered = (st.stats.delivered || 0) + 1;
      if (b.kind === 'cap') openCapsule(b);
      else { sellToBelt(b, 1, 'juice'); st.stats.juiced++; emit('juice', { id: b.id, kind: b.kind, sp: b.sp }); }
    }

    // ---- seed bag ----
    // A capsule the claw brings up opens into a seed of its colour; the seed goes into the bag (no card). Bag full: of the level-1 seeds in the bag and the new one, the lowest-value one is
    // juiced into drops. Trees you picked up (level 2 and up) and the gift gold seed are never juiced by themselves.
    const rarOf = (sp) => SPECIES[sp].rar;
    function openCapsule(b) {
      const pool = BY_RARITY[b.rar]; const sp = pool[Math.floor(rng() * pool.length)];
      const gift = b.id === st.stats.guaranteeId;
      const seed = { id: b.id, sp, lv: 1, gift };
      let juiced = null;
      if (st.bag.length >= BAG_MAX) {
        let cands = st.bag.filter((s) => s.lv === 1 && !s.gift).concat(gift ? [] : [seed]);
        if (!cands.length) cands = st.bag.filter((s) => !s.gift); // the gift into a bag of picked-up trees: the bag still holds 6
        if (cands.length) juiced = cands.reduce((v, s) => (baseValue(s.sp) < baseValue(v.sp) ? s : v));
      }
      if (juiced) {
        const d = DROPS[rarOf(juiced.sp)]; st.drops += d;
        if (juiced !== seed) { st.bag.splice(st.bag.indexOf(juiced), 1); st.bag.push(seed); }
        emit('seed', { id: b.id, sp, rar: b.rar, byHand: !!b.byHand, gift, into: juiced === seed ? 'drops' : 'bag', juicedSp: juiced.sp, drops: d });
      } else {
        st.bag.push(seed);
        emit('seed', { id: b.id, sp, rar: b.rar, byHand: !!b.byHand, gift, into: 'bag' });
      }
    }
    // plant bag seed s on plot i. A tree already there goes into the bag in its place (the plot's "Replant")
    function plant(i, s) {
      const p = st.plots[i], seed = st.bag[s];
      if (!p || !p.open || !seed) return false;
      const old = p.tree;
      p.tree = newTree(seed.sp, seed.lv); p.tree.g = 0.6;
      if (old) st.bag[s] = { id: st.nextId++, sp: old.sp, lv: old.lv, gift: false };
      else st.bag.splice(s, 1);
      if (seed.sp === 'golden' && st.stats.firstGoldTreeAt == null) st.stats.firstGoldTreeAt = st.t;
      emit('plant', { plot: i, sp: seed.sp, lv: seed.lv, swapped: old ? { sp: old.sp, lv: old.lv } : null });
      return true;
    }
    function pickUp(i) { // the tree, with its level, goes into the bag; the plot is empty
      const p = st.plots[i]; if (!p || !p.tree || st.bag.length >= BAG_MAX) return false;
      st.bag.push({ id: st.nextId++, sp: p.tree.sp, lv: p.tree.lv, gift: false });
      emit('pickUp', { plot: i, sp: p.tree.sp, lv: p.tree.lv });
      p.tree = null; return true;
    }
    function juiceSeed(s) {
      const seed = st.bag[s]; if (!seed) return 0;
      const d = DROPS[rarOf(seed.sp)]; st.drops += d; st.bag.splice(s, 1);
      emit('juiceSeed', { sp: seed.sp, lv: seed.lv, drops: d }); return d;
    }

    function runEarned() { return st.totalEarned - st.runEarned0; }
    function canRebirth() { return st.orchardLv >= REBIRTH_LV; }
    function rebirthGain() { return canRebirth() ? rebirthGainFor(st.orchardLv) : 0; }
    function rebirth() {
      const gain = rebirthGain(); if (!gain) return false;
      const earned = runEarned();
      st.rebirths++; st.fruitBonus = Math.round((st.fruitBonus + gain) * 100) / 100;
      st.coins = 0; freshOrchard(); st.bag = [];
      st.box = []; st.flying = []; st.belt = [];
      Object.assign(st.claw, { x: geo.chuteX, y: geo.clawRestY, state: 'idle', aimX: geo.chuteX, held: [], timer: 0, slipChecked: false, next: null, nextHand: false, lastX: null });
      st.machineLv = 1; st.orchardLv = 1; st.questN = 0; st.questTarget = 60; st.combo = 0;
      st.sawLv = { speed: 0, sharp: 0, lucky: 0 };
      st.guaranteeDone = false; st.stats.guaranteeId = null;
      st.runT0 = st.t; st.runEarned0 = st.totalEarned; st.tickets = ticketMax(); st.regenT = 0;
      emit('rebirth', { gain, bonus: st.fruitBonus, n: st.rebirths, earned });
      return true;
    }
    function machineCost() { return MACHINE[st.machineLv].cost; }
    function upgradeMachine() {
      const c = machineCost(); if (c == null || st.coins < c) return false;
      st.coins -= c; st.machineLv++; emit('machine', { lv: st.machineLv }); return true;
    }

    // ---- auto aim: settled, reachable item whose neighbourhood is worth the most ----
    // Auto goes for fruit; seed capsules are for the player's own hand, except the gift gold seed after GIFT_WAIT s,
    // seeds left for AUTO_SEED_AGE s, and any seed while a plot waits for one
    let topFruit = 1;
    const oldSeed = (b) => b.inAt == null || st.t - b.inAt >= AUTO_SEED_AGE;
    let wantSeed = false;
    const giftItem = () => (st.stats.guaranteeId != null ? st.box.find((b) => b.id === st.stats.guaranteeId && !b.held) : null);
    const giftReady = (g) => !!g && st.t - (g.inAt == null ? -1e9 : g.inAt) >= GIFT_WAIT;
    const score = (b) => (b.kind === 'cap'
      ? (b.id === st.stats.guaranteeId ? (giftReady(b) ? 100000 : 0) : wantSeed ? topFruit * (2 + b.rar) : oldSeed(b) ? topFruit : 0.5)
      : b.value);
    function giftInBox() { return giftReady(giftItem()); }
    function autoTarget() {
      const free = st.box.filter((b) => !b.held && !b.fresh && Math.abs(b.vx) < 40 && b.y > 0); if (!free.length) return null;
      topFruit = Math.max(1, ...free.filter((b) => b.kind !== 'cap').map((b) => b.value));
      wantSeed = seedNeed() > 0;
      const gift = giftItem(), wait = gift && !giftReady(gift);
      let best = null, bestS = -1;
      for (const b of free) {
        const covered = free.some((o) => o !== b && o.y < b.y - 4 && Math.abs(o.x - b.x) < (o.r + b.r) * 0.75);
        if (covered) continue;
        if (wait && Math.hypot(gift.x - b.x, gift.y - b.y) < reach() + gift.r + b.r) continue;
        let s = score(b);
        for (const o of free) if (o !== b && Math.hypot(o.x - b.x, o.y - b.y) < reach() + o.r) s += 0.5 * score(o);
        if (s > bestS) { bestS = s; best = b; }
      }
      return best ? best.x : null;
    }

    function tick(dt) {
      st.t += dt;
      const tmax = ticketMax(), regen = ticketRegen();
      if (st.tickets < tmax) { st.regenT += dt; while (st.regenT >= regen && st.tickets < tmax) { st.regenT -= regen; st.tickets++; } }
      else st.regenT = 0;
      for (const p of st.plots) if (p.tree) { p.tree.age += dt; if (p.tree.g < 1) p.tree.g = Math.min(1, p.tree.g + dt / treeGrow(p.tree)); }
      const prev = st.arm; st.arm += (Math.PI * 2 / (cfg.armRev * speedF())) * dt;
      for (const off of [0, Math.PI]) {
        const a0 = prev + off, a1 = st.arm + off;
        for (const p of st.plots) {
          if (!p.tree || p.tree.g < 1) continue;
          const ang = geo.plotAngles[p.i];
          const k = Math.ceil((a0 - ang) / (Math.PI * 2)); const hit = ang + k * Math.PI * 2;
          if (hit > a0 && hit <= a1) cut(p);
        }
      }
      if (st.arm > Math.PI * 4) st.arm -= Math.PI * 2;
      // the chute holds new fruit while the claw is going down and closing, so nothing lands on the aimed item
      const gate = st.claw.state === 'drop' || st.claw.state === 'close';
      for (let i = st.flying.length - 1; i >= 0; i--) { const f = st.flying[i]; f.t = Math.min(f.t + dt, gate ? f.dur : 1e9); if (f.t >= f.dur && !gate) { st.flying.splice(i, 1); enterBox(f.it); } }
      for (let i = st.belt.length - 1; i >= 0; i--) { const j = st.belt[i]; j.t += dt; if (j.t >= j.dur) { st.belt.splice(i, 1); st.coins += j.coins; st.totalEarned += j.coins; if (j.cheap) st.stats.cheapCoins = (st.stats.cheapCoins || 0) + j.coins; emit('coins', { coins: j.coins, cheap: j.cheap, kind: j.it.kind }); } }
      if (st.combo && st.tickets < ticketMax()) st.comboAt += dt; // the combo clock runs only while the ticket tank sits full
      if (st.combo && st.t - st.comboAt > COMBO_GAP && (st.claw.state === 'idle' || st.claw.state === 'aim')) { st.combo = 0; emit('comboEnd', { why: 'full' }); }
      if (st.auto && canGrab() && st.claw.next == null && (st.tickets > AUTO_KEEP || giftInBox())) { const x = autoTarget(); if (x != null) { st.claw.aimX = clampX(x); release(null, false); } }
      clawStep(dt);
      physics(dt);
    }

    // Offline: trees keep cutting, box fills first, the rest is sold cheap. Tickets refill. Seeds stay in the box
    // (at most SEED_CAP); nothing opens, plants or levels up while you are away.
    function offline(secs) {
      secs = Math.max(0, Math.min(secs, offlineCapH() * 3600));
      const res = { secs, fruits: 0, toBox: 0, sold: 0, coins: 0, caps: 0, seedsSold: 0, seedCoins: 0 };
      if (secs < 1) return res;
      for (const p of st.plots) {
        if (!p.tree) continue;
        const n = Math.floor(secs / treePeriod(p.tree));
        for (let k = 0; k < n; k++) {
          res.fruits++; st.harvested++;
          let kind = rng() < cfg.capChance ? 'cap' : ((SPECIES[p.tree.sp].allGold || rng() < goldChanceNow()) ? 'gold' : 'fruit');
          const it = makeItem(kind, p.i); if (kind === 'cap') { it.rar = rollRarity(); res.caps++; }
          const put = () => { it.x = 20 + rng() * (geo.box.w - 40); it.y = geo.box.h - 20 - rng() * geo.box.h * 0.6; it.vx = 0; it.vy = 0; it.held = false; it.inAt = st.t; st.box.push(it); res.toBox++; };
          const cheap = (x) => Math.max(1, Math.round((x.kind === 'cap' ? capValue(x) : x.value) * cfg.autoSellPct));
          if (kind === 'cap') {
            const v = extraSeed(it);
            if (v) { const c = cheap(v); res.seedsSold++; res.sold++; res.coins += c; res.seedCoins += c; if (v === it) continue; st.box.splice(st.box.indexOf(v), 1); }
          }
          if (freeCount() < boxCap()) put();
          else if (kind === 'cap') {
            const idx = st.box.findIndex((b) => !b.held && b.kind === 'fruit');
            if (idx >= 0) { const old = st.box.splice(idx, 1)[0]; res.sold++; res.coins += cheap(old); put(); }
            else { res.sold++; res.coins += cheap(it); }
          } else { res.sold++; res.coins += cheap(it); }
        }
      }
      st.coins += res.coins; st.totalEarned += res.coins;
      st.questN = Math.min(st.questN + res.fruits, st.questTarget - 1);
      st.tickets = ticketMax(); st.regenT = 0;
      emit('offline', res);
      return res;
    }

    function drain() { return events.splice(0, events.length); }
    function save() { return JSON.stringify({ v: 2, st, cfg }); }
    function load(json) {
      const o = JSON.parse(json); if (!o || o.v !== 2) return false; // round 7 saves (stars, cards) start over
      Object.assign(st, o.st); Object.assign(cfg, o.cfg); rng = rngFrom(st.seed + Math.floor(st.t * 1000));
      for (const k in CLAW) if (st.clawLv[k] == null) st.clawLv[k] = 0;
      for (const k in SAW) if (st.sawLv[k] == null) st.sawLv[k] = 0;
      st.claw.state = 'idle'; st.claw.next = null; for (const b of st.box) b.held = false; st.claw.held = [];
      return true;
    }

    return {
      st, cfg, geo, tick, drain, aim, canGrab,
      release(x) { return release(x, true); }, // the player's grab; Auto grabs inside tick()
      previewGrab, comboMult, fruitMult, runEarned, canRebirth, rebirthGain, rebirth, buyPlot, plotPrice, ringPrice, ringOpen, ringOf,
      plant, pickUp, juiceSeed, upgradeTree, upgradeCost, treeCap, upgradeMachine, machineCost, offline,
      incomeRate, treeRate, treePeriod, treeValue, treeGrow, visitGap, rarityWeights, autoTarget, save, load, freeCount, seedNeed,
      ticketMax, ticketRegen, slipChance, juiceMult, holdMax, reach, capChanceNow, clawCost, upgradeClaw, clawLevel,
      sawCost, upgradeSaw, sawLevel, speedF, sharpMult, goldChanceNow, questReward, questDrops, boxCap, offlineCapH, baseValue,
      setAuto(v) { st.auto = !!v; }, setFast(v) { st.fast = !!v; },
    };
  }

  const api = { create, SPECIES, RARITY, RARITY_ZH, BY_RARITY, MACHINE, MACHINE_MAX, RINGS, RING_START, N_PLOTS, START_TREES, ringOf,
    LV_MULT, UP_K, UP_G, TREE_CAP0, TREE_CAP_STEP, treeCapAt, BAG_MAX, DROPS, SAW, CLAW, AUTO_KEEP, AUTO_SEED_AGE, OFFLINE_SEEDS, SEED_CAP,
    GIFT_WAIT, CENTRE_PX, CAP_EMPTY, CAP_EMPTY_EACH, CAP_EMPTY_MAX, COMBO_MAX, COMBO_STEP, COMBO_GAP, REBIRTH_LV, REBIRTH_STEP,
    rebirthGainFor, defaults, defaultGeo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LJCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
