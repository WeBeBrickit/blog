/**
 * Melty Hockey League — Authentic Genesis Tall-View Full Icescape Renderer
 * Composites the real 320x648 Sega Genesis NHLPA '93 full-rink arena PNG
 * with 60fps smoothly interpolated 16-bit pixel-art skaters, goalies,
 * home-team center-ice pixel logo, and late-90s FoxTrax puck!
 */
window.MHLIcescape = (() => {
  // Exact 1:1 native Sega Genesis ROM tilemap dimensions (48x85 tiles = 384x680 px)
  const W = 384;
  const H = 680;
  const ORIGIN_X = 192;
  const ORIGIN_Y = 360;

  const rinkImg = new Image();
  rinkImg.src = "rink_genesis.png?v=2";

  const smoothPlayers = Array.from({ length: 12 }, (_, i) => ({
    x: W / 2, y: H / 2, tx: W / 2, ty: H / 2,
    vx: 0, vy: 0,
    facing: 1,
    stride: i * 0.9,
    side: i < 6 ? 0 : 1,
    isGoalie: i === 5 || i === 11,
    init: false,
  }));
  const smoothPuck = { x: W / 2, y: H / 2, tx: W / 2, ty: H / 2, speed: 0, trail: [], init: false };
  const logoCache = {};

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

  // Exact 1:1 pixel mapping matching ROM tilemap (world (0,0) = center ice (192, 360))
  function worldToCanvas(wx, wy) {
    return [ORIGIN_X + wx, ORIGIN_Y - wy];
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

  function drawPixelSkater(ctx, p, primary, secondary, isGoalie) {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const dir = p.facing >= 0 ? 1 : -1;
    const moving = Math.hypot(p.vx, p.vy) > 0.4;
    const legSwing = moving ? Math.round(Math.sin(p.stride) * 2) : 0;

    // Ice shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.34)";
    ctx.fillRect(x - 6, y + 3, 12, 3);

    // Hockey stick
    ctx.fillStyle = "#b87a3d";
    if (isGoalie) {
      ctx.fillRect(x + dir * 5, y - 3, 2, 8);
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(x + dir * 4, y + 4, 6 * dir, 2);
    } else {
      ctx.fillRect(x + dir * 5, y - 4, 2, 7);
      ctx.fillStyle = "#111827";
      ctx.fillRect(x + dir * 6, y + 2, 5 * dir, 2);
    }

    // Skates / Legs
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(x - 4, y + 1 + (legSwing > 0 ? 1 : 0), 3, 3);
    ctx.fillRect(x + 1, y + 1 + (legSwing < 0 ? 1 : 0), 3, 3);

    // Goalie pads or pants
    if (isGoalie) {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(x - 5, y - 2, 4, 5);
      ctx.fillRect(x + 1, y - 2, 4, 5);
      ctx.fillStyle = primary;
      ctx.fillRect(x - 4, y - 1, 2, 3);
      ctx.fillRect(x + 2, y - 1, 2, 3);
    } else {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(x - 4, y - 2, 8, 4);
    }

    // Jersey torso + stripe + dark 16-bit outline
    const tw = isGoalie ? 12 : 10;
    const tx = x - tw / 2;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(tx - 1, y - 9, tw + 2, 8);
    ctx.fillStyle = primary;
    ctx.fillRect(tx, y - 8, tw, 6);
    ctx.fillStyle = secondary;
    ctx.fillRect(tx, y - 4, tw, 2);

    // Helmet + face
    ctx.fillStyle = "#fcd5b5";
    ctx.fillRect(x - 3, y - 12, 6, 4);
    ctx.fillStyle = isGoalie ? "#f8fafc" : primary;
    ctx.fillRect(x - 3, y - 14, 6, 3);
  }

  function render(canvas, state, goalFlash) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    const home = (state && state.home) || { abbr: "DTF", primary: "#e63946", secondary: "#ffffff" };
    const away = (state && state.away) || { abbr: "MF",  primary: "#c8102e", secondary: "#f6c945" };

    // 1. Authentic Sega Genesis NHLPA '93 Full-Rink PNG backdrop!
    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, W, H);
    if (rinkImg.complete && rinkImg.naturalWidth > 0) {
      ctx.drawImage(rinkImg, 0, 0, W, H);
    }

    // Subtle home-team pixel-art logo over center-ice faceoff dot
    const [cx0, cy0] = worldToCanvas(0, 0);
    const homeLogo = getTeamLogo(home.abbr);
    if (homeLogo) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.drawImage(homeLogo, Math.round(cx0 - 16), Math.round(cy0 - 16), 32, 32);
      ctx.restore();
    }

    // Crisp 16-bit goal nets on both red goal lines (world Y = +256 and -256)
    const drawNet = (gx, gy, up) => {
      const x = Math.round(gx), y = Math.round(gy);
      const halfW = 19, depth = 13;
      const topY = up ? y - depth : y;
      ctx.fillStyle = "rgba(241, 245, 249, 0.55)";
      ctx.fillRect(x - halfW, topY, halfW * 2, depth);
      ctx.fillStyle = "rgba(100, 116, 139, 0.5)";
      for (let mx = x - halfW + 2; mx < x + halfW; mx += 3) ctx.fillRect(mx, topY, 1, depth);
      for (let my = topY + 2; my < topY + depth; my += 3) ctx.fillRect(x - halfW, my, halfW * 2, 1);
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (up) {
        ctx.moveTo(x - halfW, y); ctx.lineTo(x - halfW + 2, y - depth);
        ctx.lineTo(x + halfW - 2, y - depth); ctx.lineTo(x + halfW, y);
      } else {
        ctx.moveTo(x - halfW, y); ctx.lineTo(x - halfW + 2, y + depth);
        ctx.lineTo(x + halfW - 2, y + depth); ctx.lineTo(x + halfW, y);
      }
      ctx.stroke();
    };
    const [tgx, tgy] = worldToCanvas(0, 256);
    const [bgx, bgy] = worldToCanvas(0, -256);
    drawNet(tgx, tgy, true);
    drawNet(bgx, bgy, false);

    // 2. Interpolate players & puck smoothly at 60fps
    for (const p of smoothPlayers) {
      if (!p.init) continue;
      p.x += (p.tx - p.x) * 0.36;
      p.y += (p.ty - p.y) * 0.36;
      if (Math.hypot(p.vx, p.vy) > 0.4) p.stride += 0.38;
    }

    if (smoothPuck.init) {
      smoothPuck.x += (smoothPuck.tx - smoothPuck.x) * 0.48;
      smoothPuck.y += (smoothPuck.ty - smoothPuck.y) * 0.48;
      smoothPuck.trail.push({ x: smoothPuck.x, y: smoothPuck.y, hot: smoothPuck.speed > 7.5 });
      if (smoothPuck.trail.length > 18) smoothPuck.trail.shift();
    }

    // Depth-sort all 12 players by Y
    const drawList = smoothPlayers.filter(p => p.init).sort((a, b) => a.y - b.y);
    for (const p of drawList) {
      const team = p.side === 0 ? home : away;
      drawPixelSkater(ctx, p, team.primary, team.secondary, p.isGoalie);
    }

    // 3. Late-90s FoxTrax Puck + Comet Trail
    if (smoothPuck.init) {
      for (let i = 0; i < smoothPuck.trail.length; i++) {
        const pt = smoothPuck.trail[i];
        const frac = i / smoothPuck.trail.length;
        ctx.fillStyle = pt.hot
          ? `rgba(239, 68, 68, ${frac * 0.78})`
          : `rgba(14, 165, 233, ${frac * 0.55})`;
        const sz = Math.max(2, Math.round(frac * 5));
        ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
      }
      ctx.fillStyle = smoothPuck.speed > 7.5 ? "rgba(239, 68, 68, 0.65)" : "rgba(56, 189, 248, 0.65)";
      ctx.fillRect(Math.round(smoothPuck.x) - 3, Math.round(smoothPuck.y) - 3, 7, 7);
      ctx.fillStyle = "#020617";
      ctx.fillRect(Math.round(smoothPuck.x) - 2, Math.round(smoothPuck.y) - 2, 4, 4);
    }

    // Subtle red goal flash along boards when a goal scores!
    if (goalFlash) {
      ctx.strokeStyle = "rgba(239, 68, 68, 0.65)";
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);
    }
  }

  return { W, H, updateTelemetry, render };
})();
