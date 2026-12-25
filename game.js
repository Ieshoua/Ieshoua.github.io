import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getDatabase, ref, get, set, update, onValue, runTransaction } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyADdlyS2xwu7PW64dg4jM-L_OHwcnzAv4M",
    authDomain: "base-intento-1.firebaseapp.com",
    databaseURL: "https://base-intento-1-default-rtdb.firebaseio.com",
    projectId: "base-intento-1",
    storageBucket: "base-intento-1.firebasestorage.app",
    messagingSenderId: "742472198405",
    appId: "1:742472198405:web:eebe6d5d78dc0c42916f6c"
  };

const firebaseReady = !String(firebaseConfig.apiKey).includes("PEGA_TU_FIREBASE_CONFIG_AQUI");
const db = firebaseReady ? getDatabase(initializeApp(firebaseConfig)) : null;

const HEX_SIZE = 54, SQRT3 = Math.sqrt(3), MAX_SHAPE_VARIANTS = 8, EXPLORER_FULL_RADIUS = 35;
const DIRS = [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }];
const SIZE_PRESETS = {
  classic:   { total: 19, deserts: 1, builderRadius: 5, counts: { wood: 4, sheep: 4, wheat: 4, brick: 3, ore: 3 } },
  hex6:      { total: 30, deserts: 2, builderRadius: 6, counts: { wood: 6, sheep: 6, wheat: 6, brick: 5, ore: 5 } },
  large:     { total: 40, deserts: 2, builderRadius: 7, counts: { wood: 8, sheep: 8, wheat: 8, brick: 7, ore: 7 } },
  verylarge: { total: 51, deserts: 3, builderRadius: 8, counts: { wood: 10, sheep: 10, wheat: 10, brick: 9, ore: 9 } },
  extreme:   { total: 61, deserts: 3, builderRadius: 9, counts: { wood: 12, sheep: 12, wheat: 12, brick: 11, ore: 11 } },
};
const TERRAINS = {
  wood:   { name: "Bosque",   color: "#2e6f40", stroke: "#1f4e2c", icon: "🌲", res: "wood" },
  brick:  { name: "Colinas",  color: "#b85636", stroke: "#873c24", icon: "🧱", res: "brick" },
  sheep:  { name: "Pastos",   color: "#7fb347", stroke: "#5c8531", icon: "🐑", res: "sheep" },
  wheat:  { name: "Campos",   color: "#e2b53e", stroke: "#b38c26", icon: "🌾", res: "wheat" },
  ore:    { name: "Montañas", color: "#6d7885", stroke: "#4c545e", icon: "⛰️", res: "ore" },
  desert: { name: "Desierto", color: "#d6c096", stroke: "#a8936d", icon: "🏜️", res: null },
  water:  { name: "Agua",     color: "#166ba0", stroke: "#0f517d", icon: "",   res: null },
};
const FISH_COLORS = ["#e0f2fe", "#fb7185", "#fde047", "#6ee7b7", "#c4b5fd", "#fdba74", "#f8fafc", "#38bdf8"];
const RES_KEYS = ["wood", "brick", "sheep", "wheat", "ore"];
const RES_ICONS = { wood: "🌲", brick: "🧱", sheep: "🐑", wheat: "🌾", ore: "⛰️" };
const PRESET_COLORS = ["#ef4444", "#3b82f6", "#f1f5f9", "#f97316", "#22c55e", "#a855f7", "#06b6d4", "#eab308", "#ec4899", "#14b8a6", "#84cc16", "#f43f5e"];

const config = {
  size: "classic", deserts: 1, robbers: 1, robberColor: "#090d16",
  pureRandomResources: false, minPerResource: 0, randomNumbers: false,
  shape: "classic", allowIslands: false, visibility: "all", explorerMode: false,
  limitRun: true, maxRun: 4, mode: "normal", sandboxLimited: false, sandboxPlayable: true,
  prebuild: false, playerCount: 4, selectedShapeVariant: 0, selectedCityAnim: "particles",
};

const state = {
  roomId: "", roomData: null, myId: null, myName: "", unsub: null, lastVersion: -1,
  tiles: new Map(), oceanTiles: new Set(), ambientFish: [], robberTiles: new Set(), ports: [],
  vertices: new Map(), edges: new Map(), bagTerrains: [], bagNumbers: [], bagCounts: {},
  targetTileCount: 19, discoveredCount: 0, boardFinalized: true, sandboxPlayActive: false,
  isPrebuilding: false, builderMode: "select", builderSelectedKeys: new Set(), builderTerrainInv: {}, builderNumberBag: [],
  sandboxBrush: "random", tool: "pan", players: [], turnOrder: [], currentPlayer: 0, turnNumber: 1,
  phase: "lobby", setupSequence: [], setupStepIdx: 0, setupSubStep: "settlement", pendingSettlementKey: null,
  hasRolledThisTurn: false, pendingRobberMoves: 0, discardQueue: [], currentDiscard: null,
  pendingBuildingModal: null, customGridItems: new Map(), customGridTool: "cell",
  cam: { x: 0, y: 0, zoom: 1 }, isPanning: false, panStart: { x: 0, y: 0 },
};

