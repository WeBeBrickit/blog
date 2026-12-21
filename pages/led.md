---
title: 64×16 LED Scoreboard & Skit Gallery
---

<p class="lede">Every animation below is a pixel-accurate capture straight from my Raspberry Pi 2B + dual 32×16 HUB75 RGB LED matrix living-room display (<strong>64×16 pixels</strong>, Python + NumPy). Between live sports scores, portfolio tickers, and weather widgets, the board shuffles through these generative shaders, 3D raycasters, and retro skits.</p>

<style>
.led-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin: 1.25rem 0 1.5rem;
}
.led-filters button {
  font: inherit;
  font-size: 0.85rem;
  font-weight: 700;
  padding: 0.35rem 0.75rem;
  border-radius: 999px;
  border: 2px solid var(--ink, #222);
  background: var(--paper, #fff);
  color: var(--ink, #222);
  cursor: pointer;
  transition: transform 0.1s ease, background 0.15s ease;
}
.led-filters button:hover { transform: translateY(-1px); }
.led-filters button[aria-pressed="true"] {
  background: var(--ink, #222);
  color: var(--paper, #fff);
}
.led-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
}
.led-card {
  border: 2px solid var(--ink, #222);
  border-radius: 10px;
  padding: 0.9rem 1rem 1rem;
  background: var(--paper, #fff);
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.12);
}
.led-card[hidden] { display: none; }
.led-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.4rem;
}
.led-card h3 {
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.25;
}
.led-tag {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: #141820;
  color: #5ef2b8;
}
.led-card p {
  margin: 0 0 0.75rem;
  font-size: 0.92rem;
  line-height: 1.45;
  opacity: 0.9;
}
.led-bezel {
  background: #0a0c10;
  border: 3px solid #262b36;
  border-radius: 8px;
  padding: 0.55rem;
  box-shadow: inset 0 0 14px rgba(0, 0, 0, 0.85);
}
.led-bezel img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 3px;
  image-rendering: pixelated;
  margin: 0;
}
</style>

<div class="led-filters" role="group" aria-label="Filter LED animations">
  <button type="button" data-cat="all" aria-pressed="true">All (31)</button>
  <button type="button" data-cat="liquid" aria-pressed="false">Liquid Art (4)</button>
  <button type="button" data-cat="info" aria-pressed="false">Weather &amp; Info (4)</button>
  <button type="button" data-cat="sports" aria-pressed="false">Live Sports (4)</button>
  <button type="button" data-cat="3d" aria-pressed="false">Win95 &amp; 3D (5)</button>
  <button type="button" data-cat="retro" aria-pressed="false">Retro &amp; Anime (13)</button>
  <button type="button" data-cat="transitions" aria-pressed="false">Transitions (1)</button>
</div>

<div class="led-grid">

  <section class="led-card" data-cat="liquid">
    <div class="led-card-head"><h3>Liquid Art v4 — True 3D Lava Lamp</h3><span class="led-tag">Liquid Art · 3D Raymarch</span></div>
    <p>Nine pop-art wax globules float through real 3D (X, Y, Z) depth — growing huge near the front glass, receding into depth fog in back, and merging with gooey 3D surface tension, Phong gloss, and rising micro-bubbles.</p>
    <div class="led-bezel"><img src="/led/skit_liquid_lava_3d.gif" alt="Liquid Art v4 - True 3D Lava Lamp" loading="eager"></div>
  </section>

  <section class="led-card" data-cat="liquid">
    <div class="led-card-head"><h3>Liquid Art v3 — 2D Pop-Art Oil &amp; Surface Tension</h3><span class="led-tag">Liquid Art · 25 FPS NumPy</span></div>
    <p>Big, high-contrast immiscible oil droplets on a near-black base using area-preserving radial splash displacement, surface-tension phase sharpening, and 3D meniscus highlights.</p>
    <div class="led-bezel"><img src="/led/skit_liquid_oil.gif" alt="Liquid Art v3 - Immiscible Oil" loading="eager"></div>
  </section>

  <section class="led-card" data-cat="liquid">
    <div class="led-card-head"><h3>Liquid Art v2 — "Ethereal Smoke Poofies"</h3><span class="led-tag">Liquid Art · 2D Fluid</span></div>
    <p>A 25 FPS NumPy 2D incompressible Lamb–Oseen eddy simulation where glowing dye wisps physically advect and curl against pitch-black negative space.</p>
    <div class="led-bezel"><img src="/led/skit_liquid_fluid_hc.gif" alt="Liquid Art v2 - Fluid Advection" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="liquid">
    <div class="led-card-head"><h3>Liquid Light Show v1 — "Pink Elephants"</h3><span class="led-tag">Liquid Art · 60s Overhead</span></div>
    <p>Five staggered psychedelic dye drops splash onto an overhead-projector glass plate, blooming and swirling into marbled ribbons with glossy oil-bubble rims.</p>
    <div class="led-bezel"><img src="/led/skit_liquid_light.gif" alt="Liquid Light Show v1" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="info">
    <div class="led-card-head"><h3>Atlanta 5-Day Forecast</h3><span class="led-tag">Weather · Open-Meteo</span></div>
    <p>Five crisp columns across 64×16 with 2-letter day labels, animated 5×5 weather icons, and color-coded HIGH temps that smoothly flip to LOW temps.</p>
    <div class="led-bezel"><img src="/led/widget_forecast_5day.gif" alt="Atlanta 5-Day Forecast" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="info">
    <div class="led-card-head"><h3>Live Atlanta Doppler Radar</h3><span class="led-tag">Weather · NOAA NEXRAD</span></div>
    <p>Stitches live NOAA/IEM NEXRAD radar tiles centered on Atlanta, GA with clear-air clutter filtered out, sweeping an emerald Doppler beam across a 40-minute precipitation loop.</p>
    <div class="led-bezel"><img src="/led/widget_doppler_radar_clean.gif" alt="Live Atlanta Doppler Radar" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="info">
    <div class="led-card-head"><h3>NWS Weather Emergency Alert</h3><span class="led-tag">Weather · Conditional</span></div>
    <p>Polls the National Weather Service API every 5 minutes — hidden from rotation when clear, and automatically injects a severity-colored flashing hazard banner when an active warning drops.</p>
    <div class="led-bezel"><img src="/led/widget_weather_alert.gif" alt="NWS Weather Emergency Alert" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="info">
    <div class="led-card-head"><h3>Real-Time Astronomical Daylight World Map</h3><span class="led-tag">Info · 24h Time-Lapse</span></div>
    <p>Computes the exact real-time subsolar point and solar terminator with pure-black night oceans, vivid daytime continents, fiery twilight band, twinkling city lights, and a pulsing Atlanta beacon.</p>
    <div class="led-bezel"><img src="/led/daylight_map_hc.gif" alt="Real-Time Daylight World Map" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="sports">
    <div class="led-card-head"><h3>Live Football Touchdown — NFL Blitz × Madden '95</h3><span class="led-tag">Live Score Trigger · +6</span></div>
    <p>Automatically fires on live NFL/NCAAF touchdowns: "ON FIRE!" breakaway sprint, Superman dive smashing the orange pylon, endzone ball spike, and flashing Blitz flames + team logo + TD!</p>
    <div class="led-bezel"><img src="/led/skit_football_td_live.gif" alt="Live Football Touchdown" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="sports">
    <div class="led-card-head"><h3>Live Football Field Goal — "IT'S GOOD!"</h3><span class="led-tag">Live Score Trigger · +3</span></div>
    <p>Triggers on live 3-point field goals: night stadium floodlights, kicker booting a golden Blitz turbo spiral through yellow uprights, striped referee throwing both arms up, and team logo + IT'S GOOD!</p>
    <div class="led-bezel"><img src="/led/skit_football_fg_good.gif" alt="Live Football Field Goal" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="sports">
    <div class="led-card-head"><h3>Live NHL Goal Horn Celebration</h3><span class="led-tag">Live Score Trigger · NHL</span></div>
    <p>Triggers automatically whenever any live NHL game's score increases — dressed in the scoring team's jersey color, flashing red goal-horn beacons, and their 16×16 logo + GOAL!</p>
    <div class="led-bezel"><img src="/led/skit_hockey_goal_live.gif" alt="Live NHL Goal Celebration" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="sports">
    <div class="led-card-head"><h3>NHL '94 — The Big Check</h3><span class="led-tag">Sports Skit</span></div>
    <p>Skaters converge at center ice, collide in an impact starburst, and send the puck flying while the hitter celebrates.</p>
    <div class="led-bezel"><img src="/led/skit_hockey_check.gif" alt="NHL 94 Big Check" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="3d">
    <div class="led-card-head"><h3>Windows 95 — True 3D Space Pipes</h3><span class="led-tag">Win95 · Z-Buffered 3D</span></div>
    <p>Pipes grow in all 6 directions (±X, ±Y, ±Z) through a real 3D perspective lattice with Z-buffer occlusion, depth-scaled thickness, distance fog, and shiny 3D sphere joints.</p>
    <div class="led-bezel"><img src="/led/skit_win95_pipes_3d.gif" alt="Windows 95 True 3D Pipes" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="3d">
    <div class="led-card-head"><h3>Windows 95 — 3D Brick Maze</h3><span class="led-tag">Win95 · Raycaster</span></div>
    <p>Generates a brand-new random maze every cycle and raycasts first-person 3D corridors with high-contrast red bricks, bright mortar, 90° turns, and a floating golden orb.</p>
    <div class="led-bezel"><img src="/led/skit_win95_maze_hc.gif" alt="Windows 95 3D Maze" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="3d">
    <div class="led-card-head"><h3>Windows 95 — 2D Shaded Pipes</h3><span class="led-tag">Win95</span></div>
    <p>Six colorful shaded pipes weave randomly across the board turning 90° with glossy spherical elbow joints.</p>
    <div class="led-bezel"><img src="/led/skit_win95_pipes.gif" alt="Windows 95 2D Pipes" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="3d">
    <div class="led-card-head"><h3>Windows 95 — Starfield Hyperdrive</h3><span class="led-tag">Win95 · 3D</span></div>
    <p>Classic 3D starfield expanding from the center and accelerating into glowing cyan/white hyperdrive warp streaks.</p>
    <div class="led-bezel"><img src="/led/skit_win95_starfield.gif" alt="Windows 95 Starfield" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="3d">
    <div class="led-card-head"><h3>360° 3D Camera Orbit</h3><span class="led-tag">3D Voxel · Parallax</span></div>
    <p>Real-time Z-buffered 3D voxel bust orbiting smoothly 360° with high-contrast chiaroscuro shading while a 2-layer sunset skyline and streetlights whip around in parallax.</p>
    <div class="led-bezel"><img src="/led/skit_camera_orbit_hc.gif" alt="360 Degree 3D Camera Orbit" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Cowboy Bebop — Swordfish II</h3><span class="led-tag">Anime</span></div>
    <p>Top-down crimson Swordfish II skimming over shimmering blue water with a cast shadow and an animated sea-foam wake that dissolves organically into mist.</p>
    <div class="led-bezel"><img src="/led/skit_swordfish.gif" alt="Cowboy Bebop Swordfish II" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>AKIRA — 3D Z-Axis Bike Slide</h3><span class="led-tag">Anime · 3D</span></div>
    <p>Kaneda's red bike whips past the foreground-left lens and skids sideways away into the dark concrete lot — carving twin tire tracks, cyan/gold sparks, and billowing tire smoke.</p>
    <div class="led-bezel"><img src="/led/skit_akira_slide.gif" alt="AKIRA Bike Slide" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Bad Apple!! (Grayscale 64×16)</h3><span class="led-tag">Anime · Video Clip</span></div>
    <p>Original Touhou Bad Apple!! apple-toss sequence center-cropped to 64×16 grayscale and played back from compressed RAM frames.</p>
    <div class="led-bezel"><img src="/led/ba_real_clipA.gif" alt="Bad Apple Grayscale" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Procedural 12×8 Alien Parade</h3><span class="led-tag">Generative · TouchDesigner Port</span></div>
    <p>Live-generates 7 brand-new symmetrical two-frame Space Invaders every run using my 2022 generator rules (V-antennae, flared torso, flipping arms, random-walk tentacles) in random neon HSV colors.</p>
    <div class="led-bezel"><img src="/led/skit_alien_parade.gif" alt="Procedural Alien Parade" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>007 James Bond — Classic Gunbarrel</h3><span class="led-tag">Cinema</span></div>
    <p>Marching white dots expand into the rifled scope, track Bond walking to center, iconic turn and muzzle flash, then a wavy crimson curtain drips down as the scope slumps.</p>
    <div class="led-bezel"><img src="/led/skit_bond_gunbarrel.gif" alt="007 Gunbarrel" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Kirby Victory Dance</h3><span class="led-tag">Retro Gaming</span></div>
    <p>Cleaned at full resolution first, then smoothly LANCZOS-downscaled at 2× zoom with X locked dead-center and Y-only vertical camera tracking.</p>
    <div class="led-bezel"><img src="/led/skit_kirby_dance_clean.gif" alt="Kirby Victory Dance" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Jedi Pepe Lightsaber Parade</h3><span class="led-tag">Pixel Art · 1:1 Native</span></div>
    <p>Five native-resolution 28×16 Jedi Pepes scrolling across in a staggered cyan/red lightsaber wave with zero scaling blur.</p>
    <div class="led-bezel"><img src="/led/skit_jedi_pepe.gif" alt="Jedi Pepe Lightsaber Parade" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Nyan Cat</h3><span class="led-tag">Internet Classic</span></div>
    <p>Deep space sky, twinkling scrolling stars, waving 6-stripe rainbow, and Pop-Tart cat cruising across all 64 pixels.</p>
    <div class="led-bezel"><img src="/led/skit_nyan_cat.gif" alt="Nyan Cat" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Link vs. Octorok</h3><span class="led-tag">NES Classic</span></div>
    <p>Link blocks an Octorok rock off his shield, blasts it with a flashing Master Sword beam, and scoops up the bouncing Blue Rupee.</p>
    <div class="led-bezel"><img src="/led/skit_link.gif" alt="Link vs Octorok" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Super Mario</h3><span class="led-tag">NES Classic</span></div>
    <p>Mario stomps a Goomba flat, bonks the golden ? block for a spinning coin, and dives cleanly down the green warp pipe.</p>
    <div class="led-bezel"><img src="/led/skit_mario.gif" alt="Super Mario" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Ms. Pac-Man Act I — "They Meet"</h3><span class="led-tag">Arcade</span></div>
    <p>Inky chases Pac-Man, Pinky chases Ms. Pac-Man, they meet in the center and a pulsing red pixel heart pops up.</p>
    <div class="led-bezel"><img src="/led/skit_mspac_they_meet.gif" alt="Ms. Pac-Man Act I" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>Ms. Pac-Man Act II — "The Chase"</h3><span class="led-tag">Arcade</span></div>
    <p>Playful high-speed back-and-forth chase across all 64 pixels.</p>
    <div class="led-bezel"><img src="/led/skit_mspac_the_chase.gif" alt="Ms. Pac-Man Act II" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="retro">
    <div class="led-card-head"><h3>OG Pac-Man — Power-Pellet Chase</h3><span class="led-tag">Arcade</span></div>
    <p>Red Blinky chases Pac-Man left-to-right, then frightened blue Blinky flees right-to-left.</p>
    <div class="led-bezel"><img src="/led/skit_pacman_chase.gif" alt="OG Pac-Man Chase" loading="lazy"></div>
  </section>

  <section class="led-card" data-cat="transitions">
    <div class="led-card-head"><h3>Standardized Transition Showcase (All 8!)</h3><span class="led-tag">Engine · Framebuffer FX</span></div>
    <p>Every major segment swaps using a shuffled bag of 8 framebuffer transitions: Slitscan Slide, CRT Power-Off/On, VHS Glitch Burst, Pixel Dissolve, Venetian Blinds, Iris Circle, Horizontal Slide, and Vertical Elevator.</p>
    <div class="led-bezel"><img src="/led/transitions_showcase.gif" alt="Transitions Showcase" loading="lazy"></div>
  </section>

</div>

<script>
document.querySelectorAll(".led-filters button").forEach(function (btn) {
  btn.addEventListener("click", function () {
    var cat = btn.dataset.cat;
    document.querySelectorAll(".led-filters button").forEach(function (b) {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    document.querySelectorAll(".led-card").forEach(function (card) {
      card.hidden = cat !== "all" && card.dataset.cat !== cat;
    });
  });
});
</script>
