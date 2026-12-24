/**
 * Melty Hockey League — Full 16-Bit Pixel-Art Icescape Renderer
 * Renders the entire NHLPA '93 rink (boards, crowd, nets, center-ice home team pixel logo)
 * + 60fps smoothly interpolated 16-bit pixel-art skaters, goalies, shadows, and FoxTrax puck!
 */
window.MHLIcescape = (() => {
  // Logical pixel-art resolution (rendered crisp with image-rendering: pixelated)
  // Horizontal stadium view: full 200ft rink fits beautifully across 16:9 / 4:3 screens!
  const W = 480;
  const H = 260;

  // Rink bounds inside 480x260 canvas (leaves room for crowd stands at top/bottom)
  const RINK = { x: 24, y: 34, w: 432, h: 192, r: 34 };

  // Smooth interpolated state for 60fps animation from 20Hz RAM packets
  const smoothPlayers = Array.from({ length: 12 }, (_, i) => ({
    x: 0, y: 0, tx: 0, ty: 0,
    vx: 0, vy: 0,
    facing: i < 6 ? 1 : -1,
    stride: i * 0.9,
    side: i < 6 ? 0 : 1,
    isGoalie: i === 5 || i === 11,
    init: false,
  }));
  const smoothPuck = { x: 0, y: 0, tx: 0, ty: 0, speed: 0, trail: [], init: false };
  const logoCache = {};
  let crowdSeeds = null;

  function getTeamLogo(abbr) {
    if (!abbr) return null;
    if (!logoCache[abbr]) {
      const img = new Image();
      img.src = `logos/${abbr}.png`;
      logoCache[abbr] = img;
    }
    const img = logoCache[abbr];
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  // Convert NHLPA '93 world coords (X in [-132..+132], Y in [-292..+292])
  // to horizontal full-rink canvas coords:
  //   -Y (Home net) -> Left side, +Y (Away net) -> Right side
  //   X -> Vertical across rink width
  function worldToCanvas(wx, wy) {
    const cx = RINK.x + ((wy + 292) / 584) * RINK.w;
    const cy = RINK.y + ((wx + 132) / 264) * RINK.h;
    return [cx, cy];
  }

  function updateTelemetry(radarMsg) {
    if (!radarMsg) return;
    const plist = radarMsg.p || [];
    for (let i = 0; i < Math.min(12, plist.length); i++) {
      const [wx, wy, side, isG] = plist[i];
      const [cx, cy] = worldToCanvas(wx, wy);
      const sp = smoothPlayers[i];
      sp.side = side;
      sp.isGoalie = !!isG;
      if (!sp.init) {
        sp.x = sp.tx = cx;
        sp.y = sp.ty = cy;
        sp.init = true;
      } else {
        const dx = cx - sp.tx;
        const dy = cy - sp.ty;
        if (Math.abs(dx) > 0.35) sp.facing = dx > 0 ? 1 : -1;
        sp.vx = dx;
        sp.vy = dy;
        sp.tx = cx;
        sp.ty = cy;
      }
    }
    if (radarMsg.puck) {
      const [px, py] = worldToCanvas(radarMsg.puck[0], radarMsg.puck[1]);
      if (!smoothPuck.init) {
        smoothPuck.x = smoothPuck.tx = px;
        smoothPuck.y = smoothPuck.ty = py;
        smoothPuck.init = true;
      } else {
        const dx = px - smoothPuck.tx;
        const dy = py - smoothPuck.ty;
        smoothPuck.speed = Math.hypot(dx, dy);
        smoothPuck.tx = px;
        smoothPuck.ty = py;
      }
    }
  }

  function initCrowd(homeCol, awayCol) {
    crowdSeeds = [];
    const palette = [homeCol, awayCol, "#e2e8f0", "#facc15", "#64748b", "#38bdf8", "#f97316"];
    for (let row = 0; row < 2; row++) {
      const yTop = 6 + row * 10;
      const yBot = H - 22 + row * 10;
      for (let x = 22; x < W - 22; x += 9) {
        crowdSeeds.push({
          x: x + ((x * 7 + row * 13) % 3),
          y: yTop,
          c: palette[(x + row * 5) % palette.length],
          phase: (x * 0.31 + row) % 6.28,
        });
        crowdSeeds.push({
          x: x + ((x * 11 + row * 3) % 3),
          y: yBot,
          c: palette[(x * 3 + row * 7) % palette.length],
          phase: (x * 0.27 + row * 2) % 6.28,
        });
      }
    }
  }

  function drawPixelSkater(ctx, p, primary, secondary, isGoalie) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const dir = p.facing >= 0 ? 1 : -1;
    const moving = Math.hypot(p.vx, p.vy) > 0.35;
    const legSwing = moving ? Math.round(Math.sin(p.stride) * 2) : 0;

    // Ice shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
    ctx.fillRect(x - 5, y + 3, 10, 3);

    // Hockey stick
    ctx.fillStyle = "#c28445";
    if (isGoalie) {
      ctx.fillRect(x + dir * 4, y - 2, 2, 6);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(x + dir * 3, y + 3, 5 * dir, 2);
    } else {
      ctx.fillRect(x + dir * 4, y - 3, 2, 6);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(x + dir * 5, y + 2, 4 * dir, 2);
    }

    // Skates / Legs
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x - 3, y + 1 + (legSwing > 0 ? 1 : 0), 2, 3);
    ctx.fillRect(x + 1, y + 1 + (legSwing < 0 ? 1 : 0), 2, 3);

    // Goalie pads (chunky white pads!) or pants
    if (isGoalie) {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(x - 4, y - 1, 3, 4);
      ctx.fillRect(x + 1, y - 1, 3, 4);
      ctx.fillStyle = primary;
      ctx.fillRect(x - 3, y, 1, 2);
      ctx.fillRect(x + 2, y, 1, 2);
    } else {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(x - 3, y - 1, 6, 3);
    }

    // Jersey torso + stripe
    ctx.fillStyle = primary;
    ctx.fillRect(x - (isGoalie ? 5 : 4), y - 6, isGoalie ? 10 : 8, 5);
    ctx.fillStyle = secondary;
    ctx.fillRect(x - (isGoalie ? 5 : 4), y - 3, isGoalie ? 10 : 8, 1);

    // Helmet + face
    ctx.fillStyle = "#fcd5b5";
    ctx.fillRect(x - 2, y - 9, 4, 3);
    ctx.fillStyle = isGoalie ? "#f8fafc" : primary;
    ctx.fillRect(x - 2, y - 10, 4, 2);
  }

  function drawNet(ctx, gx, gy, side) {
    // side: -1 = left net (opening right), +1 = right net (opening left)
    const x = Math.round(gx);
    const y = Math.round(gy);
    const depth = 11;
    const halfH = 13;
    const backX = side < 0 ? x - depth : x + depth;
    const minX = Math.min(x, backX);

    // Net mesh
    ctx.fillStyle = "rgba(241, 245, 249, 0.55)";
    ctx.fillRect(minX, y - halfH, depth, halfH * 2);
    ctx.fillStyle = "rgba(100, 116, 139, 0.45)";
    for (let mx = minX + 2; mx < minX + depth; mx += 3) {
      ctx.fillRect(mx, y - halfH, 1, halfH * 2);
    }
    for (let my = y - halfH + 2; my < y + halfH; my += 3) {
      ctx.fillRect(minX, my, depth, 1);
    }

    // Red goal frame
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - halfH);
    ctx.lineTo(backX, y - halfH + 2);
    ctx.lineTo(backX, y + halfH - 2);
    ctx.lineTo(x, y + halfH);
    ctx.stroke();
  }

  let lastHomeAbbr = "";
  let frameTick = 0;

  function render(canvas, state, goalFlash) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    frameTick++;

    const home = (state && state.home) || { abbr: "DTF", primary: "#e63946", secondary: "#ffffff" };
    const away = (state && state.away) || { abbr: "MF",  primary: "#c8102e", secondary: "#f6c945" };

    if (!crowdSeeds || lastHomeAbbr !== home.abbr) {
      initCrowd(home.primary, away.primary);
      lastHomeAbbr = home.abbr;
    }

    // 1. Arena stands background
    ctx.fillStyle = "#0a0f18";
    ctx.fillRect(0, 0, W, H);

    // Subtle stadium seating tiers
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, W, RINK.y - 4);
    ctx.fillRect(0, RINK.y + RINK.h + 4, W, H - (RINK.y + RINK.h + 4));

    // Animated pixel crowd (bounces faster during goal celebration!)
    const cheerAmp = goalFlash ? 2.2 : 0.45;
    const cheerSpd = goalFlash ? 0.35 : 0.06;
    for (const c of crowdSeeds) {
      const bob = Math.round(Math.sin(frameTick * cheerSpd + c.phase) * cheerAmp);
      ctx.fillStyle = c.c;
      ctx.fillRect(c.x, c.y + bob + 3, 5, 4);
      ctx.fillStyle = "#fcd5b5";
      ctx.fillRect(c.x + 1, c.y + bob, 3, 3);
    }

    // 2. Rink ice surface (classic bright 16-bit NHLPA '93 cyan-tinted ice!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(RINK.x, RINK.y, RINK.w, RINK.h, RINK.r);
    ctx.fillStyle = "#d4f1f9";
    ctx.fill();
    ctx.clip();

    // Subtle Zamboni ice strips
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    for (let sy = RINK.y; sy < RINK.y + RINK.h; sy += 16) {
      ctx.fillRect(RINK.x, sy, RINK.w, 8);
    }

    // Goal lines (left = Home net Y=-250, right = Away net Y=+250)
    const [leftGoalX, midY] = worldToCanvas(0, -250);
    const [rightGoalX] = worldToCanvas(0, 250);
    ctx.fillStyle = "#e11d48";
    ctx.fillRect(Math.round(leftGoalX), RINK.y, 2, RINK.h);
    ctx.fillRect(Math.round(rightGoalX), RINK.y, 2, RINK.h);

    // Blue lines (Y = +-85)
    const [leftBlueX] = worldToCanvas(0, -85);
    const [rightBlueX] = worldToCanvas(0, 85);
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(Math.round(leftBlueX) - 2, RINK.y, 4, RINK.h);
    ctx.fillRect(Math.round(rightBlueX) - 2, RINK.y, 4, RINK.h);

    // Center red line
    const [centerX] = worldToCanvas(0, 0);
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(Math.round(centerX) - 2, RINK.y, 4, RINK.h);
    ctx.fillStyle = "#ffffff";
    for (let dy = RINK.y + 4; dy < RINK.y + RINK.h; dy += 10) {
      ctx.fillRect(Math.round(centerX) - 1, dy, 2, 4);
    }

    // Center ice circle + HOME TEAM PIXEL-ART LOGO stamped under the ice!
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, midY, 26, 0, Math.PI * 2);
    ctx.stroke();

    const homeLogo = getTeamLogo(home.abbr);
    if (homeLogo) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.drawImage(homeLogo, Math.round(centerX - 18), Math.round(midY - 18), 36, 36);
      ctx.restore();
    }

    // 4 End-zone faceoff circles + dots
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 1.5;
    for (const wy of [-185, 185]) {
      for (const wx of [-62, 62]) {
        const [fx, fy] = worldToCanvas(wx, wy);
        ctx.beginPath();
        ctx.arc(fx, fy, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 2, 4, 4);
      }
    }

    // Goal creases
    ctx.fillStyle = "rgba(56, 189, 248, 0.45)";
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(leftGoalX, midY, 15, -Math.PI / 2, Math.PI / 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(rightGoalX, midY, 15, Math.PI / 2, (3 * Math.PI) / 2); ctx.fill(); ctx.stroke();

    // Goal nets
    drawNet(ctx, leftGoalX, midY, -1);
    drawNet(ctx, rightGoalX, midY, 1);

    // 3. Interpolate players & puck smoothly at 60fps
    for (const p of smoothPlayers) {
      if (!p.init) continue;
      p.x += (p.tx - p.x) * 0.34;
      p.y += (p.ty - p.y) * 0.34;
      if (Math.hypot(p.vx, p.vy) > 0.35) p.stride += 0.38;
    }

    if (smoothPuck.init) {
      smoothPuck.x += (smoothPuck.tx - smoothPuck.x) * 0.45;
      smoothPuck.y += (smoothPuck.ty - smoothPuck.y) * 0.45;
      smoothPuck.trail.push({ x: smoothPuck.x, y: smoothPuck.y, hot: smoothPuck.speed > 7.5 });
      if (smoothPuck.trail.length > 18) smoothPuck.trail.shift();
    }

    // Depth-sort all 12 players by Y so foreground skaters overlap background skaters naturally!
    const drawList = smoothPlayers.filter(p => p.init).sort((a, b) => a.y - b.y);
    for (const p of drawList) {
      const team = p.side === 0 ? home : away;
      drawPixelSkater(ctx, p, team.primary, team.secondary, p.isGoalie);
    }

    // 4. Late-90s FoxTrax Puck + Comet Trail!
    if (smoothPuck.init) {
      for (let i = 0; i < smoothPuck.trail.length; i++) {
        const pt = smoothPuck.trail[i];
        const frac = i / smoothPuck.trail.length;
        ctx.fillStyle = pt.hot
          ? `rgba(239, 68, 68, ${frac * 0.72})`
          : `rgba(14, 165, 233, ${frac * 0.52})`;
        const sz = Math.max(2, Math.round(frac * 5));
        ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
      }
      // Puck glow halo + crisp black puck
      ctx.fillStyle = smoothPuck.speed > 7.5 ? "rgba(239, 68, 68, 0.55)" : "rgba(56, 189, 248, 0.55)";
      ctx.fillRect(Math.round(smoothPuck.x) - 3, Math.round(smoothPuck.y) - 3, 7, 7);
      ctx.fillStyle = "#020617";
      ctx.fillRect(Math.round(smoothPuck.x) - 2, Math.round(smoothPuck.y) - 2, 4, 4);
    }

    // Arena overhead light glint
    const sheen = ctx.createLinearGradient(0, RINK.y, 0, RINK.y + RINK.h);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.14)");
    sheen.addColorStop(0.5, "rgba(255, 255, 255, 0)");
    sheen.addColorStop(1, "rgba(15, 23, 42, 0.12)");
    ctx.fillStyle = sheen;
    ctx.fillRect(RINK.x, RINK.y, RINK.w, RINK.h);

    ctx.restore();

    // 5. Classic white + yellow kickplate boards outline
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(RINK.x, RINK.y, RINK.w, RINK.h, RINK.r);
    ctx.stroke();

    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(RINK.x - 2, RINK.y - 2, RINK.w + 4, RINK.h + 4, RINK.r + 2);
    ctx.stroke();
  }

  return { W, H, updateTelemetry, render };
})();
