(() => {
  const TEAM_META = [
    { id: 0, rom_index: 22, name: "Montreal Fondue", abbr: "MF",  primary: "#c8102e", secondary: "#f6c945" },
    { id: 1, rom_index: 23, name: "Osaka Worm",      abbr: "OWO", primary: "#ff4d94", secondary: "#20e3b2" },
    { id: 2, rom_index: 24, name: "London Onion",    abbr: "LOO", primary: "#6c3ce9", secondary: "#d6ff58" },
    { id: 3, rom_index: 25, name: "Bombay Cats",     abbr: "BBC", primary: "#ff7a00", secondary: "#fde68a" },
    { id: 4, rom_index: 26, name: "San Jose Dioses", abbr: "SJD", primary: "#00808c", secondary: "#f4a261" },
    { id: 5, rom_index: 27, name: "Detroit Funk",    abbr: "DTF", primary: "#e63946", secondary: "#ffffff" },
    { id: 6, rom_index: 28, name: "New York Aroma",  abbr: "NYA", primary: "#1d4ed8", secondary: "#fb923c" },
    { id: 7, rom_index: 29, name: "Atlanta So Sos",  abbr: "ASS", primary: "#10b981", secondary: "#facc15" },
  ];
  const TEAM_BY_ABBR = Object.fromEntries(TEAM_META.map(t => [t.abbr, t]));

  // Default live endpoints (Cloudflare Quick Tunnels for current test session)
  const DEFAULT_WS  = "wss://judge-somewhat-pickup-hockey.trycloudflare.com/ws";
  const DEFAULT_HLS = "https://settle-rolled-enter-persian.trycloudflare.com/mhl/index.m3u8";

  // Config (query params override saved settings override live defaults)
  const qs = new URLSearchParams(location.search);
  const isLocalHost = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const savedWs = localStorage.getItem("mhl_ws");
  const savedHls = localStorage.getItem("mhl_hls");
  const savedWhep = localStorage.getItem("mhl_whep");
  // Ignore stale temporary trycloudflare.com or localhost URLs saved in localStorage
  const isUsableSaved = (u) => u && !u.includes("trycloudflare.com") && (isLocalHost || !u.includes("127.0.0.1"));
  const cfg = {
    ws:   qs.get("ws")   || (isUsableSaved(savedWs) ? savedWs : "")     || DEFAULT_WS,
    whep: qs.get("whep") || (isUsableSaved(savedWhep) ? savedWhep : "") || "",
    hls:  qs.get("hls")  || (isUsableSaved(savedHls) ? savedHls : "")   || DEFAULT_HLS,
    sync: qs.get("sync") || localStorage.getItem("mhl_sync") || "auto",
  };

  // DOM refs
  const el = (id) => document.getElementById(id);
  const liveBadge = el("liveBadge");
  const liveBadgeText = el("liveBadgeText");
  const feedTag = el("feedTag");
  const video = el("streamVideo");
  const icescapeCanvas = el("icescapeCanvas");
  const broadcastWrap = document.querySelector(".broadcast-wrap");
  const btnViewMode = el("btnViewMode");
  const btnHorn = el("btnHorn");
  const btnTestGoal = el("btnTestGoal");
  const btnConfig = el("btnConfig");
  const btnFull = el("btnFull");
  const btnVideoSound = el("btnVideoSound");
  const configDrawer = el("configDrawer");
  const cfgWs = el("cfgWs");
  const cfgWhep = el("cfgWhep");
  const cfgHls = el("cfgHls");
  const cfgSync = el("cfgSync");

  cfgWs.value = cfg.ws;
  cfgWhep.value = cfg.whep;
  cfgHls.value = cfg.hls;
  if (cfgSync) cfgSync.value = cfg.sync;

  let hornEnabled = false;
  let fullRinkMode = false;
  let goalFlashActive = false;
  let audioCtx = null;
  let ws = null;
  let pc = null;
  let hls = null;
  let goalTimer = null;
  let slateTimer = null;
  let videoRetryTimer = null;
  let currentState = {
    away: { ...TEAM_META[0], score: 0 },
    home: { ...TEAM_META[5], score: 0 },
    period: 0,
    clock_str: "05:00",
    status: "OFFLINE",
  };

  // ---------- Synthesized Arena Goal Horn (Web Audio API) ----------
  function playGoalHorn() {
    if (!hornEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;
      const master = audioCtx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.gain.exponentialRampToValueAtTime(0.22, now + 0.08);
      master.gain.setValueAtTime(0.22, now + 1.55);
      master.gain.exponentialRampToValueAtTime(0.001, now + 2.05);
      master.connect(audioCtx.destination);

      // Classic hockey arena horn chord (detuned brassy sawtooths)
      [116.54, 146.83, 174.61, 233.08].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const filt = audioCtx.createBiquadFilter();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq + (i % 2 ? 0.8 : -0.6), now);
        filt.type = "lowpass";
        filt.frequency.setValueAtTime(720, now);
        osc.connect(filt);
        filt.connect(master);
        osc.start(now);
        osc.stop(now + 2.1);
      });
    } catch (_) {}
  }

  // ---------- Spark / Confetti FX Canvas ----------
  const fxCanvas = el("fxCanvas");
  const fxCtx = fxCanvas.getContext("2d");
  let particles = [];

  function spawnGoalParticles(primary, secondary) {
    for (let i = 0; i < 85; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.2 + Math.random() * 6.5;
      particles.push({
        x: fxCanvas.width / 2,
        y: fxCanvas.height / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.0,
        size: 3 + Math.random() * 5,
        color: i % 3 === 0 ? "#ffffff" : (i % 2 === 0 ? primary : secondary),
        life: 1.0,
      });
    }
  }

  // ---------- Live Full-Rink Tactical Radar (all 12 players + puck + TV camera) ----------
  const radarCanvas = el("radarCanvas");
  const radCtx = radarCanvas ? radarCanvas.getContext("2d") : null;
  let radarData = null;
  const radarSmoothPuck = { x: 0, y: 0, tx: 0, ty: 0, init: false };
  const radarPuckTrail = [];

  function worldToRadar(wx, wy, w, h) {
    // NHLPA '93 rink world bounds: X in [-132..+132], Y in [-292..+292]
    const padX = 14, padY = 14;
    const rx = padX + ((wx + 132) / 264) * (w - padX * 2);
    // Invert Y so +Y (Away net) is top and -Y (Home net) is bottom, matching on-ice vertical view!
    const ry = padY + ((292 - wy) / 584) * (h - padY * 2);
    return [rx, ry];
  }

  function renderRadar() {
    if (!radCtx) return;
    const w = radarCanvas.width, h = radarCanvas.height;
    const padX = 12, padY = 12, r = 34;

    radCtx.clearRect(0, 0, w, h);

    // Rink rounded boards + crisp ice surface
    radCtx.save();
    radCtx.beginPath();
    radCtx.roundRect(padX, padY, w - padX * 2, h - padY * 2, r);
    const iceGrad = radCtx.createLinearGradient(0, padY, 0, h - padY);
    iceGrad.addColorStop(0, "#122136");
    iceGrad.addColorStop(0.5, "#162942");
    iceGrad.addColorStop(1, "#122136");
    radCtx.fillStyle = iceGrad;
    radCtx.fill();
    radCtx.clip();

    // Goal lines (Y = +-250)
    const [, topGoalY] = worldToRadar(0, 250, w, h);
    const [, botGoalY] = worldToRadar(0, -250, w, h);
    radCtx.strokeStyle = "rgba(239, 68, 68, 0.55)";
    radCtx.lineWidth = 2;
    [topGoalY, botGoalY].forEach(gy => {
      radCtx.beginPath(); radCtx.moveTo(padX, gy); radCtx.lineTo(w - padX, gy); radCtx.stroke();
    });

    // Blue lines (Y = +-85)
    const [, topBlueY] = worldToRadar(0, 85, w, h);
    const [, botBlueY] = worldToRadar(0, -85, w, h);
    radCtx.strokeStyle = "rgba(59, 130, 246, 0.7)";
    radCtx.lineWidth = 3;
    [topBlueY, botBlueY].forEach(by => {
      radCtx.beginPath(); radCtx.moveTo(padX, by); radCtx.lineTo(w - padX, by); radCtx.stroke();
    });

    // Center red line & center faceoff circle
    const [cx0, cy0] = worldToRadar(0, 0, w, h);
    radCtx.strokeStyle = "rgba(239, 68, 68, 0.65)";
    radCtx.lineWidth = 3;
    radCtx.beginPath(); radCtx.moveTo(padX, cy0); radCtx.lineTo(w - padX, cy0); radCtx.stroke();

    radCtx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    radCtx.lineWidth = 2;
    radCtx.beginPath(); radCtx.arc(cx0, cy0, 26, 0, Math.PI * 2); radCtx.stroke();

    // 4 end-zone faceoff circles
    radCtx.strokeStyle = "rgba(239, 68, 68, 0.38)";
    radCtx.lineWidth = 1.5;
    for (const fy of [190, -190]) {
      for (const fx of [-64, 64]) {
        const [rx, ry] = worldToRadar(fx, fy, w, h);
        radCtx.beginPath(); radCtx.arc(rx, ry, 18, 0, Math.PI * 2); radCtx.stroke();
      }
    }

    // Goal creases
    radCtx.fillStyle = "rgba(56, 189, 248, 0.25)";
    radCtx.strokeStyle = "rgba(239, 68, 68, 0.7)";
    radCtx.beginPath(); radCtx.arc(cx0, topGoalY, 14, 0, Math.PI); radCtx.fill(); radCtx.stroke();
    radCtx.beginPath(); radCtx.arc(cx0, botGoalY, 14, Math.PI, Math.PI * 2); radCtx.fill(); radCtx.stroke();

    // Live telemetry overlay (TV camera box + 12 players + puck trail)
    if (radarData) {
      const awayCol = (currentState.away && currentState.away.primary) || "#38bdf8";
      const homeCol = (currentState.home && currentState.home.primary) || "#ef4444";

      // Subtle TV camera viewport box
      if (radarData.cam) {
        const [camX, camY] = worldToRadar(radarData.cam[0], radarData.cam[1], w, h);
        const boxW = (w - padX * 2) * 0.92;
        const boxH = (h - padY * 2) * 0.36;
        radCtx.save();
        radCtx.strokeStyle = "rgba(125, 211, 252, 0.35)";
        radCtx.lineWidth = 1.5;
        radCtx.setLineDash([4, 4]);
        radCtx.strokeRect(camX - boxW / 2, camY - boxH / 2, boxW, boxH);
        radCtx.restore();
      }

      // Smoothly interpolate radar puck at 60fps & draw continuous FoxTrax laser trail!
      if (radarData.puck) {
        const [tx, ty] = worldToRadar(radarData.puck[0], radarData.puck[1], w, h);
        if (!radarSmoothPuck.init) {
          radarSmoothPuck.x = radarSmoothPuck.tx = tx;
          radarSmoothPuck.y = radarSmoothPuck.ty = ty;
          radarSmoothPuck.init = true;
        } else {
          radarSmoothPuck.tx = tx;
          radarSmoothPuck.ty = ty;
          radarSmoothPuck.x += (radarSmoothPuck.tx - radarSmoothPuck.x) * 0.52;
          radarSmoothPuck.y += (radarSmoothPuck.ty - radarSmoothPuck.y) * 0.52;
        }
        radarPuckTrail.push([radarSmoothPuck.x, radarSmoothPuck.y]);
        if (radarPuckTrail.length > 22) radarPuckTrail.shift();
      }

      // Continuous glowing puck trail polyline (eliminates dot-teleporting on fast passes/shots!)
      if (radarPuckTrail.length > 1) {
        for (let i = 1; i < radarPuckTrail.length; i++) {
          const frac = i / radarPuckTrail.length;
          const [x0, y0] = radarPuckTrail[i - 1];
          const [x1, y1] = radarPuckTrail[i];
          const segDist = Math.hypot(x1 - x0, y1 - y0);
          radCtx.strokeStyle = segDist > 9
            ? `rgba(239, 68, 68, ${frac * 0.85})`
            : `rgba(56, 189, 248, ${frac * 0.72})`;
          radCtx.lineWidth = 1.5 + frac * 3.0;
          radCtx.lineCap = "round";
          radCtx.beginPath();
          radCtx.moveTo(x0, y0);
          radCtx.lineTo(x1, y1);
          radCtx.stroke();
        }
      }

      // 12 Players (side: 0=Home, 1=Away)
      for (const [px, py, side, isG] of radarData.p || []) {
        const [rx, ry] = worldToRadar(px, py, w, h);
        const fill = side === 0 ? homeCol : awayCol;
        radCtx.fillStyle = fill;
        radCtx.strokeStyle = isG ? "#facc15" : "#ffffff";
        radCtx.lineWidth = isG ? 2.2 : 1.5;
        radCtx.beginPath();
        radCtx.arc(rx, ry, isG ? 7.5 : 6.2, 0, Math.PI * 2);
        radCtx.fill();
        radCtx.stroke();
        if (isG) {
          radCtx.fillStyle = "#fff";
          radCtx.font = "900 8px sans-serif";
          radCtx.textAlign = "center";
          radCtx.textBaseline = "middle";
          radCtx.fillText("G", rx, ry + 0.5);
        }
      }

      // Glowing Puck
      if (radarSmoothPuck.init) {
        const rx = radarSmoothPuck.x, ry = radarSmoothPuck.y;
        radCtx.fillStyle = "#ffffff";
        radCtx.strokeStyle = "#38bdf8";
        radCtx.lineWidth = 2;
        radCtx.beginPath();
        radCtx.arc(rx, ry, 4.2, 0, Math.PI * 2);
        radCtx.fill();
        radCtx.stroke();
      }
    }
    radCtx.restore();

    // Rink outer board outline
    radCtx.strokeStyle = "rgba(148, 163, 184, 0.55)";
    radCtx.lineWidth = 2.5;
    radCtx.beginPath();
    radCtx.roundRect(padX, padY, w - padX * 2, h - padY * 2, r);
    radCtx.stroke();
  }

  // ---------- Animated Retro Ice-Rink Standby Backdrop ----------
  const rinkCanvas = el("rinkCanvas");
  const rCtx = rinkCanvas.getContext("2d");
  const puck = { x: 320, y: 224, vx: 3.1, vy: 2.1, trail: [] };

  // ---------- Video-Locked WebSocket Delay Queue (prevents radar & goal spoilers!) ----------
  const wsQueue = [];
  let smoothedLatencyMs = 0;

  function getSyncDelayMs() {
    // In Full Rink mode, render in real-time (0ms lag!) unless audio is unmuted from the video stream
    if (fullRinkMode && video.muted) return 0;
    if (!video.classList.contains("active")) return 0;
    const manual = parseFloat(cfg.sync);
    if (!Number.isNaN(manual) && manual >= 0) return manual * 1000;
    // Auto mode: read exact live-edge latency from hls.js (typically ~3.0-4.5s)
    if (hls && typeof hls.latency === "number" && hls.latency > 0.2 && hls.latency < 20) {
      const target = hls.latency * 1000;
      smoothedLatencyMs = smoothedLatencyMs ? smoothedLatencyMs * 0.92 + target * 0.08 : target;
      return smoothedLatencyMs;
    }
    // Safari native HLS fallback (~3.5s) vs WebRTC (~0.3s)
    return pc ? 300 : 3500;
  }

  let rosterData = null;
  let selectedRosterIdx = 0;
  let livePlayerStats = {};

  function processWsMsg(msg) {
    if (msg.kind === "radar") {
      radarData = msg;
      if (window.MHLIcescape) window.MHLIcescape.updateTelemetry(msg);
      const st = el("radarStatus");
      if (st) {
        const dSec = (getSyncDelayMs() / 1000).toFixed(1);
        st.textContent = getSyncDelayMs() > 100 ? `SYNCED -${dSec}s` : "30HZ LIVE";
        st.classList.add("on");
      }
      return;
    }
    if (msg.state) applyState(msg.state);
    if (msg.standings) renderStandings(msg.standings);
    if (msg.player_stats) {
      livePlayerStats = msg.player_stats;
      renderSelectedRoster();
    }
    if (msg.kind === "event" && msg.event) handleEvent(msg.event);
  }

  function flushWsQueue() {
    if (!wsQueue.length) return;
    const now = performance.now();
    const delayMs = getSyncDelayMs();
    while (wsQueue.length && (now - wsQueue[0].t) >= delayMs) {
      processWsMsg(wsQueue.shift().msg);
    }
    // Cap queue size so background tabs never pile up memory
    if (wsQueue.length > 400) wsQueue.splice(0, wsQueue.length - 400);
  }

  function renderRinkAndFx() {
    flushWsQueue();
    // Ice surface
    const w = rinkCanvas.width, h = rinkCanvas.height;
    rCtx.fillStyle = "#0e1726";
    rCtx.fillRect(0, 0, w, h);

    // Subtle ice sheen
    const grad = rCtx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 340);
    grad.addColorStop(0, "rgba(56, 189, 248, 0.14)");
    grad.addColorStop(1, "rgba(15, 23, 42, 0.0)");
    rCtx.fillStyle = grad;
    rCtx.fillRect(0, 0, w, h);

    // Rink boards
    rCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    rCtx.lineWidth = 4;
    rCtx.strokeRect(24, 24, w - 48, h - 48);

    // Center red line & blue lines
    rCtx.strokeStyle = "rgba(239, 68, 68, 0.45)";
    rCtx.lineWidth = 4;
    rCtx.beginPath(); rCtx.moveTo(w / 2, 26); rCtx.lineTo(w / 2, h - 26); rCtx.stroke();

    rCtx.strokeStyle = "rgba(59, 130, 246, 0.45)";
    rCtx.lineWidth = 4;
    [w * 0.34, w * 0.66].forEach(x => {
      rCtx.beginPath(); rCtx.moveTo(x, 26); rCtx.lineTo(x, h - 26); rCtx.stroke();
    });

    // Center ice circle + MHL watermark
    rCtx.strokeStyle = "rgba(56, 189, 248, 0.35)";
    rCtx.lineWidth = 2.5;
    rCtx.beginPath(); rCtx.arc(w / 2, h / 2, 54, 0, Math.PI * 2); rCtx.stroke();

    rCtx.fillStyle = "rgba(226, 232, 240, 0.12)";
    rCtx.font = "900 32px sans-serif";
    rCtx.textAlign = "center";
    rCtx.textBaseline = "middle";
    rCtx.fillText("MHL", w / 2, h / 2);

    // Creases
    rCtx.strokeStyle = "rgba(239, 68, 68, 0.35)";
    rCtx.beginPath(); rCtx.arc(54, h / 2, 34, -Math.PI / 2, Math.PI / 2); rCtx.stroke();
    rCtx.beginPath(); rCtx.arc(w - 54, h / 2, 34, Math.PI / 2, (3 * Math.PI) / 2); rCtx.stroke();

    // Animated gliding puck
    puck.x += puck.vx;
    puck.y += puck.vy;
    if (puck.x < 36 || puck.x > w - 36) puck.vx *= -1;
    if (puck.y < 36 || puck.y > h - 36) puck.vy *= -1;
    puck.trail.push({ x: puck.x, y: puck.y });
    if (puck.trail.length > 14) puck.trail.shift();

    puck.trail.forEach((pt, idx) => {
      rCtx.fillStyle = `rgba(56, 189, 248, ${(idx / puck.trail.length) * 0.25})`;
      rCtx.beginPath(); rCtx.arc(pt.x, pt.y, 4, 0, Math.PI * 2); rCtx.fill();
    });
    rCtx.fillStyle = "#020617";
    rCtx.strokeStyle = "#38bdf8";
    rCtx.lineWidth = 2;
    rCtx.beginPath(); rCtx.arc(puck.x, puck.y, 6, 0, Math.PI * 2); rCtx.fill(); rCtx.stroke();

    // FX particles
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    if (particles.length) {
      particles = particles.filter(p => p.life > 0.02);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.life -= 0.018;
        fxCtx.globalAlpha = Math.max(0, p.life);
        fxCtx.fillStyle = p.color;
        fxCtx.fillRect(p.x, p.y, p.size, p.size);
      }
      fxCtx.globalAlpha = 1;
    }

    if (fullRinkMode && window.MHLIcescape && icescapeCanvas) {
      window.MHLIcescape.render(icescapeCanvas, currentState, goalFlashActive);
    } else {
      renderRadar();
    }
    requestAnimationFrame(renderRinkAndFx);
  }
  requestAnimationFrame(renderRinkAndFx);

  // ---------- Reactive HUD Updates ----------
  // NHLPA '93 period numbering: 0=1ST, 1=2ND, 2=3RD, 3=OT, 4=FINAL
  function periodLabel(p) {
    if (p === 0) return "1ST";
    if (p === 1) return "2ND";
    if (p === 2) return "3RD";
    if (p === 3) return "OT";
    if (p >= 4) return "FINAL";
    return "PRE";
  }

  function applyState(state) {
    if (!state) return;
    currentState = state;
    const away = state.away || TEAM_META[0];
    const home = state.home || TEAM_META[5];

    el("awayStripe").style.background = away.primary || "#c8102e";
    el("homeStripe").style.background = home.primary || "#e63946";
    if (el("legAwayDot")) el("legAwayDot").style.background = away.primary || "#c8102e";
    if (el("legHomeDot")) el("legHomeDot").style.background = home.primary || "#e63946";
    if (el("legAwayTxt")) el("legAwayTxt").textContent = away.abbr || "AWY";
    if (el("legHomeTxt")) el("legHomeTxt").textContent = home.abbr || "HME";
    el("awayLogo").src = `logos/${away.abbr || "MF"}.png`;
    el("awayLogo").alt = away.abbr || "AWY";
    el("homeLogo").src = `logos/${home.abbr || "DTF"}.png`;
    el("homeLogo").alt = home.abbr || "HME";
    el("awayAbbr").textContent = away.abbr || "AWY";
    el("homeAbbr").textContent = home.abbr || "HME";
    el("awayScore").textContent = away.score ?? 0;
    el("homeScore").textContent = home.score ?? 0;
    el("bugPeriod").textContent = periodLabel(state.period);
    el("bugTime").textContent = state.clock_str || "00:00";

    // Up Next schedule pill
    const upEl = el("upNextBar");
    if (upEl && state.up_next && state.up_next.away && state.up_next.home) {
      const u = state.up_next;
      upEl.innerHTML = `<span><span class="muted">UP NEXT:</span> <img class="pixel-logo tab-logo" src="logos/${u.away.abbr}.png" alt="" />${u.away.abbr} @ <img class="pixel-logo tab-logo" src="logos/${u.home.abbr}.png" alt="" />${u.home.abbr}</span><span class="muted">S${u.season} Â· G${u.game_num}/${u.total_games}</span>`;
      upEl.classList.remove("hidden");
    }

    if (state.status === "LIVE") {
      liveBadge.className = "status-pill live";
      liveBadgeText.textContent = "LIVE";
    } else if (state.status === "DEMO_LIVE") {
      liveBadge.className = "status-pill demo";
      liveBadgeText.textContent = "DEMO LIVE";
    } else {
      liveBadge.className = "status-pill offline";
      liveBadgeText.textContent = state.status === "WAITING_FOR_RETROARCH" ? "WAITING FOR GAME" : "OFFLINE";
    }
  }

  function showGoal(evt) {
    // Non-blocking goal celebration (keeps on-ice skater celebrations 100% unobstructed!)
    const team = evt.team || (evt.side === "away" ? currentState.away : currentState.home);
    const bugEl = evt.side === "away" ? el("bugAway") : el("bugHome");
    bugEl.classList.add("scored");
    setTimeout(() => bugEl.classList.remove("scored"), 3200);

    goalFlashActive = true;
    spawnGoalParticles(team.primary || "#ef4444", team.secondary || "#facc15");
    playGoalHorn();

    clearTimeout(goalTimer);
    goalTimer = setTimeout(() => {
      goalFlashActive = false;
    }, 3400);
  }

  function showSlate(kicker, sub, ms = 4200) {
    el("slateKicker").textContent = kicker;
    el("slateAwayLogo").src = `logos/${currentState.away.abbr || "MF"}.png`;
    el("slateHomeLogo").src = `logos/${currentState.home.abbr || "DTF"}.png`;
    el("slateAwayAbbr").textContent = currentState.away.abbr;
    el("slateAwayScore").textContent = currentState.away.score;
    el("slateHomeAbbr").textContent = currentState.home.abbr;
    el("slateHomeScore").textContent = currentState.home.score;
    el("slateSub").textContent = sub;

    const ov = el("slateOverlay");
    ov.classList.remove("hidden");
    clearTimeout(slateTimer);
    slateTimer = setTimeout(() => ov.classList.add("hidden"), ms);
  }

  function handleEvent(evt) {
    if (!evt) return;
    if (evt.type === "goal") {
      showGoal(evt);
    } else if (evt.type === "period_end") {
      // Hidden so intermissions stay unobstructed
    } else if (evt.type === "game_end") {
      const a = currentState.away, h = currentState.home;
      const winner = h.score >= a.score ? h.name : a.name;
      showSlate("FINAL SCORE", `${winner.toUpperCase()} WINS!`, 5500);
    } else if (evt.type === "game_start") {
      showSlate("PUCK DROP", `${currentState.away.name} AT ${currentState.home.name}`.toUpperCase(), 2600);
    }
  }

  // ---------- Standings & Recent Games ----------
  function renderStandings(standings) {
    if (!standings || !standings.teams) return;
    el("seasonLabel").textContent = standings.season || "Season 1";
    const rows = Object.values(standings.teams).sort((a, b) =>
      (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf)
    );
    el("standingsBody").innerHTML = rows.map(r => {
      return `<tr>
        <td><img class="pixel-logo table-logo" src="logos/${r.abbr}.png" alt="${r.abbr}" /><b>${r.abbr}</b> <span class="muted">${r.name}</span></td>
        <td>${r.w}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td>
        <td class="pts-cell">${r.pts}</td>
      </tr>`;
    }).join("");

    const recent = standings.recent || [];
    el("recentGames").innerHTML = recent.length
      ? recent.slice(0, 6).map(g =>
          `<div class="recent-item">
            <span>${g.away} <b>${g.away_score}</b> â€” <b>${g.home_score}</b> ${g.home}</span>
            <span class="muted">FINAL (${g.winner})</span>
          </div>`
        ).join("")
      : `<div class="muted small">Waiting for completed gamesâ€¦</div>`;
  }

  // Default empty standings before WS connects
  renderStandings({
    season: "Season 1",
    teams: Object.fromEntries(TEAM_META.map(t => [t.abbr, { abbr: t.abbr, name: t.name, w: 0, l: 0, gf: 0, ga: 0, pts: 0 }])),
    recent: [],
  });

  // ---------- Roster Explorer (static fallback + live persistent season stats) ----------
  function renderSelectedRoster() {
    if (!rosterData || !rosterData.teams || !rosterData.teams.length) return;
    const teams = rosterData.teams;
    const team = teams[selectedRosterIdx] || teams[0];
    const tabsEl = el("teamTabs");
    const bodyEl = el("rosterBody");
    const statsArr = livePlayerStats[team.abbr] || [];
    [...tabsEl.children].forEach((b, i) => b.classList.toggle("active", i === selectedRosterIdx));
    bodyEl.innerHTML = (team.players || []).map((p, idx) => {
      const s = statsArr[idx] || p.season || { gp: 0, g: 0, a: 0, pts: 0, pim: 0 };
      return `<tr>
        <td class="muted">${p.jersey ?? "-"}</td>
        <td><b>${p.name}</b></td>
        <td><span class="pos-pill ${p.is_goalie ? "g" : ""}">${p.is_goalie ? "G" : "SK"}</span></td>
        <td>${s.gp}</td>
        <td>${s.g}</td>
        <td>${s.a}</td>
        <td class="pts-cell">${s.pts}</td>
        <td>${s.pim}</td>
      </tr>`;
    }).join("");
  }

  async function loadRosters() {
    try {
      const res = await fetch("roster.json");
      if (!res.ok) return;
      rosterData = await res.json();
      const teams = rosterData.teams || [];
      if (!teams.length) return;

      const tabsEl = el("teamTabs");
      tabsEl.innerHTML = teams.map((t, i) => {
        const meta = TEAM_META[i] || { primary: "#38bdf8" };
        return `<button class="team-tab" style="--tab-color:${meta.primary}" data-idx="${i}"><img class="pixel-logo tab-logo" src="logos/${t.abbr}.png" alt="" />${t.abbr}</button>`;
      }).join("");
      tabsEl.addEventListener("click", (e) => {
        const btn = e.target.closest(".team-tab");
        if (btn) {
          selectedRosterIdx = Number(btn.dataset.idx);
          renderSelectedRoster();
        }
      });
      renderSelectedRoster();
    } catch (_) {}
  }
  loadRosters();

  // ---------- WebSocket Connection to MHL State Server ----------
  function connectWS() {
    if (ws) { try { ws.close(); } catch (_) {} }
    try {
      ws = new WebSocket(cfg.ws);
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        // Apply initial hello immediately so scorebug/standings populate right away
        if (msg.kind === "hello") {
          processWsMsg(msg);
          return;
        }
        wsQueue.push({ t: performance.now(), msg });
      };
      ws.onclose = () => {
        liveBadge.className = "status-pill offline";
        liveBadgeText.textContent = "OFFLINE";
        setTimeout(connectWS, 3500);
      };
      ws.onerror = () => {};
    } catch (_) {}
  }

  // ---------- Video Feed Connection (LL-HLS with native audio -> WebRTC fallback + auto-retry) ----------
  function scheduleVideoRetry(delayMs = 4500) {
    clearTimeout(videoRetryTimer);
    videoRetryTimer = setTimeout(connectVideo, delayMs);
  }

  async function connectVideo() {
    clearTimeout(videoRetryTimer);
    if (pc) { try { pc.close(); } catch (_) {} pc = null; }
    if (hls) { try { hls.destroy(); } catch (_) {} hls = null; }
    video.classList.remove("active");
    btnVideoSound.classList.add("hidden");

    // 1. Try Low-Latency HLS first (carries both H.264 video + Genesis AAC audio & caches on Cloudflare CDN)
    if (cfg.hls && window.Hls && Hls.isSupported()) {
      try {
        const probe = await fetch(cfg.hls, { method: "GET" });
        if (probe.ok) {
          hls = new Hls({ lowLatencyMode: true, liveSyncDurationCount: 2, liveMaxLatencyDurationCount: 5 });
          hls.loadSource(cfg.hls);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            video.play().catch(() => {});
            video.classList.add("active");
            btnVideoSound.classList.remove("hidden");
            feedTag.textContent = "VIDEO: LL-HLS LIVE (AUDIO READY)";
          });
          hls.on(Hls.Events.ERROR, (_, data) => {
            if (data && data.fatal) {
              feedTag.textContent = "VIDEO: RECONNECTINGâ€¦";
              scheduleVideoRetry(3500);
            }
          });
          return;
        }
      } catch (_) {}
    } else if (cfg.hls && video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = cfg.hls;
      video.play().catch(() => {});
      video.classList.add("active");
      btnVideoSound.classList.remove("hidden");
      feedTag.textContent = "VIDEO: HLS LIVE";
      return;
    }

    // 2. Fallback to WebRTC (WHEP) for sub-second video
    if (cfg.whep && window.RTCPeerConnection) {
      try {
        pc = new RTCPeerConnection();
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });
        pc.ontrack = (ev) => {
          video.srcObject = ev.streams[0];
          video.classList.add("active");
          btnVideoSound.classList.remove("hidden");
          feedTag.textContent = "VIDEO: WEBRTC LIVE";
        };
        pc.onconnectionstatechange = () => {
          if (pc && (pc.connectionState === "failed" || pc.connectionState === "disconnected")) {
            feedTag.textContent = "VIDEO: RECONNECTINGâ€¦";
            scheduleVideoRetry(3500);
          }
        };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        const resp = await fetch(cfg.whep, {
          method: "POST",
          headers: { "Content-Type": "application/sdp" },
          body: offer.sdp,
        });
        if (resp.ok) {
          const answerSdp = await resp.text();
          await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
          return;
        }
        pc.close();
        pc = null;
      } catch (_) {
        if (pc) { pc.close(); pc = null; }
      }
    }

    feedTag.textContent = "VIDEO: STANDBY (RETRYINGâ€¦)";
    scheduleVideoRetry(5000);
  }

  // ---------- Controls ----------
  if (btnViewMode) {
    btnViewMode.addEventListener("click", () => {
      fullRinkMode = !fullRinkMode;
      btnViewMode.textContent = fullRinkMode ? "View: Full Rink" : "View: TV Cam";
      if (icescapeCanvas) icescapeCanvas.classList.toggle("hidden", !fullRinkMode);
      if (broadcastWrap) broadcastWrap.classList.toggle("full-rink-mode", fullRinkMode);
      feedTag.textContent = fullRinkMode ? "FULL ICESCAPE · 60FPS PIXEL VIEW" : (video.classList.contains("active") ? "VIDEO: LL-HLS LIVE (AUDIO READY)" : "VIDEO: STANDBY");
      wsQueue.length = 0;
    });
  }

  btnHorn.addEventListener("click", () => {
    hornEnabled = !hornEnabled;
    btnHorn.textContent = hornEnabled ? "Horn: On" : "Horn: Off";
    btnHorn.classList.toggle("active", hornEnabled);
    if (hornEnabled && !audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
  });

  btnTestGoal.addEventListener("click", () => {
    const side = Math.random() < 0.5 ? "away" : "home";
    const team = currentState[side];
    team.score = (team.score || 0) + 1;
    applyState(currentState);
    showGoal({ side, team, scorer: "TEST GOAL TRIGGER" });
  });

  btnConfig.addEventListener("click", () => configDrawer.classList.toggle("hidden"));
  el("btnApplyCfg").addEventListener("click", () => {
    cfg.ws = cfgWs.value.trim();
    cfg.whep = cfgWhep.value.trim();
    cfg.hls = cfgHls.value.trim();
    cfg.sync = cfgSync ? (cfgSync.value.trim() || "auto") : "auto";
    localStorage.setItem("mhl_ws", cfg.ws);
    localStorage.setItem("mhl_whep", cfg.whep);
    localStorage.setItem("mhl_hls", cfg.hls);
    localStorage.setItem("mhl_sync", cfg.sync);
    wsQueue.length = 0;
    connectWS();
    connectVideo();
    configDrawer.classList.add("hidden");
  });

  btnFull.addEventListener("click", () => {
    const stage = el("broadcastStage");
    if (!document.fullscreenElement) stage.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  btnVideoSound.addEventListener("click", () => {
    video.muted = !video.muted;
    btnVideoSound.textContent = video.muted ? "ðŸ”‡ Unmute Game Audio" : "ðŸ”Š Mute Game Audio";
  });

  // Boot
  connectWS();
  connectVideo();
})();