const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}) => { const n = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const keyQR = (q, r) => `${q},${r}`;
const hexToPixel = (q, r) => ({ x: HEX_SIZE * SQRT3 * (q + r / 2), y: HEX_SIZE * 1.5 * r });
const hexCorners = (q, r) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return { x: hexToPixel(q, r).x + HEX_SIZE * Math.cos(a), y: hexToPixel(q, r).y + HEX_SIZE * Math.sin(a) }; });
const roundCoord = (n) => Math.round(n * 10) / 10;
const vKey = (x, y) => `${roundCoord(x)},${roundCoord(y)}`;
const eKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const normRoom = (s) => s.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
const normName = (s) => s.trim().replace(/\s+/g, " ");
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

function showToast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 3200); }
function setAuthError(msg) { const e = $("auth-error"); e.textContent = msg; e.style.display = msg ? "block" : "none"; }
async function sha256(str) { const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)); return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join(""); }

const isAdmin = () => Boolean(state.roomData && state.roomData.adminId === state.myId);
const isMyTurn = () => {
  const active = state.players[state.currentPlayer];
  return Boolean(active && state.myId && active.id === state.myId);
};

// Multi-sesión local (nunca borra perfiles anteriores)
function loadProfiles(room) { try { return JSON.parse(localStorage.getItem(`catan_profiles_${room}`) || "{}"); } catch { return {}; } }
function saveProfile(room, name, id) { const p = loadProfiles(room); p[name.toLowerCase()] = { name, id }; localStorage.setItem(`catan_profiles_${room}`, JSON.stringify(p)); }
function renderSavedProfiles(room) {
  const box = $("auth-saved-profiles"); box.innerHTML = "";
  Object.values(loadProfiles(room)).forEach((p) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "name-chip"; b.textContent = `👤 ${p.name}`;
    b.onclick = () => { $("auth-name").value = p.name; $("auth-pass").focus(); };
    box.appendChild(b);
  });
}
$("auth-room").addEventListener("input", () => renderSavedProfiles(normRoom($("auth-room").value)));

function generateAmbientFish() {
  state.ambientFish = Array.from({ length: 14 }, (_, i) => ({
    id: i, xPct: 16 + Math.random() * 68, yPct: 16 + Math.random() * 68,
    dir: i % 2 === 0 ? "r" : "l", color: FISH_COLORS[i % FISH_COLORS.length],
    delay: -(Math.random() * 11).toFixed(2), scale: 0.8 + Math.random() * 0.6,
  }));
}

function getEffectiveTotal(key = config.size) {
  const p = SIZE_PRESETS[key] || SIZE_PRESETS.classic;
  const maxD = Math.floor(p.total / 2);
  const d = Math.max(0, Math.min(maxD, config.deserts));
  return Math.max(5, p.total - Math.max(0, config.deserts - d));
}

function buildBags(total, deserts) {
  const preset = SIZE_PRESETS[config.size] || SIZE_PRESETS.classic;
  const d = Math.max(0, Math.min(Math.floor(preset.total / 2), deserts));
  const land = Math.max(0, total - d);
  const counts = { wood: 0, wheat: 0, sheep: 0, brick: 0, ore: 0, desert: d };
  if (config.pureRandomResources) {
    const minEach = Math.max(0, Math.min(Math.floor(land / 5), config.minPerResource));
    RES_KEYS.forEach((k) => { counts[k] = minEach; });
    for (let i = 0; i < land - minEach * 5; i++) counts[RES_KEYS[Math.floor(Math.random() * 5)]]++;
  } else {
    const pool = []; Object.entries(preset.counts).forEach(([k, c]) => { for (let i = 0; i < c; i++) pool.push(k); });
    const sp = shuffle(pool);
    for (let i = 0; i < land; i++) counts[sp[i % sp.length]]++;
  }
  const terrains = []; Object.entries(counts).forEach(([k, c]) => { for (let i = 0; i < c; i++) terrains.push(k); });
  const baseNums = [2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12];
  const numbers = Array.from({ length: land }, (_, i) => config.randomNumbers ? [2,3,4,5,6,8,9,10,11,12][Math.floor(Math.random()*10)] : baseNums[i % baseNums.length]);
  return { terrains: shuffle(terrains), numbers: shuffle(numbers), counts };
}

