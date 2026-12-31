(() => {
  const STORAGE_KEY = 'elementales-pomodoro-v1';
  const SETTINGS = ['study', 'rest', 'cycles'];
  const BASE_TITLE = document.title;

  let state = 'idle';
  let period = 'study';
  let cycle = 1;
  let deadline = 0;
  let left = 0;
  let totalMs = 0;
  let interval = null;
  let audio = null;
  let fallbackAudio = null;
  let fallbackUrls = null;
  let fallbackSeq = 0;
  let lastClock = '';
  let lastDocTitle = BASE_TITLE;

  const todayKey = () => {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')
    ].join('-');
  };

  let prefs = {
    study: '25',
    rest: '5',
    cycles: '4',
    muted: false,
    todayDate: todayKey(),
    todayMinutes: 0,
    todayBlocks: 0
  };

  function syncDailyDate() {
    const key = todayKey();
    if (prefs.todayDate !== key) {
      prefs.todayDate = key;
      prefs.todayMinutes = 0;
      prefs.todayBlocks = 0;
    }
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(storage.get(STORAGE_KEY));
      if (!saved || typeof saved !== 'object') return;
      SETTINGS.forEach(id => {
        const el = byId(id);
        const val = String(saved[id] || '');
        if (el && [...el.options].some(opt => opt.value === val)) {
          prefs[id] = val;
        }
      });
      prefs.muted = Boolean(saved.muted);
      if (typeof saved.todayDate === 'string' && saved.todayDate === todayKey()) {
        const mins = Number(saved.todayMinutes);
        const blocks = Number(saved.todayBlocks);
        prefs.todayMinutes = Number.isFinite(mins) && mins >= 0 && mins <= 1440 ? Math.floor(mins) : 0;
        prefs.todayBlocks = Number.isFinite(blocks) && blocks >= 0 && blocks <= 200 ? Math.floor(blocks) : 0;
      }
    } catch {}
  }

  function savePrefs() {
    syncDailyDate();
    storage.set(STORAGE_KEY, JSON.stringify(prefs));
  }

  loadPrefs();
  SETTINGS.forEach(id => { byId(id).value = prefs[id]; });

  const value = id => Number(byId(id).value);
  const duration = p => value(p) * 60000;

  function emitState(clockText) {
    window.dispatchEvent(new CustomEvent('elementales:timer-state', {
      detail: {
        state,
        period,
        clock: clockText || lastClock || '25:00',
        todayMinutes: prefs.todayMinutes,
        todayBlocks: prefs.todayBlocks
      }
    }));
  }

  function syncPresets() {
    const currentKey = byId('study').value + '-' + byId('rest').value + '-' + byId('cycles').value;
    const locked = state === 'running' || state === 'paused';
    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === currentKey));
      btn.disabled = locked;
    });
  }

  // Synthesize crisp in-memory 16-bit PCM WAV fallback (100% offline, CSP media-src blob:)
  function buildWavBlobUrl(notes) {
    const sampleRate = 22050;
    const totalSec = notes.reduce((max, n) => Math.max(max, n.offset + n.dur), 0) + 0.08;
    const numSamples = Math.max(1, Math.ceil(sampleRate * totalSec));
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (const n of notes) {
        const dt = t - n.offset;
        if (dt < 0 || dt > n.dur) continue;
        const attack = Math.min(1, dt / 0.015);
        const decay = Math.exp(-dt * (4.2 / n.dur));
        const env = attack * decay * (n.amp || 0.36);
        sample += env * (0.78 * Math.sin(2 * Math.PI * n.freq * dt) + 0.22 * Math.sin(2 * Math.PI * n.freq * 2 * dt));
      }
      const clamped = Math.max(-0.95, Math.min(0.95, sample));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }

    return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  }

  const BLOCK_NOTES = [
    { freq: 587.33, offset: 0, dur: 0.28, amp: 0.36 },
    { freq: 783.99, offset: 0.22, dur: 0.36, amp: 0.38 },
    { freq: 587.33, offset: 0.66, dur: 0.28, amp: 0.36 },
    { freq: 783.99, offset: 0.88, dur: 0.42, amp: 0.38 }
  ];

  const FINISH_NOTES = [
    { freq: 523.25, offset: 0, dur: 0.26, amp: 0.36 },
    { freq: 659.25, offset: 0.2, dur: 0.26, amp: 0.36 },
    { freq: 783.99, offset: 0.4, dur: 0.4, amp: 0.4 },
    { freq: 1046.5, offset: 0.72, dur: 0.55, amp: 0.38 }
  ];

  const PING_NOTES = [
    { freq: 659.25, offset: 0, dur: 0.22, amp: 0.34 },
    { freq: 880.0, offset: 0.15, dur: 0.28, amp: 0.34 }
  ];

  function ensureFallbackAudio() {
    if (fallbackUrls) return;
    try {
      fallbackUrls = {
        silent: buildWavBlobUrl([{ freq: 440, offset: 0, dur: 0.02, amp: 0.0001 }]),
        block: buildWavBlobUrl(BLOCK_NOTES),
        finish: buildWavBlobUrl(FINISH_NOTES),
        ping: buildWavBlobUrl(PING_NOTES)
      };
      fallbackAudio = new Audio();
      fallbackAudio.preload = 'auto';
    } catch {
      fallbackUrls = null;
      fallbackAudio = null;
    }
  }

  function unlockAudio() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        if (!audio || audio.state === 'closed') {
          audio = new Ctx();
        }
        if (audio.state !== 'running') {
          audio.resume().catch(() => {});
        }
        // Play a 1-sample silent buffer inside user gesture so iOS Safari / mobile Chrome unlock Web Audio
        const silentBuf = audio.createBuffer(1, 1, audio.sampleRate || 22050);
        const src = audio.createBufferSource();
        src.buffer = silentBuf;
        src.connect(audio.destination);
        src.start(0);
      }
    } catch {}

    try {
      ensureFallbackAudio();
      if (fallbackAudio && fallbackUrls && fallbackAudio.paused) {
        const seq = ++fallbackSeq;
        fallbackAudio.src = fallbackUrls.silent;
        fallbackAudio.volume = 0.001;
        const p = fallbackAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (seq !== fallbackSeq) return;
            fallbackAudio.pause();
            fallbackAudio.currentTime = 0;
            fallbackAudio.volume = 1;
          }).catch(() => {});
        }
      }
    } catch {}
  }

  function scheduleWebAudioNotes(notes) {
    if (!audio || audio.state !== 'running') return false;
    const base = audio.currentTime + 0.015;
    for (const n of notes) {
      const start = base + n.offset;
      const osc = audio.createOscillator();
      const overtone = audio.createOscillator();
      const gain = audio.createGain();
      const overGain = audio.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, start);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(n.freq * 2, start);

      const peak = n.amp || 0.36;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

      overGain.gain.setValueAtTime(0.22, start);

      osc.connect(gain);
      overtone.connect(overGain).connect(gain);
      gain.connect(audio.destination);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + n.dur + 0.03);
      overtone.stop(start + n.dur + 0.03);
    }
    return true;
  }

  function playFallbackWav(kind) {
    try {
      ensureFallbackAudio();
      if (!fallbackAudio || !fallbackUrls || !fallbackUrls[kind]) return;
      fallbackSeq++;
      fallbackAudio.pause();
      fallbackAudio.src = fallbackUrls[kind];
      fallbackAudio.currentTime = 0;
      fallbackAudio.volume = 1;
      const p = fallbackAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }

  function playChime(kind, ignoreMute = false) {
    if (!ignoreMute && prefs.muted) return;
    const notes = kind === 'finish' ? FINISH_NOTES : kind === 'ping' ? PING_NOTES : BLOCK_NOTES;

    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx && (!audio || audio.state === 'closed')) {
        audio = new Ctx();
      }
      if (audio) {
        if (audio.state === 'running') {
          if (scheduleWebAudioNotes(notes)) return;
        } else {
          // Resume suspended/interrupted context instead of silently dropping the chime
          audio.resume().then(() => {
            if (!scheduleWebAudioNotes(notes)) {
              playFallbackWav(kind);
            }
          }).catch(() => {
            playFallbackWav(kind);
          });
          return;
        }
      }
    } catch {}

    playFallbackWav(kind);
  }

  function tone(finished) {
    playChime(finished ? 'finish' : 'block', false);
  }

  function paintDaily() {
    syncDailyDate();
    const el = byId('dailyStudy');
    if (!el) return;
    const blocksText = prefs.todayBlocks
      ? ' · ' + prefs.todayBlocks + (prefs.todayBlocks === 1 ? ' bloque' : ' bloques')
      : '';
    const strong = document.createElement('span');
    strong.textContent = prefs.todayMinutes + ' min' + blocksText;
    el.replaceChildren('Hoy: ', strong);
    emitState();
  }

  function paintMute() {
    const muteBtn = byId('mute');
    if (!muteBtn) return;
    muteBtn.setAttribute('aria-pressed', String(prefs.muted));
    muteBtn.textContent = prefs.muted ? 'Sonido: no' : 'Sonido: sí';
  }

  function paint() {
    const seconds = Math.ceil(Math.max(0, left) / 1000);
    const clockText = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
    if (clockText !== lastClock) {
      byId('clock').textContent = clockText;
      lastClock = clockText;
    }

    const phaseTitle = state === 'ended'
      ? 'Sesión terminada'
      : state === 'idle'
        ? 'Listo para estudiar'
        : (period === 'study' ? 'Estudio' : 'Descanso') + (state === 'paused' ? ' · en pausa' : '');

    if (byId('phase').textContent !== phaseTitle) {
      byId('phase').textContent = phaseTitle;
    }

    const cycleText = 'Ciclo ' + cycle + ' de ' + value('cycles');
    if (byId('cycle').textContent !== cycleText) {
      byId('cycle').textContent = cycleText;
    }

    const runLabel = { idle: 'Iniciar', running: 'Pausar', paused: 'Continuar', ended: 'Nueva sesión' }[state];
    if (byId('run').textContent !== runLabel) {
      byId('run').textContent = runLabel;
    }

    const active = state === 'running' || state === 'paused';
    byId('skip').hidden = !active;
    SETTINGS.forEach(id => { byId(id).disabled = active; });
    syncPresets();

    const totalCycles = value('cycles');
    const studyMin = value('study');
    const restMin = value('rest');
    const planText = totalCycles === 1
      ? studyMin + ' min continuos'
      : totalCycles * studyMin + ' min de estudio · ' + (totalCycles - 1) * restMin + ' min de descanso';
    if (byId('plan').textContent !== planText) {
      byId('plan').textContent = planText;
    }

    const progressPct = totalMs > 0
      ? Math.max(0, Math.min(100, Math.round(((totalMs - left) / totalMs) * 100)))
      : 0;
    byId('timerMeter').value = state === 'ended' ? 100 : state === 'idle' ? 0 : progressPct;

    const nextDocTitle = state === 'running'
      ? clockText + ' · ' + (period === 'study' ? 'Estudio' : 'Descanso') + ' — Elementales UV'
      : state === 'paused'
        ? 'En pausa (' + clockText + ') — Elementales UV'
        : BASE_TITLE;
    if (nextDocTitle !== lastDocTitle) {
      document.title = nextDocTitle;
      lastDocTitle = nextDocTitle;
    }

    emitState(clockText);
  }

  function recordCompletedStudyBlock() {
    syncDailyDate();
    prefs.todayMinutes = Math.min(1440, prefs.todayMinutes + value('study'));
    prefs.todayBlocks = Math.min(200, prefs.todayBlocks + 1);
    savePrefs();
    paintDaily();
  }

  function reset() {
    clearInterval(interval);
    interval = null;
    state = 'idle';
    cycle = 1;
    period = 'study';
    totalMs = duration('study');
    left = totalMs;
    paint();
  }

  function tick() {
    if (state !== 'running') return;
    const now = Date.now();
    let changed = false;

    while (now >= deadline) {
      changed = true;
      if (period === 'study') {
        recordCompletedStudyBlock();
        if (cycle === value('cycles')) {
          state = 'ended';
          left = 0;
          clearInterval(interval);
          interval = null;
          tone(true);
          paint();
          return;
        }
        period = 'rest';
      } else {
        period = 'study';
        cycle++;
      }
      totalMs = duration(period);
      deadline += totalMs;
    }

    if (changed) tone(false);
    left = deadline - now;
    paint();
  }

  document.querySelectorAll('[data-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state === 'running' || state === 'paused') return;
      const [s, r, c] = btn.dataset.preset.split('-');
      byId('study').value = s;
      byId('rest').value = r;
      byId('cycles').value = c;
      prefs.study = s;
      prefs.rest = r;
      prefs.cycles = c;
      savePrefs();
      reset();
    });
  });

  byId('run').addEventListener('click', () => {
    if (state === 'running') {
      tick();
      if (state === 'ended') return;
      clearInterval(interval);
      interval = null;
      state = 'paused';
      paint();
      return;
    }

    if (state === 'ended') reset();
    unlockAudio();

    deadline = Date.now() + left;
    state = 'running';
    interval = setInterval(tick, 250);
    tick();
  });

  byId('skip').addEventListener('click', () => {
    if (state !== 'running' && state !== 'paused') return;
    if (period === 'study' && cycle === value('cycles')) {
      clearInterval(interval);
      interval = null;
      state = 'ended';
      left = 0;
      paint();
      return;
    }
    period = period === 'study' ? 'rest' : 'study';
    if (period === 'study') cycle++;
    totalMs = duration(period);
    left = totalMs;
    if (state === 'running') deadline = Date.now() + left;
    paint();
  });

  byId('reset').addEventListener('click', reset);

  byId('mute').addEventListener('click', () => {
    prefs.muted = !prefs.muted;
    savePrefs();
    paintMute();
    if (!prefs.muted) {
      unlockAudio();
      playChime('ping', true);
    }
  });

  const testSoundBtn = byId('testSound');
  if (testSoundBtn) {
    testSoundBtn.addEventListener('click', () => {
      if (prefs.muted) {
        prefs.muted = false;
        savePrefs();
        paintMute();
      }
      unlockAudio();
      playChime('block', true);
    });
  }

  SETTINGS.forEach(id => {
    byId(id).addEventListener('change', () => {
      prefs[id] = byId(id).value;
      savePrefs();
      reset();
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (state === 'running' && audio && audio.state !== 'running') {
      audio.resume().catch(() => {});
    }
    tick();
  });

  paintDaily();
  paintMute();
  reset();
})();
