(() => {
  let state = 'idle', period = 'study', cycle = 1, deadline = 0, left = 0, interval;
  const settings = ['study','rest','cycles'];
  const value = id => Number(byId(id).value);
  const duration = () => value(period) * 60000;
  let audio;
  function tone() {
    if (audio?.state !== 'running') return;
    const osc = audio.createOscillator(), volume = audio.createGain();
    volume.gain.setValueAtTime(.07,audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.2);
    osc.connect(volume).connect(audio.destination);
    osc.start(); osc.stop(audio.currentTime+.2);
  }
  function paint() {
    const seconds = Math.ceil(Math.max(0,left)/1000);
    byId('clock').textContent = [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
    const title = state === 'ended' ? 'Pomodoro terminado' : state === 'idle' ? 'Listo para estudiar' : (period === 'study' ? 'Estudio' : 'Descanso') + (state === 'paused' ? ' en pausa' : '');
    if (byId('phase').textContent !== title) byId('phase').textContent = title;
    byId('cycle').textContent = 'Ciclo ' + cycle + ' de ' + value('cycles');
    byId('run').textContent = {idle:'Iniciar',running:'Pausar',paused:'Continuar',ended:'Iniciar otra sesión'}[state];
    settings.forEach(id => byId(id).disabled = ['running','paused'].includes(state));
    byId('plan').textContent = value('cycles')*value('study') + ' min de estudio · ' + (value('cycles')-1)*value('rest') + ' min de descanso entre ciclos.';
  }
  function reset() {
    clearInterval(interval); state='idle'; cycle=1; period='study'; left=duration(); paint();
  }
  function tick() {
    if (state !== 'running') return;
    const now = Date.now();
    let changed = false;
    while (now >= deadline) {
      changed=true;
      if (period==='study' && cycle===value('cycles')) {
        state='ended'; left=0; clearInterval(interval); tone(); paint(); return;
      }
      period = period==='study' ? 'rest' : 'study';
      if (period==='study') cycle++;
      deadline += duration();
    }
    if (changed) tone();
    left = deadline-now;
    paint();
  }
  byId('run').onclick = () => {
    if (state==='running') {
      tick();
      if (state==='ended') return;
      clearInterval(interval); state='paused'; paint(); return;
    }
    if (state==='ended') reset();
    try { audio ??= new AudioContext(); audio.resume().catch(()=>{}); } catch {}
    deadline = Date.now()+left; state='running'; interval=setInterval(tick,250); tick();
  };
  byId('reset').onclick=reset;
  settings.forEach(id=>byId(id).onchange=reset);
  document.addEventListener('visibilitychange',tick);
  reset();
})();