function generateCoords(total) {
  if (config.shape === "classic") {
    let rad = 0; while (1 + 3 * rad * (rad + 1) < total) rad++;
    const all = [];
    for (let q = -rad; q <= rad; q++) for (let r = Math.max(-rad, -q - rad); r <= Math.min(rad, -q + rad); r++) all.push({ q, r });
    all.sort((a, b) => (hexToPixel(a.q,a.r).x**2 + hexToPixel(a.q,a.r).y**2) - (hexToPixel(b.q,b.r).x**2 + hexToPixel(b.q,b.r).y**2));
    return all.slice(0, total);
  }
  const occ = new Set(["0,0"]), coords = [{ q: 0, r: 0 }];
  if (config.allowIslands && total >= 12) { occ.add("5,-2"); coords.push({ q: 5, r: -2 }); }
  let guard = 0;
  while (coords.length < total && guard++ < 5000) {
    const base = coords[Math.floor(Math.random() * coords.length)];
    for (const d of shuffle(DIRS)) {
      const nq = base.q + d.q, nr = base.r + d.r, k = keyQR(nq, nr);
      if (!occ.has(k)) { occ.add(k); coords.push({ q: nq, r: nr }); break; }
    }
  }
  return coords;
}

function rebuildGraph() {
  const prevB = new Map(), prevR = new Map(), prevS = new Map();
  state.vertices.forEach((v, k) => { if (v.building) prevB.set(k, v.building); });
  state.edges.forEach((e, k) => { if (e.road) prevR.set(k, e.road); if (e.ship) prevS.set(k, e.ship); });
  state.vertices = new Map(); state.edges = new Map();
  state.tiles.forEach((t, tk) => {
    if (t.isBuilderSlot && !state.builderSelectedKeys.has(tk)) return;
    const cs = hexCorners(t.q, t.r).map((c) => {
      const k = vKey(c.x, c.y);
      if (!state.vertices.has(k)) state.vertices.set(k, { key: k, x: c.x, y: c.y, hexKeys: [], building: prevB.get(k) || null });
      state.vertices.get(k).hexKeys.push(tk);
      return k;
    });
    for (let i = 0; i < 6; i++) {
      const k1 = cs[i], k2 = cs[(i + 1) % 6], ek = eKey(k1, k2);
      if (!state.edges.has(ek)) {
        const v1 = state.vertices.get(k1), v2 = state.vertices.get(k2);
        state.edges.set(ek, { key: ek, v1: k1, v2: k2, x1: v1.x, y1: v1.y, x2: v2.x, y2: v2.y, hexKeys: [], road: prevR.get(ek) || null, ship: prevS.get(ek) || null });
      }
      state.edges.get(ek).hexKeys.push(tk);
    }
  });
}

function buildBoardFromConfig() {
  generateAmbientFish();
  state.targetTileCount = getEffectiveTotal();
  const bags = buildBags(state.targetTileCount, config.deserts);
  state.bagTerrains = bags.terrains; state.bagNumbers = bags.numbers; state.bagCounts = { ...bags.counts };
  state.tiles = new Map(); state.robberTiles = new Set();

  if (config.mode === "normal" && config.prebuild && !(config.visibility === "facedown" && config.explorerMode)) {
    state.isPrebuilding = true; state.boardFinalized = false; state.builderSelectedKeys = new Set();
    state.builderTerrainInv = { ...bags.counts }; state.builderNumberBag = [...bags.numbers];
    const rad = (SIZE_PRESETS[config.size] || SIZE_PRESETS.classic).builderRadius;
    for (let q = -rad; q <= rad; q++) for (let r = Math.max(-rad, -q - rad); r <= Math.min(rad, -q + rad); r++) {
      state.tiles.set(keyQR(q, r), { q, r, terrain: null, number: null, revealed: true, isBuilderSlot: true });
    }
  } else {
    state.isPrebuilding = false; state.boardFinalized = true;
    const coords = generateCoords(state.targetTileCount);
    coords.forEach((c) => {
      const terrain = state.bagTerrains.pop() || "wood";
      const number = terrain === "desert" ? null : (state.bagNumbers.pop() || 6);
      state.tiles.set(keyQR(c.q, c.r), { q: c.q, r: c.r, terrain, number, revealed: config.visibility === "all" });
      if (terrain === "desert" && state.robberTiles.size < config.robbers) state.robberTiles.add(keyQR(c.q, c.r));
    });
    rebuildGraph();
  }
  state.discoveredCount = [...state.tiles.values()].filter((t) => !t.isBuilderSlot && t.revealed && t.terrain !== "water").length;
}

function serializeGameState() {
  return {
    config: { ...config },
    tiles: [...state.tiles.entries()],
    robberTiles: [...state.robberTiles],
    buildings: [...state.vertices.entries()].filter(([, v]) => v.building).map(([k, v]) => [k, v.building]),
    routes: [...state.edges.entries()].filter(([, e]) => e.road || e.ship).map(([k, e]) => [k, { road: e.road, ship: e.ship }]),
    currentPlayer: state.currentPlayer,
    turnNumber: state.turnNumber,
    phase: state.phase,
    setupSequence: state.setupSequence,
    setupStepIdx: state.setupStepIdx,
    setupSubStep: state.setupSubStep,
    pendingSettlementKey: state.pendingSettlementKey,
    hasRolledThisTurn: state.hasRolledThisTurn,
    pendingRobberMoves: state.pendingRobberMoves,
    isPrebuilding: state.isPrebuilding,
    boardFinalized: state.boardFinalized,
  };
}

