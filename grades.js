(() => {
  const STORAGE_KEY = 'elementales-grades-v3';
  const LEGACY_KEY = 'elementales-grades-v2';
  const RULE_KEYS = ['direct', 'eligible', 'rounding', 'examWeight', 'finalTarget'];
  const DEFAULT_RULES = { direct: '4,0', eligible: '3,0', rounding: 'yes', examWeight: '', finalTarget: '4,0' };
  const MAX_COURSES = 40;
  const MAX_ROWS = 40;

  const EXAMPLE_ROWS = [
    ['Taller 1', '10', 'real', '5,0'],
    ['Prueba 1', '25', 'real', '4,4'],
    ['Taller 2', '15', 'pending', ''],
    ['Prueba 2', '20', 'pending', ''],
    ['Prueba 3', '30', 'pending', '']
  ];

  const blankRow = () => ['', '', 'pending', ''];
  const makeId = () => 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const clone = obj => JSON.parse(JSON.stringify(obj));

  function makeCourse(name, rules, rows) {
    return {
      id: makeId(),
      name: String(name || 'Ramo 1').slice(0, 60),
      rules: { ...DEFAULT_RULES, ...(rules || {}) },
      rows: Array.isArray(rows) && rows.length ? rows : [blankRow()]
    };
  }

  function sanitizeRules(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      direct: typeof src.direct === 'string' ? src.direct.slice(0, 12) : DEFAULT_RULES.direct,
      eligible: typeof src.eligible === 'string' ? src.eligible.slice(0, 12) : DEFAULT_RULES.eligible,
      rounding: src.rounding === 'no' ? 'no' : 'yes',
      examWeight: typeof src.examWeight === 'string' ? src.examWeight.slice(0, 12) : DEFAULT_RULES.examWeight,
      finalTarget: typeof src.finalTarget === 'string' ? src.finalTarget.slice(0, 12) : DEFAULT_RULES.finalTarget
    };
  }

  function sanitizeRows(rawRows) {
    if (!Array.isArray(rawRows)) return [blankRow()];
    const clean = [];
    for (const row of rawRows.slice(0, MAX_ROWS)) {
      if (!Array.isArray(row) || row.length !== 4) continue;
      if (!row.every(val => typeof val === 'string')) continue;
      const type = row[2] === 'real' ? 'real' : 'pending';
      clean.push([row[0].slice(0, 80), row[1].slice(0, 12), type, row[3].slice(0, 12)]);
    }
    return clean.length ? clean : [blankRow()];
  }

  function sanitizeCourse(raw, fallbackName) {
    if (!raw || typeof raw !== 'object') return null;
    const id = typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(raw.id) ? raw.id : makeId();
    const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : fallbackName;
    return {
      id,
      name,
      rules: sanitizeRules(raw.rules),
      rows: sanitizeRows(raw.rows)
    };
  }

  function sanitizeState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.courses)) return null;
    const seen = new Set();
    const courses = [];
    for (let i = 0; i < raw.courses.length && courses.length < MAX_COURSES; i++) {
      const course = sanitizeCourse(raw.courses[i], 'Ramo ' + (courses.length + 1));
      if (!course) continue;
      while (seen.has(course.id)) course.id = makeId();
      seen.add(course.id);
      courses.push(course);
    }
    if (!courses.length) return null;
    const activeId = typeof raw.activeId === 'string' && seen.has(raw.activeId) ? raw.activeId : courses[0].id;
    return { version: 3, activeId, courses };
  }

  function loadInitialState() {
    try {
      const v3 = JSON.parse(storage.get(STORAGE_KEY));
      const clean = sanitizeState(v3);
      if (clean) return clean;
    } catch {}

    // Automatic lossless migration from v2 single-course storage
    try {
      const v2 = JSON.parse(storage.get(LEGACY_KEY));
      if (v2 && Array.isArray(v2.rows) && v2.rows.length) {
        const migrated = makeCourse('Mi ramo', sanitizeRules(v2), sanitizeRows(v2.rows));
        return { version: 3, activeId: migrated.id, courses: [migrated] };
      }
    } catch {}

    const first = makeCourse('Ramo 1');
    return { version: 3, activeId: first.id, courses: [first] };
  }

  let state = loadInitialState();
  let undoEntry = null;

  const getActiveCourse = () => state.courses.find(c => c.id === state.activeId) || state.courses[0];
  const saveState = () => storage.set(STORAGE_KEY, JSON.stringify(state));

  // Exact integer arithmetic (thousandths of grade, hundredths of percent)
  const fmt = (value, digits = 3) => value.toLocaleString('es-CL', { maximumFractionDigits: digits });
  const gradeText = value => value.toFixed(1).replace('.', ',');

  function fixed(raw, places) {
    const value = String(raw || '').trim().replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(value) || (value.split('.')[1]?.length || 0) > places) return NaN;
    return Math.round(Number(value) * 10 ** places);
  }

  const grade = raw => fixed(raw, 3);
  const weight = raw => fixed(raw, 2);
  const gradeValid = g => g >= 1000 && g <= 7000;
  const threshold = (g, round) => (round ? g - 50 : g);

  function neededTenths(target, contribution, remaining, round) {
    return Math.ceil((threshold(target, round) * 10000 - contribution) / (remaining * 100));
  }

  function formatNeeded(tenths) {
    if (tenths <= 10) return 'basta 1,0';
    if (tenths > 70) return 'inalcanzable con 7,0';
    return gradeText(tenths / 10);
  }

  function isCustomRules(rules) {
    return RULE_KEYS.some(key => rules[key] !== DEFAULT_RULES[key]);
  }

  function isBlankCourse(course) {
    return course.rows.length === 1 &&
      course.rows[0].every((val, idx) => idx === 2 || val.trim() === '') &&
      !isCustomRules(course.rules);
  }

  function evaluateCourse(course) {
    const settings = course.rules;
    const direct = fixed(settings.direct, 1) * 100;
    const eligible = fixed(settings.eligible, 1) * 100;
    const finalTarget = fixed(settings.finalTarget, 1) * 100;
    const round = settings.rounding === 'yes';
    const exam = settings.examWeight.trim() ? weight(settings.examWeight) : null;

    if (![direct, eligible, finalTarget].every(gradeValid) || eligible >= direct) {
      return {
        status: 'error',
        isProjected: false,
        badge: 'Revisión',
        title: 'Revisa las reglas del ramo.',
        summaryLine: 'Reglas por corregir',
        lines: ['Usa mínimos de 1,0 a 7,0 con un decimal (el mínimo de examen debe ser menor al de eximición).'],
        knownPct: 0,
        simulatedPct: 0,
        assignedPct: 0
      };
    }

    if (exam !== null && !(exam > 0 && exam <= 10000)) {
      return {
        status: 'error',
        isProjected: false,
        badge: 'Revisión',
        title: 'Revisa la ponderación del examen.',
        summaryLine: 'Ponderación inválida',
        lines: ['Ingresa un porcentaje entre 1 y 100 % en «Reglas del ramo».'],
        knownPct: 0,
        simulatedPct: 0,
        assignedPct: 0
      };
    }

    let assigned = 0;
    let known = 0;
    let simulated = 0;
    let contribution = 0;
    const incompleteNames = [];

    for (const [i, [rawName, rawW, type, rawG]] of course.rows.entries()) {
      const name = rawName.trim();
      const w = rawW.trim();
      const g = rawG.trim();

      if (!name && !w && !g) continue;
      if (name && !w && !g) {
        incompleteNames.push(name);
        continue;
      }

      const pct = weight(w);
      if (!(pct > 0 && pct <= 10000)) {
        return {
          status: 'error',
          isProjected: false,
          badge: 'Revisión',
          title: 'Revisa la ponderación de la evaluación ' + (i + 1) + '.',
          summaryLine: 'Falta ponderación',
          lines: ['Ingresa un porcentaje mayor que 0 con hasta dos decimales.'],
          knownPct: Math.min(100, known / 100),
          simulatedPct: Math.min(100, simulated / 100),
          assignedPct: Math.min(100, assigned / 100)
        };
      }

      assigned += pct;
      if (type === 'pending' && !g) continue;

      const mark = grade(g);
      if (!gradeValid(mark)) {
        return {
          status: 'error',
          isProjected: false,
          badge: 'Revisión',
          title: 'Revisa la nota de la evaluación ' + (i + 1) + '.',
          summaryLine: 'Nota fuera de rango',
          lines: ['Ingresa una nota entre 1,0 y 7,0 (o déjala vacía si está pendiente).'],
          knownPct: Math.min(100, known / 100),
          simulatedPct: Math.min(100, simulated / 100),
          assignedPct: Math.min(100, assigned / 100)
        };
      }

      if (type === 'real') known += pct;
      else simulated += pct;
      contribution += mark * pct;
    }

    if (assigned > 10000) {
      return {
        status: 'error',
        isProjected: false,
        badge: 'Revisión',
        title: 'Las ponderaciones superan el 100 %.',
        summaryLine: 'Suma ' + fmt(assigned / 100) + ' %',
        lines: ['Ajusta los porcentajes para no exceder el 100 %.'],
        knownPct: Math.min(100, known / 100),
        simulatedPct: Math.min(100, simulated / 100),
        assignedPct: 100
      };
    }

    if (!assigned) {
      const lines = ['También puedes cargar un ejemplo o importar tus notas desde APPTUI UV.'];
      if (incompleteNames.length) lines.unshift('Falta ponderación (%) para: ' + incompleteNames.join(', ') + '.');
      return {
        status: 'neutral',
        isProjected: false,
        badge: 'Sin datos',
        title: 'Ingresa la ponderación de tu primera evaluación.',
        summaryLine: 'Sin evaluaciones',
        lines,
        knownPct: 0,
        simulatedPct: 0,
        assignedPct: 0
      };
    }

    const remaining = 10000 - known - simulated;
    const knownPct = known / 100;
    const simulatedPct = simulated / 100;
    const isProjected = simulated > 0;
    const progress = fmt(knownPct) + ' % confirmado · ' + fmt(simulatedPct) + ' % simulado · ' + fmt(remaining / 100) + ' % pendiente.';

    if (remaining) {
      const needDirect = neededTenths(direct, contribution, remaining, round);
      const needEligible = neededTenths(eligible, contribution, remaining, round);
      const lines = [
        progress,
        'Para eximirte (' + settings.direct + '): ' + formatNeeded(needDirect) + ' · Para examen (' + settings.eligible + '): ' + formatNeeded(needEligible) + '.'
      ];

      if (assigned < 10000) {
        lines.push('Queda un ' + fmt((10000 - assigned) / 100) + ' % sin asignar (incluido en lo pendiente).');
      }
      if (incompleteNames.length) {
        lines.push('Sin ponderación aún: ' + incompleteNames.join(', ') + '.');
      }

      let status = 'neutral';
      let badge = isProjected ? 'Proyección · En curso' : 'En curso';
      let summaryLine = (isProjected ? 'Proy. · ' : '') + 'Necesitas ' + formatNeeded(needDirect) + ' en ' + fmt(remaining / 100) + ' %';

      if (needDirect <= 10) {
        status = 'ok';
        badge = isProjected ? 'Proyección · Asegurado' : '✓ Asegurado';
        summaryLine = isProjected ? 'Proyección: eximición asegurada' : 'Eximición asegurada';
      } else if (needEligible > 70) {
        status = 'danger';
        badge = isProjected ? 'Proyección · Sin alcance' : '✕ Sin alcance';
        summaryLine = isProjected ? 'Proyección: no alcanza examen' : 'No alcanza examen';
      } else if (needDirect > 70) {
        status = 'warn';
        badge = isProjected ? 'Proyección · Examen' : '! A examen';
        summaryLine = (isProjected ? 'Proy. · ' : '') + 'Examen: mín. ' + formatNeeded(needEligible);
      }

      return {
        status,
        isProjected,
        badge,
        title: (isProjected ? 'Proyección · ' : '') + 'Promedio necesario en lo pendiente',
        summaryLine,
        lines,
        knownPct,
        simulatedPct,
        assignedPct: assigned / 100
      };
    }

    const raw = contribution / 10000000;
    const rounded = Math.floor((contribution + 500000) / 1000000) / 10;
    const pass = contribution >= threshold(direct, round) * 10000;
    const qualifies = contribution >= threshold(eligible, round) * 10000;
    const displayGrade = round ? gradeText(rounded) : fmt(raw, 3);
    const lines = [
      progress,
      'Promedio ponderado: ' + fmt(raw, 7) + (round ? ' → ' + gradeText(rounded) + ' al redondear.' : '.')
    ];

    let status = pass ? 'ok' : qualifies ? 'warn' : 'danger';
    let baseBadge = pass ? '✓ Eximido' : qualifies ? '! Examen' : '✕ Sin examen';
    let summaryLine = (isProjected ? 'Proy. ' : 'Prom. ') + displayGrade;

    if (!pass && qualifies && exam !== null) {
      const numerator = threshold(finalTarget, round) * 100000000 - contribution * (10000 - exam);
      const tenths = Math.ceil(numerator / (exam * 1000000));
      if (tenths > 70) {
        status = 'danger';
        baseBadge = '✕ Inalcanzable';
        summaryLine = (isProjected ? 'Proy. ' : 'Prom. ') + displayGrade + ' · Fuera de alcance';
        lines.push('La meta final (' + settings.finalTarget + ') queda fuera de alcance con este porcentaje de examen.');
      } else {
        const minExam = gradeText(Math.max(10, tenths) / 10);
        summaryLine = (isProjected ? 'Proy. ' : 'Prom. ') + displayGrade + ' · Examen mín. ' + minExam;
        lines.push('Nota mínima en el examen (' + settings.examWeight + ' %): ' + minExam + '.');
      }
    } else if (!pass && qualifies) {
      lines.push('Configura el % de examen en «Reglas del ramo» para calcular la nota necesaria.');
    }

    if (isProjected) {
      lines.push('Resultado proyectado: incluye un ' + fmt(simulatedPct) + ' % simulado (aún no confirmado).');
    }

    if (incompleteNames.length) {
      lines.push('Sin ponderación aún: ' + incompleteNames.join(', ') + '.');
    }

    const title = (isProjected ? 'Proyección · ' : '') + (pass ? 'Te eximes' : qualifies ? 'Vas a examen' : 'Sin derecho a examen');
    return {
      status,
      isProjected,
      badge: (isProjected ? 'Proyección · ' : '') + baseBadge,
      title,
      summaryLine,
      lines,
      knownPct,
      simulatedPct,
      assignedPct: 100
    };
  }

  function showUndo(message, snapshot) {
    undoEntry = { message, snapshot };
    byId('undoMessage').textContent = message;
    byId('undoBar').hidden = false;
  }

  function clearUndo() {
    undoEntry = null;
    byId('undoBar').hidden = true;
  }

  function buildHomeSummary(evaluations) {
    const withData = evaluations.filter(ev => ev.assignedPct > 0 || ev.status === 'error').length;
    if (!withData && state.courses.length === 1 && isBlankCourse(state.courses[0])) {
      return { homeText: 'Sin evaluaciones aún' };
    }
    let okReal = 0;
    let warnReal = 0;
    let dangerReal = 0;
    let projected = 0;
    evaluations.forEach(ev => {
      if (ev.status === 'error') return;
      if (ev.isProjected) projected++;
      else if (ev.status === 'ok') okReal++;
      else if (ev.status === 'warn') warnReal++;
      else if (ev.status === 'danger') dangerReal++;
    });
    const parts = [state.courses.length + (state.courses.length === 1 ? ' ramo' : ' ramos')];
    if (okReal) parts.push(okReal + ' exim.');
    if (warnReal) parts.push(warnReal + ' exam.');
    if (dangerReal) parts.push(dangerReal + ' riesgo');
    if (projected) parts.push(projected + (projected === 1 ? ' proyección' : ' proyecciones'));
    return { homeText: parts.join(' · ') };
  }

  // Unified course strip (ARIA compliant: tablist contains ONLY role="tab" buttons!)
  function renderUnifiedStrip(evaluations) {
    const countsEl = byId('overviewCounts');
    const stripEl = byId('courseStrip');
    const addBtn = byId('addCourseBtn');

    const counts = { ok: 0, warn: 0, danger: 0, projected: 0, neutral: 0 };
    evaluations.forEach(ev => {
      if (ev.status === 'error') return;
      if (ev.isProjected) counts.projected++;
      else if (ev.status === 'ok') counts.ok++;
      else if (ev.status === 'warn') counts.warn++;
      else if (ev.status === 'danger') counts.danger++;
      else counts.neutral++;
    });

    countsEl.replaceChildren();
    const totalPill = document.createElement('span');
    totalPill.className = 'soft-tag';
    totalPill.textContent = state.courses.length + (state.courses.length === 1 ? ' ramo' : ' ramos');
    countsEl.append(totalPill);

    [
      ['ok', counts.ok + ' eximición'],
      ['warn', counts.warn + ' examen'],
      ['danger', counts.danger + ' riesgo'],
      ['proj', counts.projected + (counts.projected === 1 ? ' proyección' : ' proyecciones')],
      ['neutral', counts.neutral + ' en curso']
    ].forEach(([cls, text]) => {
      if (text.startsWith('0 ')) return;
      const pill = document.createElement('span');
      pill.className = 'status-pill ' + cls;
      pill.textContent = text;
      countsEl.append(pill);
    });

    stripEl.replaceChildren();
    state.courses.forEach((course, idx) => {
      const ev = evaluations[idx];
      const visualStatus = ev.status === 'error' ? 'danger' : ev.isProjected ? 'proj' : ev.status;
      const isSelected = course.id === state.activeId;

      const tab = document.createElement('button');
      tab.type = 'button';
      tab.role = 'tab';
      tab.id = 'tab-' + course.id;
      tab.className = 'course-card-tab status-' + visualStatus;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.setAttribute('aria-controls', 'courseEditorPanel');
      tab.tabIndex = isSelected ? 0 : -1;

      tab.addEventListener('click', () => {
        state.activeId = course.id;
        renderAll();
      });

      tab.addEventListener('keydown', event => {
        const tabs = [...stripEl.querySelectorAll('[role="tab"]')];
        const pos = tabs.indexOf(tab);
        if (pos < 0) return;
        let nextPos = null;
        if (event.key === 'ArrowRight') nextPos = (pos + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') nextPos = (pos - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextPos = 0;
        else if (event.key === 'End') nextPos = tabs.length - 1;
        if (nextPos !== null) {
          event.preventDefault();
          state.activeId = state.courses[nextPos].id;
          renderAll();
          byId('tab-' + state.activeId)?.focus();
        }
      });

      const title = document.createElement('strong');
      title.textContent = course.name || 'Ramo ' + (idx + 1);

      const pill = document.createElement('span');
      pill.className = 'status-pill ' + visualStatus;
      pill.textContent = ev.badge;

      const detail = document.createElement('small');
      detail.textContent = ev.summaryLine;

      tab.append(title, pill, detail);
      stripEl.append(tab);
    });

    if (addBtn) {
      addBtn.disabled = state.courses.length >= MAX_COURSES;
      addBtn.title = state.courses.length >= MAX_COURSES ? 'Límite de 40 ramos alcanzado' : '';
    }
  }

  function syncRulesBadge(course) {
    const badge = byId('rulesBadge');
    const custom = isCustomRules(course.rules);
    badge.hidden = !custom;
    if (!custom) return;

    const parts = [];
    if (course.rules.direct !== DEFAULT_RULES.direct) parts.push('Exim. ' + course.rules.direct);
    if (course.rules.eligible !== DEFAULT_RULES.eligible) parts.push('Ex. mín. ' + course.rules.eligible);
    if (course.rules.examWeight.trim()) parts.push('Examen ' + course.rules.examWeight.trim() + ' %');
    if (course.rules.rounding === 'no') parts.push('Exacto');
    if (course.rules.finalTarget !== DEFAULT_RULES.finalTarget) parts.push('Final ' + course.rules.finalTarget);
    badge.textContent = parts.length ? parts.join(' · ') : 'Personalizadas';
  }

  function updateResultOnly() {
    saveState();
    const course = getActiveCourse();
    syncRulesBadge(course);

    const evaluations = state.courses.map(evaluateCourse);
    const activeIndex = Math.max(0, state.courses.findIndex(c => c.id === course.id));
    const current = evaluations[activeIndex];

    renderUnifiedStrip(evaluations);

    // Update dual progress meter: confirmed front bar + confirmed+simulated back bar
    const knownRounded = Math.max(0, Math.min(100, Math.round(current.knownPct)));
    const totalSimRounded = Math.max(0, Math.min(100, Math.round(current.knownPct + current.simulatedPct)));
    byId('gradeMeter').value = knownRounded;
    const simMeter = byId('gradeSimMeter');
    if (simMeter) simMeter.value = totalSimRounded;

    byId('gradeMeterText').textContent = current.simulatedPct > 0
      ? fmt(current.knownPct, 1) + ' % confirmado · ' + fmt(current.simulatedPct, 1) + ' % simulado'
      : fmt(current.knownPct, 1) + ' % confirmado · ' + fmt(current.assignedPct, 1) + ' % asignado';

    const resultEl = byId('result');
    const panelStatus = current.isProjected && current.status !== 'error' ? 'proj' : current.status;
    resultEl.className = 'result status-' + panelStatus;

    const head = document.createElement('div');
    head.className = 'result-head';

    const pill = document.createElement('span');
    pill.className = 'status-pill ' + (current.status === 'error' ? 'danger' : panelStatus);
    pill.textContent = current.badge;

    const title = document.createElement('strong');
    title.textContent = current.title;

    head.append(pill, title);

    const paragraphs = current.lines.map(line => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    });

    resultEl.replaceChildren(head, ...paragraphs);

    window.dispatchEvent(new CustomEvent('elementales:grades-changed', {
      detail: buildHomeSummary(evaluations)
    }));
  }

  function createLabeledInput(labelText, attrs) {
    const label = document.createElement('label');
    const span = document.createElement('span');
    span.textContent = labelText;
    const input = document.createElement('input');
    Object.entries(attrs).forEach(([k, v]) => input.setAttribute(k, v));
    label.append(span, input);
    return { label, span, input };
  }

  function renderRows(focusIndex) {
    const course = getActiveCourse();
    const container = byId('rows');
    container.replaceChildren();

    course.rows.forEach((row, index) => {
      const group = document.createElement('div');
      group.className = 'grade-row';

      const nameField = createLabeledInput('Evaluación', {
        maxlength: '80',
        placeholder: 'Ej. Prueba ' + (index + 1)
      });
      nameField.input.value = row[0];

      const weightField = createLabeledInput('Ponderación (%)', {
        inputmode: 'decimal',
        placeholder: '25'
      });
      weightField.input.value = row[1];

      const typeLabel = document.createElement('label');
      typeLabel.textContent = 'Estado';
      const typeSelect = document.createElement('select');
      const optPending = document.createElement('option');
      optPending.value = 'pending';
      optPending.textContent = 'Pendiente';
      const optReal = document.createElement('option');
      optReal.value = 'real';
      optReal.textContent = 'Con nota';
      typeSelect.append(optPending, optReal);
      typeSelect.value = row[2];
      typeLabel.append(typeSelect);

      const gradeField = createLabeledInput('', { inputmode: 'decimal' });
      gradeField.input.value = row[3];

      const syncGradeLabel = () => {
        gradeField.span.textContent = row[2] === 'real' ? 'Nota' : 'Simular';
        gradeField.input.placeholder = row[2] === 'real' ? 'Ej. 4,7' : 'Opcional';
      };
      syncGradeLabel();

      const fields = [nameField.input, weightField.input, typeSelect, gradeField.input];
      fields.forEach((el, i) => {
        const handler = () => {
          row[i] = el.value;
          syncGradeLabel();
          updateResultOnly();
        };
        el.addEventListener('input', handler);
        if (el.tagName === 'SELECT') el.addEventListener('change', handler);
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'remove';
      removeBtn.textContent = '×';
      removeBtn.setAttribute('aria-label', 'Eliminar evaluación ' + (index + 1));
      removeBtn.addEventListener('click', () => {
        const hasContent = row.some((v, idx) => idx !== 2 && v.trim() !== '');
        if (hasContent) {
          showUndo('Se eliminó «' + (row[0].trim() || 'Evaluación ' + (index + 1)) + '».', clone(state));
        }
        course.rows.splice(index, 1);
        if (!course.rows.length) course.rows.push(blankRow());
        renderRows(Math.min(index, course.rows.length - 1));
      });

      group.append(nameField.label, weightField.label, typeLabel, gradeField.label, removeBtn);
      container.append(group);

      if (index === focusIndex) nameField.input.focus();
    });

    updateResultOnly();
  }

  function renderAll(focusRowIndex) {
    const course = getActiveCourse();
    byId('courseName').value = course.name;
    RULE_KEYS.forEach(key => {
      byId(key).value = course.rules[key];
    });
    byId('deleteCourse').textContent = state.courses.length > 1 ? 'Eliminar ramo' : 'Vaciar ramo';
    const panel = byId('courseEditorPanel');
    if (panel) panel.setAttribute('aria-labelledby', 'tab-' + course.id);
    renderRows(focusRowIndex);
  }

  window.ElementalesGrades = {
    evaluateCourse,
    getCourseCount: () => state.courses.length,
    MAX_COURSES,
    addCourseFromCatalog(courseName) {
      const cleanName = String(courseName || '').trim().slice(0, 60);
      if (!cleanName) return { ok: false, error: 'Nombre vacío.' };
      const existing = state.courses.find(c => c.name.toLowerCase() === cleanName.toLowerCase());
      if (existing) {
        state.activeId = existing.id;
        renderAll();
        return { ok: true };
      }
      if (state.courses.length === 1 && isBlankCourse(state.courses[0]) && /^Ramo \d+$/.test(state.courses[0].name)) {
        state.courses[0].name = cleanName;
        state.activeId = state.courses[0].id;
      } else if (state.courses.length < MAX_COURSES) {
        const added = makeCourse(cleanName);
        state.courses.push(added);
        state.activeId = added.id;
      } else {
        return { ok: false, error: 'Alcanzaste el límite de 40 ramos guardados.' };
      }
      clearUndo();
      renderAll();
      return { ok: true };
    },
    importRows(rawRows, mode = 'replace', suggestedName = '') {
      const cleanRows = sanitizeRows(rawRows);
      if (!cleanRows.length) return { ok: false, error: 'No hay evaluaciones válidas para importar.' };

      if (mode === 'new') {
        if (state.courses.length >= MAX_COURSES) {
          // Strictly refuse overwrite & preserve existing undoEntry!
          return {
            ok: false,
            error: 'Alcanzaste el límite de 40 ramos guardados. Elimina uno o elige «Aplicar al ramo actual».'
          };
        }
        const previous = clone(state);
        const label = String(suggestedName || '').trim().slice(0, 60) || ('Ramo ' + (state.courses.length + 1));
        const created = makeCourse(label, { ...DEFAULT_RULES }, cleanRows);
        state.courses.push(created);
        state.activeId = created.id;
        showUndo('Se creó «' + created.name + '» con ' + cleanRows.length + ' evaluaciones.', previous);
        renderAll();
        return { ok: true };
      }

      const previous = clone(state);
      const active = getActiveCourse();
      active.rows = cleanRows;
      if (suggestedName && String(suggestedName).trim()) {
        active.name = String(suggestedName).trim().slice(0, 60);
      }
      showUndo('Se importaron ' + cleanRows.length + ' evaluaciones en «' + (active.name || 'este ramo') + '».', previous);
      renderAll();
      return { ok: true };
    }
  };

  // Wire "+ Nuevo ramo" outside role="tablist"
  const addCourseBtn = byId('addCourseBtn');
  if (addCourseBtn) {
    addCourseBtn.addEventListener('click', () => {
      if (state.courses.length >= MAX_COURSES) return;
      const next = makeCourse('Ramo ' + (state.courses.length + 1));
      state.courses.push(next);
      state.activeId = next.id;
      clearUndo();
      renderAll();
      byId('courseName').focus();
      byId('courseName').select();
    });
  }

  byId('courseName').addEventListener('input', event => {
    const course = getActiveCourse();
    course.name = event.target.value.slice(0, 60);
    updateResultOnly();
  });

  RULE_KEYS.forEach(key => {
    const el = byId(key);
    const handler = () => {
      const course = getActiveCourse();
      course.rules[key] = el.value;
      updateResultOnly();
    };
    el.addEventListener('input', handler);
    if (el.tagName === 'SELECT') el.addEventListener('change', handler);
  });

  byId('resetRules').addEventListener('click', () => {
    const course = getActiveCourse();
    if (!isCustomRules(course.rules)) return;
    showUndo('Se restablecieron las reglas estándar.', clone(state));
    course.rules = { ...DEFAULT_RULES };
    renderAll();
  });

  byId('add').addEventListener('click', () => {
    const course = getActiveCourse();
    if (course.rows.length >= MAX_ROWS) return;
    course.rows.push(blankRow());
    renderRows(course.rows.length - 1);
  });

  byId('clear').addEventListener('click', () => {
    const course = getActiveCourse();
    showUndo('Se limpió «' + (course.name || 'este ramo') + '».', clone(state));
    course.rows = [blankRow()];
    renderRows(0);
  });

  byId('example').addEventListener('click', () => {
    const course = getActiveCourse();
    showUndo('Se cargó un ejemplo.', clone(state));
    course.rows = EXAMPLE_ROWS.map(row => [...row]);
    if (!course.name || /^Ramo \d+$/.test(course.name)) {
      course.name = 'Cálculo Diferencial';
    }
    renderAll();
  });

  byId('duplicateCourse').addEventListener('click', () => {
    if (state.courses.length >= MAX_COURSES) return;
    const course = getActiveCourse();
    const copy = makeCourse((course.name || 'Ramo') + ' (copia)', clone(course.rules), clone(course.rows));
    state.courses.push(copy);
    state.activeId = copy.id;
    clearUndo();
    renderAll();
  });

  byId('deleteCourse').addEventListener('click', () => {
    const course = getActiveCourse();
    showUndo('Se eliminó «' + (course.name || 'este ramo') + '».', clone(state));
    if (state.courses.length > 1) {
      const idx = state.courses.findIndex(c => c.id === course.id);
      state.courses.splice(idx, 1);
      state.activeId = state.courses[Math.max(0, idx - 1)].id;
    } else {
      course.name = 'Ramo 1';
      course.rules = { ...DEFAULT_RULES };
      course.rows = [blankRow()];
    }
    renderAll();
  });

  byId('undoAction').addEventListener('click', () => {
    if (!undoEntry) return;
    state = undoEntry.snapshot;
    clearUndo();
    renderAll();
  });

  byId('dismissUndo').addEventListener('click', clearUndo);

  renderAll();
})();
