// WarBreach — Update 8.0 "Field Engineering": build in battle. Kills earn Supplies; spend them on
// temporary field structures dropped anywhere on the map: barricades, mine clusters, field turrets,
// flak nests and ammo caches. They last for the battle and never touch the base.
'use strict';

/* ================= Supplies ================= */
function fieldUnlocked() { return hqLevel() >= FIELD.hq; }
function fieldActive() { return !!(B && B.field && !B.over); }
function fieldStart() {
  B.field = null;
  if (!fieldUnlocked()) return;
  B.field = { supplies: B.practice ? FIELD.practiceStart : FIELD.start, built: {}, pick: null, earned: 0, spent: 0, placed: 0 };
  if (!S.fieldTip) { // first battle with field engineering: point at the button once
    S.fieldTip = true;
    const b0 = B; setTimeout(() => { if (B === b0 && !B.over) banner('New: field engineering', 'Kills earn supplies. Tap the hammer on the troop bar to build in battle'); }, 3200);
  }
}
function fieldEarn(n) {
  if (!fieldActive() || !(n > 0)) return;
  B.field.supplies += n; B.field.earned += n;
}
function fieldPrice(type) {
  const it = FIELD.items.find(i => i.type === type);
  return Math.round(it.cost * (1 + FIELD.growth * ((B && B.field && B.field.built[type]) || 0)));
}
function fieldMax() { return Math.min(FIELD.max, 6 + hqLevel()); }
function fieldStanding() { return S.buildings.filter(b => DEFS[b.type].field && !b._dead).length; }

/* ================= Placement ================= */
function fieldFree(x, y) {
  return x >= 1 && y >= 1 && x <= MAP_W - 2 && y <= MAP_H - 2 && !buildingAtTile(x, y) && !obstacleAt(x, y);
}
// Tiles for an order: barricades line up across the enemy's way to the Command Center,
// mines scatter around the spot, single structures take the nearest free tile.
function fieldTiles(it, w) {
  const tx = Math.floor(w.x / TILE), ty = Math.floor(w.y / TILE);
  const near = (px, py, taken) => {
    let best = null, bd = Infinity;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = px + dx, y = py + dy, d = dx * dx + dy * dy;
      if (d < bd && fieldFree(x, y) && !taken.some(t => t.x === x && t.y === y)) { bd = d; best = { x, y }; }
    }
    return best;
  };
  const out = [];
  if (it.type === 'fieldwall') {
    const h = centerOf(hq()), across = Math.abs(h.x - w.x) >= Math.abs(h.y - w.y); // road runs east-west: line goes north-south
    for (const k of [0, -1, 1]) { const x = tx + (across ? 0 : k), y = ty + (across ? k : 0); if (fieldFree(x, y)) out.push({ x, y }); }
    if (!out.length) { const p = near(tx, ty, out); if (p) out.push(p); }
  } else {
    for (let i = 0; i < it.n; i++) { const p = near(tx, ty, out); if (p) out.push(p); }
  }
  return out;
}
// Returns a reason string when the order cannot go ahead, or null.
function fieldBlock(it, w) {
  if (!fieldActive()) return 'Field engineering is not available';
  if (B.phase === 'lost' || B.phase === 'won') return 'The battle is over';
  if (B.field.supplies < fieldPrice(it.type)) return `Needs ${fieldPrice(it.type)} supplies`;
  if (fieldStanding() + it.n > fieldMax()) return `At most ${fieldMax()} field structures at once`;
  if (w && jammedAt(w.x, w.y)) return 'Signal jammed. Destroy the Jammer Truck first';
  return null;
}
function placeField(type, w) {
  const it = FIELD.items.find(i => i.type === type);
  if (!it) return 0;
  const why = fieldBlock(it, w);
  if (why) { toast(why, 'bad'); Sound.play('error'); return 0; }
  const tiles = fieldTiles(it, w);
  if (!tiles.length) { toast('No room there', 'bad'); Sound.play('error'); return 0; }
  const price = fieldPrice(type), L = Math.min(DEFS[type].max, hqLevel());
  B.field.supplies -= price; B.field.spent += price;
  B.field.built[type] = (B.field.built[type] || 0) + 1;
  for (const p of tiles) {
    const hp = Math.round(statsFor(type, L).hp * (1 + researchBonus('armor')));
    const b = { id: S.nextId++, type, x: p.x, y: p.y, level: L, job: null, stored: 0, baseAngle: Math.random() * 6, angle: 0,
      _hp: hp, _maxhp: hp, _dead: false, _cd: 0.4, _tgt: null };
    S.buildings.push(b);
    const c = centerOf(b);
    for (let i = 0; i < 6; i++) particles.push({ x: c.x + (Math.random() - 0.5) * 20, y: c.y, vx: (Math.random() - 0.5) * 30, vy: -25, g: 0, life: 0.6, max: 0.6, r: 4, grow: 6, color: 'smoke' });
  }
  rebuildGrid(); B.flowDirty = true; computeAuras();
  B.field.placed += tiles.length;
  S.stats.fieldBuilt = (S.stats.fieldBuilt || 0) + tiles.length;
  orderEvent('field', tiles.length);
  B.fx.push({ kind: 'ring', x: w.x, y: w.y, r: 26, life: 0.5, max: 0.5, color: '242,182,50' });
  Sound.play('build');
  return tiles.length;
}