function applyGameState(gs) {
  if (!gs) return;
  if (gs.config) Object.assign(config, gs.config);
  state.tiles = new Map(gs.tiles || []);
  state.robberTiles = new Set(gs.robberTiles || []);
  state.currentPlayer = gs.currentPlayer ?? 0;
  state.turnNumber = gs.turnNumber ?? 1;
  state.phase = gs.phase || "lobby";
  state.setupSequence = gs.setupSequence || [];
  state.setupStepIdx = gs.setupStepIdx ?? 0;
  state.setupSubStep = gs.setupSubStep || "settlement";
  state.pendingSettlementKey = gs.pendingSettlementKey || null;
  state.hasRolledThisTurn = !!gs.hasRolledThisTurn;
  state.pendingRobberMoves = gs.pendingRobberMoves ?? 0;
  state.isPrebuilding = !!gs.isPrebuilding;
  state.boardFinalized = gs.boardFinalized !== false;
  rebuildGraph();
  (gs.buildings || []).forEach(([k, b]) => { const v = state.vertices.get(k); if (v) v.building = b; });
  (gs.routes || []).forEach(([k, r]) => { const e = state.edges.get(k); if (e) { e.road = r.road || null; e.ship = r.ship || null; } });
  state.discoveredCount = [...state.tiles.values()].filter((t) => !t.isBuilderSlot && t.revealed && t.terrain !== "water").length;
}

async function syncStateToFirebase(toastMsg = "") {
  if (!db || !state.roomId || !state.roomData) return;
  const nextVer = (state.roomData.version || 0) + 1;
  await update(ref(db, `rooms/${state.roomId}`), {
    gameState: serializeGameState(),
    version: nextVer,
    lastWriter: state.myId,
  });
  if (toastMsg) showToast(toastMsg);
}

function subscribeRoom(roomId) {
  if (state.unsub) state.unsub();
  state.roomId = roomId; state.lastVersion = -1;
  state.unsub = onValue(ref(db, `rooms/${roomId}`), (snap) => {
    if (!snap.exists()) return;
    const data = snap.val();
    state.roomData = data;
    const playersObj = data.players || {};
    const order = (data.turnOrder || Object.keys(playersObj)).filter((id) => playersObj[id]);
    state.turnOrder = order;
    state.players = order.map((id, i) => ({
      id,
      name: playersObj[id].name,
      color: playersObj[id].color || PRESET_COLORS[i % PRESET_COLORS.length],
      resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0, ...(playersObj[id].resources || {}) },
      vp: playersObj[id].vp || 0,
    }));

    if (data.gameState && data.version !== state.lastVersion && data.lastWriter !== state.myId) {
      state.lastVersion = data.version;
      applyGameState(data.gameState);
    }

    const expected = data.expectedPlayers || 4;
    const connected = state.players.length;
    const started = data.status === "playing";

    $("auth-overlay").classList.add("hidden");
    $("lobby-overlay").classList.toggle("hidden", started);
    if (!started) {
      $("lobby-count-badge").textContent = `${connected} / ${expected}`;
      $("lobby-status-text").textContent = connected >= expected
        ? (isAdmin() ? "¡Cupo completo! Ya puedes iniciar la partida." : "Cupo completo. Esperando a que el admin inicie.")
        : `Esperando jugadores (${connected} de ${expected} conectados).`;
      $("lobby-players-list").innerHTML = state.players.map((p) => `<div style="padding:6px 0; border-bottom:1px solid rgba(255,255,255,0.08);"><span class="player-dot" style="background:${p.color}; margin-right:6px;"></span><strong>${p.name}</strong> ${p.id === data.adminId ? "(Admin)" : ""}</div>`).join("");
      $("btn-lobby-reopen-setup").style.display = isAdmin() ? "inline-flex" : "none";
      $("btn-lobby-start").disabled = !(isAdmin() && connected >= expected);
    }

    const me = state.players.find((p) => p.id === state.myId);
    if (me) $("my-color-picker").value = me.color;
    updatePermissionsAndHUD();
    renderBoard();
  });
}

