const byId = id => document.getElementById(id);

const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch {}
  }
};

function isSafeHttpsUrl(raw) {
  try {
    const parsed = new URL(String(raw));
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Shared accessible dialog focus-trap helper (Tab, Shift+Tab, background scroll lock)
window.ElementalesDialog = (() => {
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

  function getFocusable(container) {
    return [...container.querySelectorAll(FOCUSABLE)].filter(el => !el.hidden && el.offsetParent !== null);
  }

  function trapFocus(container, event) {
    if (event.key !== 'Tab' || !container || container.hidden) return;
    const nodes = getFocusable(container);
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !container.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !container.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    }
  }

  function syncScrollLock() {
    const drawerOpen = byId('courseDrawer') && !byId('courseDrawer').hidden;
    const modalOpen = byId('ocrModal') && !byId('ocrModal').hidden;
    document.body.classList.toggle('dialog-open', Boolean(drawerOpen || modalOpen));
  }

  return { trapFocus, getFocusable, syncScrollLock };
})();

(() => {
  const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const plain = value => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // Theme management
  function syncThemeUI(dark) {
    document.documentElement.classList.toggle('dark', dark);
    const themeBtn = byId('theme');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(dark));
      themeBtn.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', dark ? '#14101b' : '#f9f6fa');
  }

  syncThemeUI(document.documentElement.classList.contains('dark'));

  const themeBtn = byId('theme');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const dark = !document.documentElement.classList.contains('dark');
      syncThemeUI(dark);
      storage.set('elementales-theme', dark ? 'dark' : 'light');
    });
  }

  // Mobile navigation menu
  const nav = byId('navigation');
  const menuBtn = byId('menu');

  function setMenu(open) {
    if (!nav || !menuBtn) return;
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  }

  if (menuBtn && nav) {
    menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
    nav.addEventListener('click', event => {
      if (event.target.closest('a')) setMenu(false);
    });
    document.addEventListener('click', event => {
      if (nav.classList.contains('open') && !event.target.closest('header')) {
        setMenu(false);
      }
    });
  }

  // Multi-view separated router
  const VIEWS = ['inicio', 'materiales', 'calculadora', 'pomodoro', 'comunidad'];
  const ALIAS_MAP = {
    '': 'inicio',
    inicio: 'inicio',
    herramientas: 'inicio',
    materiales: 'materiales',
    malla: 'materiales',
    calculadora: 'calculadora',
    pomodoro: 'pomodoro',
    comunidad: 'comunidad',
    proyecto: 'comunidad'
  };

  function activateView(rawHash, options = {}) {
    const cleanHash = String(rawHash || '').replace(/^#/, '').toLowerCase();
    const targetView = ALIAS_MAP[cleanHash] || 'inicio';

    closeDrawer(false);

    VIEWS.forEach(viewId => {
      const section = byId(viewId);
      if (section) section.hidden = viewId !== targetView;
    });

    if (nav) {
      nav.querySelectorAll('a[data-nav]').forEach(link => {
        if (link.dataset.nav === targetView) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    }

    if (options.updateHash !== false) {
      const desired = cleanHash === 'proyecto' ? '#proyecto' : '#' + targetView;
      if (location.hash !== desired) {
        history.pushState(null, '', desired);
      }
    }

    if (cleanHash === 'proyecto') {
      const proj = byId('proyecto');
      if (proj) proj.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    } else if (options.scrollTop !== false) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    setMenu(false);
  }

  document.addEventListener('click', event => {
    const navLink = event.target.closest('a[data-nav]');
    if (!navLink) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    activateView(navLink.getAttribute('href') || navLink.dataset.nav);
  });

  window.addEventListener('hashchange', () => {
    activateView(location.hash, { updateHash: false });
  });

  // =========================================================================
  // INTERACTIVE MALLA CURRICULAR & ACCESSIBLE SLIDE-OVER DRAWER
  // =========================================================================
  const catalog = window.ELEMENTALES_CATALOG || { areas: {}, semesters: [], collections: [] };

  let mallaViewMode = window.innerWidth <= 760 ? 'single' : 'full';
  let availFilter = 'all';
  let areaFilter = '';
  let searchQuery = '';
  let activeSemesterNum = 1;
  let selectedCourseId = null;
  let lastTriggerEl = null;

  function courseMaterialInfo(course, semester) {
    const hasDirect = isSafeHttpsUrl(course.url);
    const hasSemester = isSafeHttpsUrl(semester.folderUrl);
    if (hasDirect || hasSemester) {
      return {
        kind: 'available',
        available: true,
        shortLabel: '● Disponible',
        badge: 'Disponible',
        url: hasDirect ? course.url : semester.folderUrl,
        semesterUrl: hasDirect && hasSemester && course.url !== semester.folderUrl ? semester.folderUrl : '',
        cta: hasDirect ? 'Abrir carpeta del ramo ↗' : 'Abrir ' + semester.title + ' en Drive ↗',
        explanation: hasDirect
          ? 'Acceso directo a la carpeta de este ramo en Google Drive con apuntes, guías y material de apoyo.'
          : 'Material disponible dentro de la carpeta de ' + semester.title + ' en Google Drive.'
      };
    }
    return {
      kind: 'soon',
      available: false,
      shortLabel: 'Próximamente',
      badge: 'Próximamente',
      url: '',
      semesterUrl: '',
      cta: '',
      explanation: 'Aún estamos reuniendo apuntes de este ramo. Si ya lo cursaste, puedes aportarlos a la comunidad.'
    };
  }

  function findCourseEntry(courseId) {
    for (const sem of catalog.semesters) {
      for (const course of sem.courses) {
        if (course.id === courseId) return { course, semester: sem };
      }
    }
    return null;
  }

  function closeDrawer(restoreFocus = true) {
    const drawer = byId('courseDrawer');
    const backdrop = byId('drawerBackdrop');
    const wasOpen = drawer && !drawer.hidden;
    if (drawer) drawer.hidden = true;
    if (backdrop) backdrop.hidden = true;
    window.ElementalesDialog.syncScrollLock();

    if (selectedCourseId) {
      selectedCourseId = null;
      document.querySelectorAll('.malla-node[aria-pressed="true"]').forEach(btn => {
        btn.setAttribute('aria-pressed', 'false');
      });
    }
    if (wasOpen && restoreFocus && lastTriggerEl && lastTriggerEl.isConnected) {
      lastTriggerEl.focus();
    }
    lastTriggerEl = null;
  }

  function openDrawer(courseId, triggerEl) {
    const drawer = byId('courseDrawer');
    const backdrop = byId('drawerBackdrop');
    const found = findCourseEntry(courseId);
    if (!drawer || !backdrop || !found) return;

    selectedCourseId = courseId;
    lastTriggerEl = triggerEl || document.activeElement || null;

    document.querySelectorAll('.malla-node').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.courseId === courseId));
    });

    const { course, semester } = found;
    const info = courseMaterialInfo(course, semester);
    const areaMeta = catalog.areas[course.area] || { label: 'Asignatura' };

    drawer.replaceChildren();

    const head = document.createElement('div');
    head.className = 'drawer-head';

    const semTag = document.createElement('span');
    semTag.className = 'soft-tag';
    semTag.textContent = 'Semestre ' + semester.roman + ' · Año ' + semester.year;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'control';
    closeBtn.setAttribute('aria-label', 'Cerrar detalle');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => closeDrawer(true));

    head.append(semTag, closeBtn);

    const meta = document.createElement('div');
    meta.className = 'drawer-meta';

    const areaTag = document.createElement('span');
    areaTag.className = 'area-tag ' + course.area;
    areaTag.textContent = areaMeta.fullLabel || areaMeta.label;

    const statusPill = document.createElement('span');
    statusPill.className = 'status-pill ' + (info.available ? 'ok' : 'neutral');
    statusPill.textContent = info.badge;

    meta.append(areaTag, statusPill);

    if (course.code) {
      const code = document.createElement('span');
      code.className = 'malla-code';
      code.textContent = course.code;
      meta.append(code);
    }

    const title = document.createElement('h3');
    title.id = 'drawerTitle';
    title.textContent = course.name;

    const desc = document.createElement('p');
    desc.textContent = info.explanation;

    const actions = document.createElement('div');
    actions.className = 'drawer-actions';

    if (info.url) {
      const driveLink = document.createElement('a');
      driveLink.className = 'btn primary';
      driveLink.href = info.url;
      driveLink.target = '_blank';
      driveLink.rel = 'noopener noreferrer';
      driveLink.textContent = info.cta;
      actions.append(driveLink);

      if (info.semesterUrl && info.semesterUrl !== info.url) {
        const semLink = document.createElement('a');
        semLink.className = 'btn';
        semLink.href = info.semesterUrl;
        semLink.target = '_blank';
        semLink.rel = 'noopener noreferrer';
        semLink.textContent = 'Carpeta de ' + semester.title + ' ↗';
        actions.append(semLink);
      }
    } else {
      const mailLink = document.createElement('a');
      mailLink.className = 'btn primary';
      mailLink.href = 'mailto:elementalesuv@gmail.com?subject=' + encodeURIComponent('Aporte de material: ' + course.name + ' (Semestre ' + semester.roman + ')');
      mailLink.textContent = 'Aportar material de este ramo';
      actions.append(mailLink);
    }

    const calcBtn = document.createElement('button');
    calcBtn.type = 'button';
    calcBtn.className = 'btn';
    calcBtn.textContent = '+ Agregar a mi Calculadora';
    calcBtn.addEventListener('click', () => {
      if (window.ElementalesGrades && typeof window.ElementalesGrades.addCourseFromCatalog === 'function') {
        window.ElementalesGrades.addCourseFromCatalog(course.name);
        activateView('#calculadora');
      }
    });
    actions.append(calcBtn);

    drawer.append(head, meta, title, desc, actions);

    backdrop.hidden = false;
    drawer.hidden = false;
    window.ElementalesDialog.syncScrollLock();
    closeBtn.focus();
  }

  const backdropEl = byId('drawerBackdrop');
  if (backdropEl) backdropEl.addEventListener('click', () => closeDrawer(true));

  document.addEventListener('keydown', event => {
    const drawer = byId('courseDrawer');
    if (drawer && !drawer.hidden) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDrawer(true);
        return;
      }
      window.ElementalesDialog.trapFocus(drawer, event);
      return;
    }
    if (event.key === 'Escape' && nav && nav.classList.contains('open')) {
      setMenu(false);
      if (menuBtn) menuBtn.focus();
    }
  });

  function getFilteredSemesters() {
    const terms = searchQuery.trim() ? plain(searchQuery.trim()).split(/\s+/) : [];
    const results = [];

    for (const sem of catalog.semesters) {
      const matchedCourses = [];
      for (const course of sem.courses) {
        const info = courseMaterialInfo(course, sem);
        if (availFilter === 'available' && !info.available) continue;
        if (availFilter === 'soon' && info.available) continue;
        if (areaFilter && course.area !== areaFilter) continue;

        if (terms.length) {
          const areaLabel = catalog.areas[course.area]?.fullLabel || catalog.areas[course.area]?.label || '';
          const haystack = plain([
            course.name,
            course.code,
            course.keywords,
            sem.title,
            'semestre ' + sem.num,
            'semestre ' + sem.roman,
            'ano ' + sem.year,
            areaLabel
          ].join(' '));
          if (!terms.every(term => haystack.includes(term))) continue;
        }
        matchedCourses.push({ course, info });
      }
      if (matchedCourses.length) {
        results.push({ semester: sem, items: matchedCourses });
      }
    }
    return results;
  }

  function createCourseNode(course, semester, info) {
    const areaMeta = catalog.areas[course.area] || { label: 'Asignatura' };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.courseId = course.id;
    btn.className = 'malla-node area-' + course.area + (info.available ? '' : ' is-upcoming');
    btn.setAttribute('aria-pressed', String(course.id === selectedCourseId));
    btn.addEventListener('click', () => openDrawer(course.id, btn));

    const areaSpan = document.createElement('span');
    areaSpan.className = 'malla-node-area';
    areaSpan.textContent = areaMeta.label;

    const title = document.createElement('span');
    title.className = 'malla-node-title';
    title.textContent = course.name;

    const foot = document.createElement('span');
    foot.className = 'malla-node-foot';

    const stateSpan = document.createElement('span');
    stateSpan.className = 'malla-state ' + info.kind;
    stateSpan.textContent = info.shortLabel;
    foot.append(stateSpan);

    if (course.code) {
      const code = document.createElement('span');
      code.className = 'malla-code';
      code.textContent = course.code;
      foot.append(code);
    }

    btn.append(areaSpan, title, foot);
    return btn;
  }

  // Always populate all 11 semesters in the compact mobile <select>
  function syncMobileSemesterSelect(filtered) {
    const sel = byId('mobileSemesterSelect');
    if (!sel) return;
    const countMap = new Map(filtered.map(entry => [entry.semester.num, entry.items.length]));
    sel.replaceChildren();
    catalog.semesters.forEach(sem => {
      const opt = document.createElement('option');
      opt.value = String(sem.num);
      const n = countMap.get(sem.num) || 0;
      opt.textContent = 'Sem. ' + sem.roman + ' (' + n + ')';
      sel.append(opt);
    });
    sel.value = String(activeSemesterNum);
  }

  function renderMalla() {
    const board = byId('mallaBoard');
    const picker = byId('semesterPicker');
    const matchesEl = byId('matches');
    const emptyEl = byId('materialsEmpty');
    const clearBtn = byId('clearFilters');
    if (!board || !picker || !matchesEl) return;

    const filtered = getFilteredSemesters();
    const totalCourses = filtered.reduce((acc, entry) => acc + entry.items.length, 0);
    const hasFilters = Boolean(searchQuery.trim() || areaFilter || availFilter !== 'all');

    if (clearBtn) clearBtn.hidden = !hasFilters;
    if (emptyEl) emptyEl.hidden = totalCourses > 0;

    matchesEl.textContent = totalCourses
      ? totalCourses + (totalCourses === 1 ? ' ramo' : ' ramos') + ' · ' + filtered.length + (filtered.length === 1 ? ' semestre' : ' semestres')
      : '0 ramos encontrados';

    const fullBtn = byId('viewModeFull');
    const singleBtn = byId('viewModeSingle');
    if (fullBtn) fullBtn.setAttribute('aria-pressed', String(mallaViewMode === 'full'));
    if (singleBtn) singleBtn.setAttribute('aria-pressed', String(mallaViewMode === 'single'));

    if (totalCourses && !filtered.some(entry => entry.semester.num === activeSemesterNum)) {
      activeSemesterNum = filtered[0].semester.num;
    }

    syncMobileSemesterSelect(filtered);

    board.replaceChildren();
    picker.replaceChildren();

    if (!totalCourses) {
      picker.hidden = true;
      return;
    }

    if (mallaViewMode === 'single') {
      picker.hidden = false;

      filtered.forEach(entry => {
        const sem = entry.semester;
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.role = 'tab';
        tab.className = 'sem-tab';
        tab.setAttribute('aria-pressed', String(sem.num === activeSemesterNum));
        tab.setAttribute('aria-selected', String(sem.num === activeSemesterNum));
        tab.textContent = 'Sem. ' + sem.roman;
        tab.addEventListener('click', () => {
          activeSemesterNum = sem.num;
          renderMalla();
        });
        picker.append(tab);
      });

      const currentEntry = filtered.find(entry => entry.semester.num === activeSemesterNum) || filtered[0];
      const sem = currentEntry.semester;

      const wrapPanel = document.createElement('div');
      wrapPanel.className = 'panel';

      const head = document.createElement('div');
      head.className = 'collections-head';

      const h3 = document.createElement('h3');
      h3.textContent = sem.title + ' · Año ' + sem.year;
      head.append(h3);

      if (isSafeHttpsUrl(sem.folderUrl)) {
        const driveBtn = document.createElement('a');
        driveBtn.className = 'btn small primary';
        driveBtn.href = sem.folderUrl;
        driveBtn.target = '_blank';
        driveBtn.rel = 'noopener noreferrer';
        driveBtn.textContent = 'Carpeta del semestre ↗';
        head.append(driveBtn);
      } else {
        const soonPill = document.createElement('span');
        soonPill.className = 'status-pill neutral';
        soonPill.textContent = 'Próximamente';
        head.append(soonPill);
      }

      const grid = document.createElement('div');
      grid.className = 'semester-focus-grid';
      currentEntry.items.forEach(({ course, info }) => {
        grid.append(createCourseNode(course, sem, info));
      });

      wrapPanel.append(head, grid);
      board.append(wrapPanel);
      return;
    }

    picker.hidden = true;
    const scroller = document.createElement('div');
    scroller.className = 'malla-scroll';

    const columns = document.createElement('div');
    columns.className = 'malla-columns';

    filtered.forEach(entry => {
      const sem = entry.semester;
      const col = document.createElement('section');
      col.className = 'sem-column';
      col.id = 'malla-sem-' + sem.num;
      col.setAttribute('aria-label', sem.title);

      const head = document.createElement('div');
      head.className = 'sem-col-head';

      const titleRow = document.createElement('div');
      titleRow.className = 'sem-col-title-row';

      const strong = document.createElement('strong');
      strong.textContent = 'Semestre ' + sem.roman;

      const yearSmall = document.createElement('small');
      yearSmall.textContent = 'Año ' + sem.year;

      titleRow.append(strong, yearSmall);
      head.append(titleRow);

      if (isSafeHttpsUrl(sem.folderUrl)) {
        const driveLink = document.createElement('a');
        driveLink.className = 'sem-drive-link';
        driveLink.href = sem.folderUrl;
        driveLink.target = '_blank';
        driveLink.rel = 'noopener noreferrer';
        driveLink.textContent = 'Drive del semestre ↗';
        head.append(driveLink);
      }

      const list = document.createElement('div');
      list.className = 'sem-course-list';
      entry.items.forEach(({ course, info }) => {
        list.append(createCourseNode(course, sem, info));
      });

      col.append(head, list);
      columns.append(col);
    });

    scroller.append(columns);
    board.append(scroller);
  }

  function renderCollections() {
    const grid = byId('collectionsGrid');
    if (!grid) return;
    grid.replaceChildren();

    (catalog.collections || []).forEach(col => {
      if (!isSafeHttpsUrl(col.url)) return;
      const card = document.createElement('a');
      card.className = 'collection-card';
      card.href = col.url;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';

      const copy = document.createElement('div');
      const small = document.createElement('small');
      small.textContent = col.kicker || 'COLECCIÓN';
      const strong = document.createElement('strong');
      strong.textContent = col.title;
      const p = document.createElement('p');
      p.textContent = col.description || '';
      copy.append(small, strong, p);

      const cta = document.createElement('span');
      cta.className = 'folder-cta';
      cta.textContent = 'Drive ↗';

      card.append(copy, cta);
      grid.append(card);
    });
  }

  // Home catalog stats
  let availableCount = 0;
  catalog.semesters.forEach(sem => {
    sem.courses.forEach(course => {
      if (courseMaterialInfo(course, sem).available) availableCount++;
    });
  });
  const homeCatalogSummary = byId('homeCatalogSummary');
  if (homeCatalogSummary) {
    homeCatalogSummary.textContent = availableCount + ' disponibles · ' + catalog.semesters.length + ' semestres';
  }

  // Sync area filter between desktop chips and mobile <select>
  function setAreaFilter(val) {
    areaFilter = val;
    document.querySelectorAll('[data-area]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.area === areaFilter));
    });
    const mobileArea = byId('mobileAreaSelect');
    if (mobileArea && mobileArea.value !== areaFilter) mobileArea.value = areaFilter;
    renderMalla();
  }

  function setAvailFilter(val) {
    availFilter = val;
    document.querySelectorAll('[data-avail]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.avail === availFilter));
    });
    renderMalla();
  }

  // Bind Malla controls
  const queryInput = byId('query');
  const clearFiltersBtn = byId('clearFilters');
  const resetMaterialsBtn = byId('resetMaterials');
  const mobileAreaSel = byId('mobileAreaSelect');
  const mobileSemSel = byId('mobileSemesterSelect');

  if (queryInput) {
    queryInput.addEventListener('input', () => {
      searchQuery = queryInput.value;
      renderMalla();
    });
  }

  document.querySelectorAll('[data-area]').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.area;
      setAreaFilter(areaFilter === val && val !== '' ? '' : val);
    });
  });

  if (mobileAreaSel) {
    mobileAreaSel.addEventListener('change', () => setAreaFilter(mobileAreaSel.value));
  }

  if (mobileSemSel) {
    mobileSemSel.addEventListener('change', () => {
      const chosen = Number(mobileSemSel.value);
      if (!Number.isFinite(chosen)) return;
      activeSemesterNum = chosen;
      // If current availability filter hides the chosen semester, reset availability so user sees it
      const matchesNow = getFilteredSemesters().some(entry => entry.semester.num === chosen);
      if (!matchesNow && availFilter !== 'all') {
        availFilter = 'all';
        document.querySelectorAll('[data-avail]').forEach(btn => {
          btn.setAttribute('aria-pressed', String(btn.dataset.avail === 'all'));
        });
      }
      renderMalla();
      if (mallaViewMode === 'full') {
        const col = byId('malla-sem-' + chosen);
        if (col) col.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
      }
    });
  }

  document.querySelectorAll('[data-avail]').forEach(btn => {
    btn.addEventListener('click', () => setAvailFilter(btn.dataset.avail));
  });

  const viewFullBtn = byId('viewModeFull');
  const viewSingleBtn = byId('viewModeSingle');
  if (viewFullBtn) viewFullBtn.addEventListener('click', () => { mallaViewMode = 'full'; renderMalla(); });
  if (viewSingleBtn) viewSingleBtn.addEventListener('click', () => { mallaViewMode = 'single'; renderMalla(); });

  function resetMallaFilters() {
    searchQuery = '';
    areaFilter = '';
    availFilter = 'all';
    if (queryInput) queryInput.value = '';
    if (mobileAreaSel) mobileAreaSel.value = '';
    document.querySelectorAll('[data-area]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.area === ''));
    });
    document.querySelectorAll('[data-avail]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.avail === 'all'));
    });
    renderMalla();
  }

  if (clearFiltersBtn) clearFiltersBtn.addEventListener('click', resetMallaFilters);
  if (resetMaterialsBtn) resetMaterialsBtn.addEventListener('click', resetMallaFilters);

  renderCollections();
  renderMalla();
  activateView(location.hash || '#inicio', { updateHash: false, scrollTop: false });

  // Live summaries & nav badge
  window.addEventListener('elementales:grades-changed', event => {
    const el = byId('homeCalcSummary');
    if (el && event.detail) el.textContent = event.detail.homeText;
  });

  window.addEventListener('elementales:timer-state', event => {
    const detail = event.detail;
    if (!detail) return;
    const homeEl = byId('homePomoSummary');
    if (homeEl) {
      homeEl.textContent = 'Hoy: ' + detail.todayMinutes + ' min estudiados';
    }
    const badge = byId('navTimerBadge');
    if (badge) {
      const active = detail.state === 'running' || detail.state === 'paused';
      badge.hidden = !active;
      if (active) badge.textContent = detail.clock;
    }
  });

  // Offline banner
  const offlineBanner = byId('offlineBanner');
  function syncOnlineStatus() {
    const offline = navigator.onLine === false;
    if (offlineBanner) offlineBanner.hidden = !offline;
  }
  window.addEventListener('online', syncOnlineStatus);
  window.addEventListener('offline', syncOnlineStatus);
  syncOnlineStatus();

  // PWA install & Service Worker
  let deferredPrompt = null;
  const installBtn = byId('install');

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    if (installBtn) installBtn.hidden = false;
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch {}
      deferredPrompt = null;
      installBtn.hidden = true;
    });
  }

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.hidden = true;
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