/* ================= Battle UI: the Build button and its menu ================= */
const FIELD_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 16l7-7 2 2-7 7H3z" fill="currentColor"/><path d="M11 3l6 6-2 2-6-6z" fill="currentColor"/></svg>';
function fieldButtonHTML() {
  if (!fieldActive()) return '';
  return `<button class="dp dp-cmd dp-field" data-dp="field" aria-label="Field engineering: build in battle"><span class="dp-ico">${FIELD_ICON}</span><span class="dp-l" data-field-sup>${Math.floor(B.field.supplies)}</span></button>`;
}
function fieldMenuEl() {
  let el = document.getElementById('field-menu');
  if (!el) { el = document.createElement('div'); el.id = 'field-menu'; el.className = 'field-menu'; el.hidden = true; document.body.appendChild(el); el.addEventListener('click', onFieldMenu); }
  return el;
}
function openFieldMenu() {
  if (!fieldActive()) return;
  const el = fieldMenuEl();
  el.innerHTML = `<div class="fm-head"><b>Field engineering</b><span>${Math.floor(B.field.supplies)} supplies · ${fieldStanding()}/${fieldMax()} standing</span></div>
    <div class="fm-row">${FIELD.items.map(it => { const p = fieldPrice(it.type), ok = !fieldBlock(it); return `<button class="fm-item ${ok ? '' : 'off'} ${B.field.pick === it.type ? 'on' : ''}" data-fm="${it.type}"><b>${it.name}</b><span>${it.desc}</span><i>${p}</i></button>`; }).join('')}</div>`;
  el.hidden = false;
}
function closeFieldMenu() { const el = document.getElementById('field-menu'); if (el) el.hidden = true; }
function onFieldMenu(e) {
  const btn = e.target.closest('[data-fm]');
  if (!btn || !fieldActive()) return;
  const it = FIELD.items.find(i => i.type === btn.dataset.fm);
  const why = fieldBlock(it);
  if (why) { toast(why, 'bad'); Sound.play('error'); return; }
  clearDeployPick();
  B.field.pick = it.type;
  B.targeting = 'field:' + it.type;
  document.body.classList.add('targeting');
  closeFieldMenu();
  banner(it.name, `Tap the map to place it · ${fieldPrice(it.type)} supplies`);
  Sound.play('click');
}
function toggleFieldMenu() {
  const el = fieldMenuEl();
  if (!el.hidden) { closeFieldMenu(); return; }
  if (B.targeting && B.targeting.startsWith('field:')) cancelFieldPick();
  openFieldMenu();
}
function cancelFieldPick() {
  if (!B) return;
  if (B.field) B.field.pick = null;
  if (B.targeting && B.targeting.startsWith('field:')) { B.targeting = null; document.body.classList.remove('targeting'); $('#banner').hidden = true; }
}
function fieldTap(w) {
  const type = B.targeting.slice(6);
  B.targeting = null; document.body.classList.remove('targeting'); $('#banner').hidden = true;
  if (B.field) B.field.pick = null;
  placeField(type, w);
}
let fieldHudKey = '';
function updateFieldHUD() {
  if (!B || !B.field) return;
  const n = Math.floor(B.field.supplies), key = `${n}|${fieldStanding()}`;
  if (key === fieldHudKey) return;
  fieldHudKey = key;
  const s = document.querySelector('[data-field-sup]');
  if (s) s.textContent = n;
  const btn = document.querySelector('.dp-field');
  if (btn) btn.classList.toggle('ready', FIELD.items.some(it => !fieldBlock(it)));
  const el = document.getElementById('field-menu');
  if (el && !el.hidden) openFieldMenu();
}