function updatePermissionsAndHUD() {
  document.body.classList.toggle("is-spectator", !isAdmin());
  document.body.classList.toggle("not-my-turn", !isMyTurn() || state.roomData?.status !== "playing");

  const active = state.players[state.currentPlayer];
  if (active) {
    document.documentElement.style.setProperty("--player-accent", active.color);
    $("turn-indicator").innerHTML = `<span class="player-dot" style="background:${active.color}; margin-right:5px;"></span>${active.name} (#${state.turnNumber})`;
  }
  $("hud-room-name").textContent = state.roomId || "—";
  $("hud-role-badge").textContent = isAdmin() ? "Admin" : "Jugador (solo color)";
  $("mode-badge").textContent = `${getEffectiveTotal()} losetas`;
  $("tile-counter").textContent = `${state.discoveredCount} / ${state.targetTileCount}`;
  $("robber-counter").textContent = String(state.robberTiles.size);
  $("coast-status").textContent = `Fondo marino (${state.ambientFish.length} peces)`;
  $("players-roster-hud").innerHTML = state.players.map((p) => `<div><span class="player-dot" style="background:${p.color}; margin-right:5px;"></span>${p.name} · ${p.vp} PV</div>`).join("");

  const me = state.players.find((p) => p.id === state.myId) || active;
  if (me) {
    $("vp-badge").textContent = `${me.vp} PV`;
    $("resource-bar").innerHTML = RES_KEYS.map((k) => `<span class="res-pill">${RES_ICONS[k]} ${me.resources[k] || 0}</span>`).join("");
  }

  const banner = $("phase-banner");
  if (state.phase === "setup" && active) {
    banner.style.display = "block";
    banner.textContent = `Colocación inicial: turno de ${active.name} (${state.setupSubStep === "settlement" ? "🏠 poblado" : "🛣️ camino"}).`;
  } else if (state.pendingRobberMoves > 0 && isMyTurn()) {
    banner.style.display = "block";
    banner.textContent = "¡Salió 7! Toca una loseta para mover al ladrón.";
  } else {
    banner.style.display = "none";
  }

  $("btn-roll-dice").disabled = !isMyTurn() || state.phase !== "playing" || state.hasRolledThisTurn;
  $("btn-end-turn").disabled = !isMyTurn() || state.phase !== "playing" || !state.hasRolledThisTurn;
  $("builder-card").style.display = isAdmin() && state.isPrebuilding ? "block" : "none";
  $("sandbox-card").style.display = isAdmin() && config.mode === "sandbox" ? "block" : "none";
}

function renderAmbientSeaLayer() {
  const layer = $("ambient-sea-layer"); layer.innerHTML = "";
  const rect = $("game-container").getBoundingClientRect();
  state.ambientFish.forEach((f) => {
    const g = el("g", { transform: `translate(${(f.xPct / 100) * rect.width}, ${(f.yPct / 100) * rect.height}) scale(${f.scale})` });
    const anim = el("g", { class: f.dir === "r" ? "ambient-fish-r" : "ambient-fish-l", style: `animation-delay:${f.delay}s;` });
    anim.appendChild(el("path", { d: "M 14 0 Q 2 -8 -8 0 Q 2 8 14 0 M -8 0 L -17 -7 L -13 0 L -17 7 Z", fill: f.color, stroke: "rgba(15,23,42,0.45)", "stroke-width": 1 }));
    g.appendChild(anim); layer.appendChild(g);
  });
}

