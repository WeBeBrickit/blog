(() => {
  'use strict';

  const BTN = {
    A:      0x01,
    B:      0x02,
    SELECT: 0x04,
    START:  0x08,
    RIGHT:  0x10,
    LEFT:   0x20,
    UP:     0x40,
    DOWN:   0x80,
  };

  const KEY_MAP = {
    ArrowLeft:  BTN.LEFT,
    ArrowRight: BTN.RIGHT,
    ArrowUp:    BTN.UP,
    ArrowDown:  BTN.DOWN,
    KeyX:       BTN.A,
    Space:      BTN.A,
    ShiftRight: BTN.A,
    KeyZ:       BTN.B,
    ShiftLeft:  BTN.LEFT,
    Enter:      BTN.START,
    Backspace:  BTN.SELECT,
  };

  const GB_FPS = 59.7275;
  const FRAME_MS = 1000 / GB_FPS;
  const DB_NAME = 'kirby-pinball-tallview-db';
  const STORE_NAME = 'saves';
  const CACHED_ROM_KEY = 'rom:kirby-cached';

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const screenWrap = document.getElementById('screenWrap');
  const overlay = document.getElementById('overlay');
  const overlayMsg = document.getElementById('overlayMsg');
  const modeBadge = document.getElementById('modeBadge');
  const fpsCounter = document.getElementById('fpsCounter');
  const toastEl = document.getElementById('toast');
  const touchLayer = document.getElementById('touchLayer');
  const appEl = document.querySelector('.app');

  const btnSave = document.getElementById('btnSave');
  const btnLoad = document.getElementById('btnLoad');
  const btnMute = document.getElementById('btnMute');
  const btnColor = document.getElementById('btnColor');
  const btnTouch = document.getElementById('btnTouch');
  const btnReset = document.getElementById('btnReset');
  const btnFull = document.getElementById('btnFull');
  const btnExitFull = document.getElementById('btnExitFull');

  let Module = null;
  let running = false;
  let romKey = 'kirby-pinball-tallview';
  let videoW = 160;
  let videoH = 432;
  let imageData = null;

  let keyMask = 0;
  let muted = false;
  let colorCorrection = false;

  let audioCtx = null;
  let audioNode = null;
  let audioReady = false;
  let audioInitPromise = null;

  let lastTs = 0;
  let accumMs = 0;
  let fpsFrames = 0;
  let fpsLastTs = 0;
  let lastSramSave = 0;

  let toastTimer = null;
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // ---------------- IndexedDB ----------------
  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbSet(key, bytes) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(bytes, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      console.warn('IndexedDB save failed:', e);
    }
  }

  async function dbGet(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IndexedDB load failed:', e);
      return null;
    }
  }

  // ---------------- Audio (iOS Safari safe) ----------------
  function ensureAudio() {
    if (!Module) return;
    try {
      if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
        navigator.audioSession.type = 'playback';
      }
    } catch (_) {}

    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended' || audioCtx.state === 'interrupted') {
      audioCtx.resume().catch(() => {});
    }
    if (!audioInitPromise) {
      audioInitPromise = audioCtx.audioWorklet
        .addModule('/pinball/audio-worklet.js')
        .then(() => {
          audioNode = new AudioWorkletNode(audioCtx, 'tallview-audio', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2],
            processorOptions: { srcRate: Module._tv_audio_sample_rate() },
          });
          audioNode.connect(audioCtx.destination);
          audioNode.port.postMessage({ type: 'mute', muted });
          audioReady = true;
          if (audioCtx.state !== 'running') {
            audioCtx.resume().catch(() => {});
          }
        })
        .catch((err) => {
          console.error('AudioWorklet init failed:', err);
          audioInitPromise = null;
        });
    }
  }

  function unlockAudioOnGesture() {
    if (running) ensureAudio();
  }
  window.addEventListener('touchstart', unlockAudioOnGesture, { passive: true });
  window.addEventListener('touchend', unlockAudioOnGesture, { passive: true });
  window.addEventListener('click', unlockAudioOnGesture);
  window.addEventListener('pointerdown', unlockAudioOnGesture);
  window.addEventListener('keydown', unlockAudioOnGesture);

  // ---------------- SRAM & Save States ----------------
  async function saveSRAM() {
    if (!Module || !running) return;
    const size = Module._tv_sram_size();
    const ptr = Module._tv_sram_ptr();
    if (!size || !ptr) return;
    const copy = new Uint8Array(Module.HEAPU8.subarray(ptr, ptr + size));
    await dbSet(`sram:${romKey}`, copy);
  }

  async function loadSRAM() {
    const data = await dbGet(`sram:${romKey}`);
    if (!data) return;
    const size = Module._tv_sram_size();
    const ptr = Module._tv_sram_ptr();
    if (size && ptr && data.byteLength === size) {
      Module.HEAPU8.set(new Uint8Array(data), ptr);
    }
  }

  async function saveState() {
    if (!Module || !running) return;
    const size = Module._tv_state_size();
    if (!size) return;
    const ptr = Module._tv_malloc(size);
    const written = Module._tv_save_state(ptr);
    if (written > 0) {
      const copy = new Uint8Array(Module.HEAPU8.subarray(ptr, ptr + written));
      await dbSet(`state:${romKey}`, copy);
      showToast('State saved (F5)');
    }
    Module._tv_free(ptr);
  }

  async function loadState() {
    if (!Module || !running) return;
    const data = await dbGet(`state:${romKey}`);
    if (!data) {
      showToast('No saved state yet');
      return;
    }
    const bytes = new Uint8Array(data);
    const ptr = Module._tv_malloc(bytes.length);
    Module.HEAPU8.set(bytes, ptr);
    const ok = Module._tv_load_state(ptr, bytes.length);
    Module._tv_free(ptr);
    if (audioReady) audioNode.port.postMessage({ type: 'clear' });
    showToast(ok ? 'State loaded (F7)' : 'State load failed');
  }

  // ---------------- Gamepad ----------------
  function pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let mask = 0;
    for (const pad of pads) {
      if (!pad) continue;
      if (pad.buttons[0]?.pressed || pad.buttons[5]?.pressed) mask |= BTN.A;
      if (pad.buttons[1]?.pressed || pad.buttons[2]?.pressed) mask |= BTN.B;
      if (pad.buttons[4]?.pressed) mask |= BTN.LEFT;
      if (pad.buttons[8]?.pressed) mask |= BTN.SELECT;
      if (pad.buttons[9]?.pressed) mask |= BTN.START;
      if (pad.buttons[12]?.pressed || pad.axes[1] < -0.5) mask |= BTN.UP;
      if (pad.buttons[13]?.pressed || pad.axes[1] >  0.5) mask |= BTN.DOWN;
      if (pad.buttons[14]?.pressed || pad.axes[0] < -0.5) mask |= BTN.LEFT;
      if (pad.buttons[15]?.pressed || pad.axes[0] >  0.5) mask |= BTN.RIGHT;
    }
    return mask;
  }

  // ---------------- ROM Loading ----------------
  async function loadRomBytes(bytes, toastText = 'Loaded — tap anywhere for sound') {
    if (!Module) return false;
    const ptr = Module._tv_malloc(bytes.length);
    Module.HEAPU8.set(bytes, ptr);
    const mode = Module._tv_load_rom(ptr, bytes.length);
    Module._tv_free(ptr);

    if (!mode) {
      showToast('Failed to load ROM');
      return false;
    }

    await loadSRAM();

    videoW = Module._tv_video_width();
    videoH = Module._tv_video_height();
    canvas.width = videoW;
    canvas.height = videoH;
    screenWrap.style.aspectRatio = `${videoW} / ${videoH}`;
    imageData = ctx.createImageData(videoW, videoH);

    modeBadge.textContent =
      mode === 3 ? '3-Tier 160×432' : mode === 2 ? 'Tall View 160×280' : 'Standard 160×144';
    overlay.classList.add('hidden');
    btnSave.disabled = false;
    btnLoad.disabled = false;
    btnReset.disabled = false;

    running = true;
    lastTs = performance.now();
    accumMs = 0;
    fpsLastTs = lastTs;
    fpsFrames = 0;
    lastSramSave = lastTs;

    showToast(toastText);
    return true;
  }

  async function handleFile(file) {
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const ok = await loadRomBytes(bytes, `${file.name} loaded & cached!`);
      if (ok) await dbSet(CACHED_ROM_KEY, bytes);
      ensureAudio();
    } catch (err) {
      console.error(err);
      showToast(`Load error: ${err.message}`);
    }
  }

  // ---------------- Touch Controls ----------------
  const activeTouches = new Map();
  function computeTouchMask() {
    if (!activeTouches.size) return 0;
    let m = 0;
    for (const action of activeTouches.values()) {
      switch (action) {
        case 'START':     m |= BTN.START; break;
        case 'R_FLIPPER': m |= BTN.A;     break;
        case 'L_FLIPPER': m |= BTN.LEFT;  break;
        case 'TILT':      m |= BTN.B;     break;
        case 'UP':        m |= BTN.UP;    break;
        case 'DOWN':      m |= BTN.DOWN;  break;
      }
    }
    return m;
  }

  // ---------------- Main Loop ----------------
  function stepFrame() {
    const mask = keyMask | computeTouchMask() | pollGamepad();
    Module._tv_set_input(mask);
    const audioFrames = Module._tv_run_frame();

    if (audioReady && audioFrames > 0) {
      const aPtr = Module._tv_audio_ptr();
      const slice = new Float32Array(
        Module.HEAPF32.subarray(aPtr >> 2, (aPtr >> 2) + audioFrames * 2)
      );
      audioNode.port.postMessage({ type: 'samples', data: slice }, [slice.buffer]);
    }
  }

  function renderFrame() {
    const vPtr = Module._tv_video_ptr();
    const len = videoW * videoH * 4;
    imageData.data.set(Module.HEAPU8.subarray(vPtr, vPtr + len));
    ctx.putImageData(imageData, 0, 0);
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!running) return;

    const dt = Math.min(ts - lastTs, 100);
    lastTs = ts;
    accumMs += dt;

    let ran = 0;
    while (accumMs >= FRAME_MS && ran < 3) {
      stepFrame();
      accumMs -= FRAME_MS;
      ran++;
      fpsFrames++;
    }
    if (ran > 0) renderFrame();

    if (ts - fpsLastTs >= 1000) {
      const fps = (fpsFrames * 1000) / (ts - fpsLastTs);
      fpsCounter.textContent = `${fps.toFixed(1)} fps`;
      fpsFrames = 0;
      fpsLastTs = ts;
    }

    if (ts - lastSramSave >= 5000) {
      lastSramSave = ts;
      saveSRAM();
    }
  }

  // ---------------- Input & iOS Zoom Lock ----------------
  window.addEventListener('keydown', (e) => {
    if (e.code === 'F5') { e.preventDefault(); saveState(); return; }
    if (e.code === 'F7') { e.preventDefault(); loadState(); return; }
    if (e.code === 'KeyM') { toggleMute(); return; }
    const bit = KEY_MAP[e.code];
    if (bit) {
      e.preventDefault();
      keyMask |= bit;
    }
  });

  window.addEventListener('keyup', (e) => {
    const bit = KEY_MAP[e.code];
    if (bit) {
      e.preventDefault();
      keyMask &= ~bit;
    }
  });

  window.addEventListener('blur', () => { keyMask = 0; activeTouches.clear(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveSRAM();
  });

  const stageEl = document.getElementById('dropZone');
  let lastTouchEnd = 0;
  stageEl.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEnd <= 350) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });
  stageEl.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  stageEl.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });

  document.querySelectorAll('.touch-zone').forEach((el) => {
    const action = el.dataset.action;
    el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add('pressed');
      activeTouches.set(e.pointerId, action);
      ensureAudio();
    });
    const release = (e) => {
      el.classList.remove('pressed');
      activeTouches.delete(e.pointerId);
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  });

  if (window.matchMedia('(pointer: coarse)').matches) {
    touchLayer.classList.add('visible');
    btnTouch.classList.add('active');
  }

  function toggleMute() {
    muted = !muted;
    btnMute.textContent = muted ? 'Sound: Off' : 'Sound: On';
    btnMute.classList.toggle('active', muted);
    if (audioReady) audioNode.port.postMessage({ type: 'mute', muted });
  }

  document.getElementById('romInput').addEventListener('change', (e) => handleFile(e.target.files[0]));
  document.getElementById('romInputOverlay').addEventListener('change', (e) => handleFile(e.target.files[0]));
  btnSave.addEventListener('click', saveState);
  btnLoad.addEventListener('click', loadState);
  btnMute.addEventListener('click', toggleMute);
  btnColor.addEventListener('click', () => {
    colorCorrection = !colorCorrection;
    btnColor.textContent = colorCorrection ? 'LCD Color: On' : 'LCD Color: Off';
    btnColor.classList.toggle('active', colorCorrection);
    if (Module) Module._tv_set_color_correction(colorCorrection ? 1 : 0);
  });
  btnTouch.addEventListener('click', () => {
    const on = touchLayer.classList.toggle('visible');
    btnTouch.classList.toggle('active', on);
  });
  btnReset.addEventListener('click', () => {
    if (Module) {
      Module._tv_reset();
      if (audioReady) audioNode.port.postMessage({ type: 'clear' });
      showToast('Game reset');
    }
  });

  function setFullscreenUi(on) {
    appEl.classList.toggle('fullscreen-ui', on);
    btnFull.classList.toggle('active', on);
  }
  btnFull.addEventListener('click', () => {
    const entering = !appEl.classList.contains('fullscreen-ui');
    setFullscreenUi(entering);
    if (entering) document.documentElement.requestFullscreen?.().catch?.(() => {});
    else if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {});
  });
  btnExitFull?.addEventListener('click', () => {
    setFullscreenUi(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && appEl.classList.contains('fullscreen-ui')) {
      setFullscreenUi(false);
    }
  });

  const dropZone = document.getElementById('dropZone');
  dropZone.addEventListener('dragover', (e) => e.preventDefault());
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  });

  async function boot() {
    try {
      Module = await createGambatteTallView({
        locateFile: (p) => `/pinball/${p}?v=14`,
      });
      requestAnimationFrame(loop);

      const cached = await dbGet(CACHED_ROM_KEY);
      if (cached && cached.byteLength > 0) {
        await loadRomBytes(new Uint8Array(cached), 'Auto-loaded — tap anywhere for sound');
        return;
      }
      overlayMsg.textContent = "Drop Kirby's Pinball Land (.gb or DX .gbc) here to play.";
    } catch (err) {
      console.error(err);
      overlayMsg.textContent = `WASM failed to load: ${err.message}`;
    }
  }

  boot();
})();