/* ================= Art ================= */
DRAW.fieldwall = function (ctx, b) {
  const x = b.x * TILE, y = b.y * TILE;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 4, y + 10, TILE - 6, TILE - 10);
  box(ctx, x + 3, y + 8, TILE - 6, TILE - 12, 9, '#8c7a52', '#5f533a', 3);
  ctx.strokeStyle = '#4a4030'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + 6, y + 10); ctx.lineTo(x + TILE - 6, y + TILE - 8); ctx.moveTo(x + TILE - 6, y + 10); ctx.lineTo(x + 6, y + TILE - 8); ctx.stroke();
  ctx.fillStyle = '#6b7178'; ctx.fillRect(x + 4, y + 4, TILE - 8, 4);
};
function fieldGun(ctx, b, body, barrel) {
  const x = b.x * TILE, y = b.y * TILE, cx = x + TILE / 2, cy = y + TILE / 2 - 3;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(cx + 2, cy + 8, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b2a24'; ctx.lineWidth = 2;
  for (const a of [0.5, 2.6, 4.7]) { ctx.beginPath(); ctx.moveTo(cx, cy + 2); ctx.lineTo(cx + Math.cos(a) * 12, cy + 2 + Math.sin(a) * 8); ctx.stroke(); }
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(b.angle || 0);
  ctx.fillStyle = '#17130f'; ctx.fillRect(3, -1.6, barrel, 3.2);
  ctx.fillStyle = body; rr(ctx, -6, -6, 12, 12, 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(ctx, -5, -5, 10, 4, 2); ctx.fill();
  if (b._flash > 0) { ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(barrel + 4, 0, 3, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}
DRAW.fieldturret = function (ctx, b) { fieldGun(ctx, b, '#5c6a3a', 13); };
DRAW.flaknest = function (ctx, b) {
  const x = b.x * TILE, y = b.y * TILE;
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ctx.fillStyle = i % 2 ? '#8a7a55' : '#9b8a62'; ctx.beginPath(); ctx.ellipse(x + TILE / 2 + Math.cos(a) * 13, y + TILE / 2 + 2 + Math.sin(a) * 9, 5, 3.4, a, 0, Math.PI * 2); ctx.fill(); }
  fieldGun(ctx, b, '#56636c', 16);
};
DRAW.fieldmine = function (ctx, b) {
  const cx = b.x * TILE + TILE / 2, cy = b.y * TILE + TILE / 2;
  ctx.fillStyle = 'rgba(60,48,30,0.55)'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a3f33'; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = Math.sin(tSec * 4 + b.id) > 0 ? '#e0503a' : '#5a1810'; ctx.beginPath(); ctx.arc(cx, cy - 1, 1.6, 0, Math.PI * 2); ctx.fill();
};
DRAW.ammocache = function (ctx, b) {
  const x = b.x * TILE, y = b.y * TILE;
  box(ctx, x + 5, y + 12, 14, 10, 7, '#5c6a3a', '#3d4a26', 2);
  box(ctx, x + 18, y + 14, 14, 10, 7, '#5c6a3a', '#3d4a26', 2);
  box(ctx, x + 11, y + 4, 14, 10, 7, '#6b7a44', '#45522c', 2);
  ctx.fillStyle = '#f2b632'; ctx.fillRect(x + 14, y + 6, 8, 2);
  const pulse = 0.25 + Math.sin(tSec * 3 + b.id) * 0.1;
  ctx.strokeStyle = `rgba(242,182,50,${pulse})`; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
  ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2, DEFS.ammocache.auraRange * TILE, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
};

/* ================= Wiring ================= */
(function wireFieldworks() {
  const _start = startBattle;
  startBattle = function (mission) { _start(mission); if (B) { fieldStart(); buildDeployBar(); } };
  const _killed = stormEnemyKilled;
  stormEnemyKilled = function (u, ed) {
    _killed(u, ed);
    if (!B.practice) fieldEarn(Math.max(1, Math.round((ed.bounty || 0) * FIELD.perBounty)));
  };
  const _cleared = waveCleared;
  waveCleared = function () { const n = B.wave; _cleared(); if (B && !B.practice) fieldEarn(FIELD.waveBonus * n); };
  const _tap = battleTap;
  battleTap = function (w) { if (B && B.targeting && B.targeting.startsWith('field:')) { fieldTap(w); return; } _tap(w); };
  const _bar = buildDeployBar;
  buildDeployBar = function () {
    _bar();
    const el = $('#deploy-bar');
    if (!B || !el || !fieldActive()) return;
    el.insertAdjacentHTML('afterbegin', fieldButtonHTML());
    fieldHudKey = '';
  };
  const _hud = updateBattleHUD;
  updateBattleHUD = function () { _hud(); updateFieldHUD(); };
  const _leave = leaveBattle;
  // photo mode must never outlive the battle it was opened in (it hides the whole interface)
  const dropPhoto = () => { if (typeof PHOTO !== 'undefined' && PHOTO.on) { PHOTO.inBattle = false; exitPhotoMode(); } };
  leaveBattle = function () { closeFieldMenu(); dropPhoto(); _leave(); };
  const _end = endBattle;
  endBattle = function (reason) { closeFieldMenu(); dropPhoto(); if (B) cancelFieldPick(); _end(reason); };
  // the Build button lives in the deploy bar: handle it before the bar's own click handler
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('#deploy-bar [data-dp="field"]');
    if (!b || !B) return;
    e.stopPropagation(); e.preventDefault();
    Sound.play('click');
    toggleFieldMenu();
  }, true);
})();