function renderBoard() {
  renderAmbientSeaLayer();
  const vp = $("viewport-group"); vp.innerHTML = "";
  vp.setAttribute("transform", `translate(${state.cam.x}, ${state.cam.y}) scale(${state.cam.zoom})`);
  const gHex = el("g"), gEdge = el("g"), gVert = el("g");

  state.tiles.forEach((tile, k) => {
    const pts = hexCorners(tile.q, tile.r).map((p) => `${p.x},${p.y}`).join(" ");
    const c = hexToPixel(tile.q, tile.r);
    const g = el("g", { class: tile.justRevealed ? "hex-reveal" : "" });
    tile.justRevealed = false;
    if (tile.isBuilderSlot) {
      const sel = state.builderSelectedKeys.has(k);
      const tInfo = tile.terrain ? TERRAINS[tile.terrain] : null;
      const poly = el("polygon", { points: pts, fill: tInfo ? tInfo.color : (sel ? "rgba(229,185,100,0.24)" : "rgba(15,23,42,0.35)"), stroke: sel ? "#fde68a" : "rgba(148,163,184,0.35)", "stroke-width": sel ? 3 : 1.3 });
      if (isAdmin()) poly.onclick = () => {
        if (state.builderMode === "select") {
          if (sel) { state.builderSelectedKeys.delete(k); tile.terrain = null; }
          else if (state.builderSelectedKeys.size < state.targetTileCount) state.builderSelectedKeys.add(k);
        } else if (state.builderTerrainInv[state.builderMode] > 0) {
          state.builderSelectedKeys.add(k); tile.terrain = state.builderMode; state.builderTerrainInv[state.builderMode]--;
        }
        renderBoard();
      };
      g.appendChild(poly);
      if (tInfo?.icon) { const tx = el("text", { x: c.x, y: c.y + 6, "text-anchor": "middle", "font-size": 20 }); tx.textContent = tInfo.icon; g.appendChild(tx); }
    } else if (!tile.revealed) {
      g.appendChild(el("polygon", { points: pts, fill: "url(#fog-grad)", stroke: "#94a3b8", "stroke-width": 1.8 }));
      const qm = el("text", { x: c.x, y: c.y + 8, "text-anchor": "middle", "font-size": 22, fill: "#cbd5e1" }); qm.textContent = "?"; g.appendChild(qm);
    } else {
      const tInfo = TERRAINS[tile.terrain] || TERRAINS.water;
      const poly = el("polygon", { points: pts, fill: tile.terrain === "water" ? "url(#ocean-grad)" : tInfo.color, stroke: tInfo.stroke, "stroke-width": 3 });
      if (state.tool === "robber" && isMyTurn()) poly.onclick = async () => {
        state.robberTiles.clear(); state.robberTiles.add(k); state.pendingRobberMoves = 0; state.tool = "pan";
        renderBoard(); await syncStateToFirebase("Ladrón movido.");
      };
      g.appendChild(poly);
      if (tile.terrain === "water") {
        const f1 = el("g", { transform: `translate(${c.x}, ${c.y - 8})` });
        const a1 = el("g", { class: "tile-fish-r" });
        a1.appendChild(el("path", { d: "M 9 0 Q 2 -5 -5 0 Q 2 5 9 0 M -5 0 L -11 -4 L -8 0 L -11 4 Z", fill: "#e0f2fe" }));
        f1.appendChild(a1); g.appendChild(f1);
      }
      if (tInfo.icon) { const ic = el("text", { x: c.x, y: c.y - 12, "text-anchor": "middle", "font-size": 20 }); ic.textContent = tInfo.icon; g.appendChild(ic); }
      if (tile.number && !state.robberTiles.has(k)) {
        g.appendChild(el("circle", { cx: c.x, cy: c.y + 10, r: 16, fill: "#f8f1dc", stroke: "#7c6742", "stroke-width": 1.8 }));
        const nt = el("text", { x: c.x, y: c.y + 15, "text-anchor": "middle", "font-size": 15, "font-weight": 800, fill: "#1e293b" }); nt.textContent = tile.number; g.appendChild(nt);
      }
      if (state.robberTiles.has(k)) {
        const rg = el("g", { transform: `translate(${c.x}, ${c.y})` });
        rg.appendChild(el("circle", { class: "smoke-ring-cw", r: 28, fill: "none", stroke: config.robberColor, "stroke-width": 4, "stroke-dasharray": "18 12", filter: "url(#smoke-blur)" }));
        rg.appendChild(el("circle", { r: 14, fill: config.robberColor, stroke: "#fff", "stroke-width": 2 }));
        g.appendChild(rg);
      }
    }
    gHex.appendChild(g);
  });

  state.edges.forEach((e) => {
    if (e.road) {
      const pl = state.players.find((p) => p.id === e.road.playerIdx);
      gEdge.appendChild(el("line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: pl?.color || "#fff", "stroke-width": 6, "stroke-linecap": "round" }));
    } else if (state.tool === "road" && isMyTurn()) {
      const hit = el("line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: "rgba(250,204,21,0.55)", "stroke-width": 14, class: "edge-hit" });
      hit.onclick = async () => {
        e.road = { playerIdx: state.myId };
        if (state.phase === "setup" && state.setupSubStep === "road") {
          state.pendingSettlementKey = null; state.setupSubStep = "settlement"; state.setupStepIdx++;
          if (state.setupStepIdx >= state.setupSequence.length) { state.phase = "playing"; state.currentPlayer = 0; state.turnNumber = 1; }
          else state.currentPlayer = state.setupSequence[state.setupStepIdx];
        }
        renderBoard(); updatePermissionsAndHUD(); await syncStateToFirebase("Camino colocado.");
      };
      gEdge.appendChild(hit);
    }
  });

  state.vertices.forEach((v) => {
    if (v.building) {
      const pl = state.players.find((p) => p.id === v.building.playerIdx);
      gVert.appendChild(el("circle", { cx: v.x, cy: v.y, r: v.building.type === "city" ? 13 : 9, fill: pl?.color || "#e5b964", stroke: "#0f172a", "stroke-width": 2.2 }));
    } else if (state.tool === "settlement" && isMyTurn()) {
      const hit = el("circle", { cx: v.x, cy: v.y, r: 11, fill: "rgba(255,255,255,0.35)", stroke: "#fff", class: "vertex-hit" });
      hit.onclick = async () => {
        v.building = { playerIdx: state.myId, type: "settlement", variant: config.selectedShapeVariant };
        const me = state.players.find((p) => p.id === state.myId);
        if (me) {
          me.vp += 1;
          await update(ref(db, `rooms/${state.roomId}/players/${state.myId}`), { vp: me.vp });
        }
        if (state.phase === "setup") { state.pendingSettlementKey = v.key; state.setupSubStep = "road"; state.tool = "road"; }
        renderBoard(); updatePermissionsAndHUD(); await syncStateToFirebase("Poblado colocado.");
      };
      gVert.appendChild(hit);
    }
  });

  vp.appendChild(gHex); vp.appendChild(gEdge); vp.appendChild(gVert);
}

function centerCamera() { const r = $("game-container").getBoundingClientRect(); state.cam.x = r.width / 2; state.cam.y = r.height / 2; state.cam.zoom = 0.85; renderBoard(); }

// Autenticación
$("btn-auth-create").onclick = async () => {
  if (!firebaseReady) return setAuthError("Configura firebaseConfig en game.js.");
  const room = normRoom($("auth-room").value), rPass = $("auth-room-pass").value, name = normName($("auth-name").value), pPass = $("auth-pass").value;
  if (!room || !rPass || !name || !pPass) return setAuthError("Completa todos los campos.");
  const rRef = ref(db, `rooms/${room}`);
  if ((await get(rRef)).exists()) return setAuthError("La sala ya existe. Usa 'Entrar a sala'.");
  const id = crypto.randomUUID();
  buildBoardFromConfig();
  await set(rRef, {
    roomPassHash: await sha256(rPass), adminId: id, expectedPlayers: config.playerCount,
    status: "lobby", version: 1, lastWriter: id, turnOrder: [id],
    players: { [id]: { name, passHash: await sha256(pPass), color: PRESET_COLORS[0], resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }, vp: 0 } },
    gameState: serializeGameState(),
  });
  state.myId = id; state.myName = name;
  saveProfile(room, name, id); renderSavedProfiles(room);
  subscribeRoom(room);
  $("setup-modal").classList.remove("hidden");
};

$("btn-auth-join").onclick = async () => {
  if (!firebaseReady) return setAuthError("Configura firebaseConfig en game.js.");
  const room = normRoom($("auth-room").value), rPass = $("auth-room-pass").value, name = normName($("auth-name").value), pPass = $("auth-pass").value;
  if (!room || !rPass || !name || !pPass) return setAuthError("Completa todos los campos.");
  const rRef = ref(db, `rooms/${room}`);
  const snap = await get(rRef);
  if (!snap.exists()) return setAuthError("La sala no existe.");
  const data = snap.val();
  if (data.roomPassHash !== (await sha256(rPass))) return setAuthError("Contraseña de sala incorrecta.");
  const pHash = await sha256(pPass);
  const existing = Object.entries(data.players || {}).find(([, p]) => p.name.toLowerCase() === name.toLowerCase());
  let id;
  if (existing) {
    if (existing[1].passHash !== pHash) return setAuthError("Contraseña incorrecta para ese nombre.");
    id = existing[0];
  } else {
    id = crypto.randomUUID();
    await runTransaction(rRef, (cur) => {
      if (!cur) return cur;
      cur.players = cur.players || {};
      const color = PRESET_COLORS[Object.keys(cur.players).length % PRESET_COLORS.length];
      cur.players[id] = { name, passHash: pHash, color, resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 }, vp: 0 };
      cur.turnOrder = [...(cur.turnOrder || []), id];
      return cur;
    });
  }
  state.myId = id; state.myName = name;
  saveProfile(room, name, id); renderSavedProfiles(room);
  subscribeRoom(room);
};

$("btn-lobby-reopen-setup").onclick = () => { if (isAdmin()) $("setup-modal").classList.remove("hidden"); };
$("btn-close-setup").onclick = () => $("setup-modal").classList.add("hidden");
$("btn-start-game").onclick = async () => {
  if (!isAdmin()) return;
  config.playerCount = Number($("rng-players").value) || 4;
  buildBoardFromConfig();
  await update(ref(db, `rooms/${state.roomId}`), { expectedPlayers: config.playerCount, gameState: serializeGameState(), version: (state.roomData?.version || 0) + 1, lastWriter: state.myId });
  $("setup-modal").classList.add("hidden");
  centerCamera();
};

$("btn-lobby-start").onclick = async () => {
  if (!isAdmin() || state.players.length < (state.roomData?.expectedPlayers || 4)) return;
  state.phase = "setup"; state.setupSequence = [...state.turnOrder, ...[...state.turnOrder].reverse()];
  state.setupStepIdx = 0; state.setupSubStep = "settlement"; state.currentPlayer = 0; state.turnNumber = 1;
  await update(ref(db, `rooms/${state.roomId}`), { status: "playing", turnOrder: state.turnOrder, gameState: serializeGameState(), version: (state.roomData?.version || 0) + 1, lastWriter: state.myId });
};

$("my-color-picker").addEventListener("input", async (e) => {
  if (!state.roomId || !state.myId) return;
  await update(ref(db, `rooms/${state.roomId}/players/${state.myId}`), { color: e.target.value });
});

const logout = () => {
  if (state.unsub) state.unsub();
  state.roomId = ""; state.myId = null; state.roomData = null;
  $("lobby-overlay").classList.add("hidden"); $("auth-overlay").classList.remove("hidden");
};
$("btn-lobby-logout").onclick = logout;
$("btn-switch-player").onclick = logout;

$("btn-roll-dice").onclick = async () => {
  if (!isMyTurn() || state.hasRolledThisTurn) return;
  const d1 = 1 + Math.floor(Math.random() * 6), d2 = 1 + Math.floor(Math.random() * 6), total = d1 + d2;
  state.hasRolledThisTurn = true;
  $("dice-result").textContent = `Dados: ${d1} + ${d2} = ${total}`;
  if (total === 7) { state.pendingRobberMoves = 1; state.tool = "robber"; }
  else {
    state.vertices.forEach((v) => {
      if (!v.building) return;
      v.hexKeys.forEach((hk) => {
        if (state.robberTiles.has(hk)) return;
        const t = state.tiles.get(hk);
        if (t?.number === total && TERRAINS[t.terrain]?.res) {
          const pl = state.players.find((p) => p.id === v.building.playerIdx);
          if (pl) pl.resources[TERRAINS[t.terrain].res] = (pl.resources[TERRAINS[t.terrain].res] || 0) + (v.building.type === "city" ? 2 : 1);
        }
      });
    });
    for (const pl of state.players) await update(ref(db, `rooms/${state.roomId}/players/${pl.id}`), { resources: pl.resources });
  }
  updatePermissionsAndHUD(); await syncStateToFirebase(`Tirada ${total}.`);
};

$("btn-end-turn").onclick = async () => {
  if (!isMyTurn()) return;
  state.currentPlayer = (state.currentPlayer + 1) % Math.max(1, state.players.length);
  if (state.currentPlayer === 0) state.turnNumber++;
  state.hasRolledThisTurn = false; state.tool = "pan";
  updatePermissionsAndHUD(); await syncStateToFirebase("Turno pasado.");
};

$("btn-regenerate").onclick = () => { if (!isAdmin()) return; buildBoardFromConfig(); centerCamera(); syncStateToFirebase("Tablero regenerado."); };
$("btn-toggle-actions").onclick = (e) => { e.stopPropagation(); $("actions-dropdown").classList.toggle("open"); };
document.addEventListener("click", (e) => { if (!e.target.closest(".actions-menu-wrapper")) $("actions-dropdown").classList.remove("open"); });
document.querySelectorAll("[data-tool]").forEach((b) => b.onclick = () => { if (!isMyTurn() && b.dataset.tool !== "pan") return; state.tool = b.dataset.tool; renderBoard(); });
$("btn-zoom-in").onclick = () => { state.cam.zoom = Math.min(2.4, state.cam.zoom * 1.18); renderBoard(); };
$("btn-zoom-out").onclick = () => { state.cam.zoom = Math.max(0.25, state.cam.zoom / 1.18); renderBoard(); };
$("btn-zoom-reset").onclick = centerCamera;

const container = $("game-container");
container.addEventListener("pointerdown", (e) => { if (e.target.closest(".vertex-hit,.edge-hit,.card,.hud-bottom-center")) return; state.isPanning = true; state.panStart = { x: e.clientX - state.cam.x, y: e.clientY - state.cam.y }; });
window.addEventListener("pointermove", (e) => { if (!state.isPanning) return; state.cam.x = e.clientX - state.panStart.x; state.cam.y = e.clientY - state.panStart.y; renderBoard(); });
window.addEventListener("pointerup", () => { state.isPanning = false; });

document.querySelectorAll("#opt-shape .choice-btn").forEach((b) => b.onclick = () => { document.querySelectorAll("#opt-shape .choice-btn").forEach((x) => x.classList.remove("selected")); b.classList.add("selected"); config.shape = b.dataset.value; });
document.querySelectorAll("#opt-visibility .choice-btn").forEach((b) => b.onclick = () => { document.querySelectorAll("#opt-visibility .choice-btn").forEach((x) => x.classList.remove("selected")); b.classList.add("selected"); config.visibility = b.dataset.value; });
document.querySelectorAll("#opt-mode .choice-btn").forEach((b) => b.onclick = () => { document.querySelectorAll("#opt-mode .choice-btn").forEach((x) => x.classList.remove("selected")); b.classList.add("selected"); config.mode = b.dataset.value; $("sandbox-options-box").style.display = config.mode === "sandbox" ? "block" : "none"; });
document.querySelectorAll("#opt-size .choice-btn").forEach((b) => b.onclick = () => { document.querySelectorAll("#opt-size .choice-btn").forEach((x) => x.classList.remove("selected")); b.classList.add("selected"); config.size = b.dataset.value; });
$("rng-players").oninput = (e) => { $("val-players").textContent = e.target.value; };
$("rng-deserts").oninput = (e) => { config.deserts = Number(e.target.value); $("val-deserts").textContent = e.target.value; };
$("rng-robbers").oninput = (e) => { config.robbers = Number(e.target.value); $("val-robbers").textContent = e.target.value; };
$("chk-allow-islands").onchange = (e) => { config.allowIslands = e.target.checked; };
$("chk-prebuild").onchange = (e) => { config.prebuild = e.target.checked; };

for (let i = 0; i < MAX_SHAPE_VARIANTS; i++) {
  const b = document.createElement("button"); b.className = "shape-variant-btn" + (i === 0 ? " selected" : ""); b.textContent = String(i + 1);
  b.onclick = () => { config.selectedShapeVariant = i; $("quick-shape-bar").querySelectorAll("button").forEach((x, idx) => x.classList.toggle("selected", idx === i)); };
  $("quick-shape-bar").appendChild(b);
}

generateAmbientFish();
centerCamera();