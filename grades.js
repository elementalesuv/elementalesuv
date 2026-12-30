(() => {
  const example = [
    ['Taller 1','10','real','5,0'], ['Prueba 1','25','real','4,4'],
    ['Taller 2','15','pending',''], ['Prueba 2','20','pending',''], ['Prueba 3','30','pending','']
  ];
  const blank = () => ['', '', 'pending', ''];
  const rules = ['direct','eligible','rounding','examWeight','finalTarget'];
  let rows = [blank()];
  try {
    const saved = JSON.parse(storage.get('elementales-grades-v2'));
    if (saved && Array.isArray(saved.rows) && saved.rows.length && saved.rows.every(row =>
      Array.isArray(row) && row.length === 4 && row.every(value => typeof value === 'string') && ['real','pending'].includes(row[2]))) {
      rows = saved.rows;
      for (const key of rules) if (typeof saved[key] === 'string') byId(key).value = saved[key];
    }
  } catch {}
  const fmt = (value, digits = 3) => value.toLocaleString('es-CL', {maximumFractionDigits:digits});
  const gradeText = value => value.toFixed(1).replace('.', ',');
  // Grades are thousandths and weights hundredths of a percent. Products stay integral.
  function fixed(raw, places) {
    const value = raw.trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(value) || (value.split('.')[1]?.length || 0) > places) return NaN;
    return Math.round(Number(value) * 10 ** places);
  }
  const grade = raw => fixed(raw, 3);
  const weight = raw => fixed(raw, 2);
  const gradeValid = g => g >= 1000 && g <= 7000;
  function threshold(g, round) { return round ? g - 50 : g; }
  function needed(target, contribution, remaining, round) {
    const tenths = Math.ceil((threshold(target, round) * 10000 - contribution) / (remaining * 100));
    if (tenths <= 10) return 'basta la nota mínima (1,0)';
    if (tenths > 70) return 'inalcanzable aun con 7,0';
    return gradeText(tenths / 10);
  }
  function output(title, ...lines) {
    const heading = document.createElement('strong');
    heading.textContent = title;
    const elements = lines.map(line => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    });
    byId('result').replaceChildren(heading, ...elements);
  }
  function update() {
    const settings = Object.fromEntries(rules.map(id => [id, byId(id).value]));
    storage.set('elementales-grades-v2', JSON.stringify({...settings, rows}));
    const direct = fixed(settings.direct, 1) * 100;
    const eligible = fixed(settings.eligible, 1) * 100;
    const finalTarget = fixed(settings.finalTarget, 1) * 100;
    const round = settings.rounding === 'yes';
    const exam = settings.examWeight.trim() ? weight(settings.examWeight) : null;
    if (![direct, eligible, finalTarget].every(gradeValid) || eligible >= direct)
      return output('Revisa las reglas del ramo.', 'Usa mínimos de 1,0 a 7,0 con un decimal. El mínimo para ir a examen debe ser menor que el de eximición.');
    if (exam !== null && !(exam > 0 && exam <= 10000)) return output('Revisa la ponderación del examen (mayor que 0 y hasta 100 %).');
    let assigned = 0, known = 0, simulated = 0, contribution = 0;
    for (const [i, [name, w, type, g]] of rows.entries()) {
      if (!w && !g && !name) continue;
      const pct = weight(w);
      if (!(pct > 0 && pct <= 10000)) return output('Revisa la ponderación de la evaluación ' + (i + 1) + '.', 'Ingresa un porcentaje mayor que 0 con hasta dos decimales.');
      assigned += pct;
      if (type === 'pending' && !g.trim()) continue;
      const mark = grade(g);
      if (!gradeValid(mark)) return output('Revisa la nota de la evaluación ' + (i + 1) + '.', 'Ingresa un valor entre 1,0 y 7,0. Para una prueba pendiente puedes dejar la simulación vacía.');
      if (type === 'real') known += pct;
      else simulated += pct;
      contribution += mark * pct;
    }
    if (assigned > 10000) return output('Las ponderaciones superan el 100 %.');
    if (!assigned) return output('Agrega la ponderación de tu primera evaluación.', 'También puedes cargar un ejemplo para probar la calculadora.');
    const remaining = 10000 - known - simulated;
    const progress = fmt(known / 100) + ' % confirmado · ' + fmt(simulated / 100) + ' % simulado · ' + fmt(remaining / 100) + ' % por estimar.';
    if (remaining) {
      const lines = [progress, 'Para eximirte: ' + needed(direct, contribution, remaining, round) + '.', 'Para tener derecho a examen: ' + needed(eligible, contribution, remaining, round) + '.'];
      if (assigned < 10000) lines.push('Queda un ' + fmt((10000-assigned)/100) + ' % sin asignar a evaluaciones. Se incluye en lo pendiente.');
      return output('Promedio necesario en lo pendiente', ...lines);
    }
    const raw = contribution / 10000000;
    const rounded = Math.floor((contribution + 500000) / 1000000) / 10;
    const pass = contribution >= threshold(direct, round) * 10000;
    const qualifies = contribution >= threshold(eligible, round) * 10000;
    const lines = [progress, 'Promedio ponderado: ' + fmt(raw, 7) + (round ? ' → ' + gradeText(rounded) + ' al redondear.' : '.')];
    if (!pass && qualifies && exam !== null) {
      // Scale both terms equally to avoid rounding the presentation grade before the exam.
      const numerator = threshold(finalTarget, round) * 100000000 - contribution * (10000 - exam);
      const tenths = Math.ceil(numerator / (exam * 1000000));
      lines.push(tenths > 70 ? 'La meta final queda fuera de alcance con este porcentaje de examen.' : 'Nota mínima en el examen: ' + gradeText(Math.max(10,tenths) / 10) + '.');
    } else if (!pass && qualifies) lines.push('Agrega la ponderación del examen en «Reglas del ramo» para calcular la nota necesaria.');
    output((simulated ? 'Simulación · ' : '') + (pass ? 'Te eximes' : qualifies ? 'Vas a examen' : 'Sin derecho a examen'), ...lines);
  }
  function render(focusIndex) {
    byId('rows').replaceChildren();
    rows.forEach((row, index) => {
      const group = document.createElement('div');
      group.className = 'grade-row';
      group.innerHTML = '<label>Evaluación<input maxlength="80" placeholder="Ej. Prueba 1"></label><label>Ponderación (%)<input inputmode="decimal" placeholder="25"></label><label>Estado<select><option value="pending">Pendiente</option><option value="real">Con nota</option></select></label><label><span></span><input inputmode="decimal"></label><button class="remove" type="button">×</button>';
      const inputs = [...group.querySelectorAll('input,select')];
      const label = group.querySelector('label span');
      const syncLabel = () => {
        label.textContent = row[2] === 'real' ? 'Nota confirmada' : 'Simular nota';
        inputs[3].placeholder = row[2] === 'real' ? 'Ej. 4,7' : 'Opcional';
      };
      inputs.forEach((input,i) => {
        input.value = row[i];
        input.oninput = () => { row[i] = input.value; syncLabel(); update(); };
      });
      syncLabel();
      const remove = group.querySelector('button');
      remove.setAttribute('aria-label','Eliminar evaluación ' + (index+1));
      remove.onclick = () => {
        rows.splice(index,1);
        if (!rows.length) rows.push(blank());
        render(Math.min(index, rows.length-1));
      };
      byId('rows').append(group);
      if (index === focusIndex) inputs[0].focus();
    });
    update();
  }
  for (const id of rules) byId(id).oninput = update;
  byId('add').onclick = () => { rows.push(blank()); render(rows.length-1); };
  byId('clear').onclick = () => { rows = [blank()]; render(0); };
  byId('example').onclick = () => { rows = example.map(row => [...row]); render(); };
  render();
})();

