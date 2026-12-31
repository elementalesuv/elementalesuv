/**
 * Lector de capturas de APPTUI UV (y texto del Portal Académico) 100 % en el navegador.
 * - Preserva la detección espacial probada sobre capturas reales de APPTUI UV.
 * - Resalta para revisión las lecturas dudosas (baja confianza OCR o campos incompletos).
 * - El modo «Pegar texto» funciona 100 % sin conexión, reconoce enteros (ej. "5"),
 *   conserva precisión de hasta 3 decimales (ej. "3,94") y trata 0 / 0,0 / -- como pendiente
 *   sin ensuciar el nombre de la evaluación.
 */
(() => {
  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const WORKER_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js';
  const CORE_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0';
  const LANG_CDN = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/spa@1.0.0/4.0.0_best_int';
  const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

  const IGNORED_CATEGORIES = /^(quiz|catedra|cátedra|laboratorio|lab|nota|notas|parciales|estadisticas|estadísticas|apptui|volver|promedio|ponderacion|ponderación|evaluacion|evaluación|fecha|sin nota)$/i;
  const PENDING_TOKEN = /^(?:0(?:[.,]0{1,3})?|-+|–+|—+|n\/?a|s\/?n|pendiente|sin\s*nota)$/i;

  let tesseractPromise = null;
  let workerInstance = null;
  let detectedItems = []; // { row: [name, weight, type, grade], doubtful: boolean, reason: string }
  let previewObjectUrl = null;
  let activeMode = 'image';
  let lastOpenerEl = null;

  function loadTesseractScript() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN;
      script.async = true;
      script.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract no cargó')));
      script.onerror = () => {
        tesseractPromise = null;
        reject(new Error('No se pudo descargar el lector OCR (verifica tu conexión o usa «Pegar texto»).'));
      };
      document.head.append(script);
    });
    return tesseractPromise;
  }

  async function getWorker(onStatus) {
    if (workerInstance) return workerInstance;
    onStatus('Cargando motor de lectura local (solo la primera vez)...', 12);
    const Tesseract = await loadTesseractScript();
    onStatus('Inicializando reconocimiento de texto en español...', 28);
    let workerError = null;
    const worker = await new Promise((resolve, reject) => {
      Tesseract.createWorker('spa', 1, {
        workerPath: WORKER_CDN,
        corePath: CORE_CDN,
        langPath: LANG_CDN,
        errorHandler: err => {
          workerError = err;
          reject(new Error('No se pudo cargar el diccionario OCR. Verifica tu conexión o usa «Pegar texto».'));
        }
      }).then(w => {
        if (!workerError) resolve(w);
      }).catch(reject);
    });
    workerInstance = worker;
    return workerInstance;
  }

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo abrir la imagen seleccionada.'));
      };
      img.src = url;
    });
  }

  // Preserves exact precision (up to 3 decimals) for valid Chilean grades 1.0–7.0
  function formatPreservedGrade(rawToken) {
    const cleaned = String(rawToken || '').trim().replace(',', '.');
    if (!/^[1-7](?:\.\d{1,3})?$/.test(cleaned)) return '';
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 1 || num > 7) return '';
    if (!cleaned.includes('.')) return cleaned + ',0';
    return cleaned.replace('.', ',');
  }

  function normalizeGradeToken(rawText) {
    const cleaned = String(rawText || '').replace(/\s+/g, '').replace(',', '.');
    if (!cleaned || PENDING_TOKEN.test(cleaned) || cleaned.includes('--')) return '';

    const decimalMatch = cleaned.match(/([1-7]\.\d{1,3})/);
    if (decimalMatch) {
      return formatPreservedGrade(decimalMatch[1]);
    }

    // Recover missing decimal dot from 2-digit OCR reads (e.g. "47" -> "4,7")
    const twoDigit = cleaned.match(/^([1-7])(\d)$/);
    if (twoDigit) {
      return formatPreservedGrade(twoDigit[1] + '.' + twoDigit[2]);
    }

    const singleDigit = cleaned.match(/^([1-7])$/);
    if (singleDigit) return formatPreservedGrade(singleDigit[1]);

    return '';
  }

  function estimateBackgroundLuma(data, W, H) {
    const samples = [];
    const x = Math.min(W - 1, Math.floor(W * 0.94));
    for (let y = Math.floor(H * 0.16); y < Math.floor(H * 0.92); y += Math.max(4, Math.floor(H / 60))) {
      const idx = (y * W + x) * 4;
      samples.push(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
    }
    samples.sort((a, b) => a - b);
    return samples.length ? samples[Math.floor(samples.length / 2)] : 255;
  }

  function detectApptuiBands(data, W, H, bgLuma) {
    const xStart = Math.floor(W * 0.06);
    const xEnd = Math.floor(W * 0.25);
    const yStart = Math.floor(H * 0.08);
    const yEnd = Math.floor(H * 0.98);
    const stepX = Math.max(2, Math.floor((xEnd - xStart) / 14));

    const activeY = [];
    for (let y = yStart; y < yEnd; y += 2) {
      let diffCount = 0;
      let total = 0;
      let lumaSum = 0;
      for (let x = xStart; x <= xEnd; x += stepX) {
        const idx = (y * W + x) * 4;
        const l = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        lumaSum += l;
        if (Math.abs(l - bgLuma) > 28) diffCount++;
        total++;
      }
      activeY.push({
        y,
        isBox: total > 0 && diffCount / total >= 0.45,
        avgLuma: total ? lumaSum / total : bgLuma
      });
    }

    const rawBands = [];
    let current = null;
    for (const row of activeY) {
      if (row.isBox) {
        if (!current) current = { y0: row.y, y1: row.y, lumaSum: row.avgLuma, n: 1 };
        else {
          current.y1 = row.y;
          current.lumaSum += row.avgLuma;
          current.n++;
        }
      } else if (current) {
        rawBands.push(current);
        current = null;
      }
    }
    if (current) rawBands.push(current);

    const maxGap = Math.max(12, Math.floor(H * 0.025));
    const merged = [];
    for (const b of rawBands) {
      const prev = merged[merged.length - 1];
      if (prev && b.y0 - prev.y1 <= maxGap) {
        prev.y1 = b.y1;
        prev.lumaSum += b.lumaSum;
        prev.n += b.n;
      } else {
        merged.push({ ...b });
      }
    }

    const minH = Math.max(30, Math.floor(H * 0.045));
    const maxH = Math.floor(H * 0.22);
    const valid = merged
      .filter(b => b.y1 - b.y0 >= minH && b.y1 - b.y0 <= maxH)
      .map(b => ({
        y0: b.y0,
        y1: b.y1,
        h: b.y1 - b.y0,
        avgLuma: b.lumaSum / b.n
      }));

    if (!valid.length) return [];

    const heights = valid.map(b => b.h).sort((a, b) => a - b);
    const medianH = heights[Math.floor(heights.length / 2)];
    for (const b of valid) {
      if (b.h < medianH * 0.82) {
        b.y1 = Math.min(H - 1, b.y0 + medianH);
        b.h = b.y1 - b.y0;
      }
    }
    return valid;
  }

  function prepareCropCanvas(sourceCanvas, sx, sy, sw, sh, invertIfDark, boostContrast) {
    const scale = Math.min(3, Math.max(2, Math.round(320 / Math.max(1, sh))));
    const pad = 16;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * scale)) + pad * 2;
    out.height = Math.max(1, Math.round(sh * scale)) + pad * 2;
    const ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, pad, pad, Math.round(sw * scale), Math.round(sh * scale));

    const imgData = ctx.getImageData(pad, pad, Math.round(sw * scale), Math.round(sh * scale));
    const px = imgData.data;

    let sum = 0;
    for (let i = 0; i < px.length; i += 4) {
      sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    }
    const meanLuma = sum / (px.length / 4);
    const shouldInvert = invertIfDark && meanLuma < 125;

    for (let i = 0; i < px.length; i += 4) {
      let v = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (shouldInvert) v = 255 - v;
      if (boostContrast) {
        v = v < 155 ? Math.max(0, (v - 45) * 1.45) : Math.min(255, 195 + (v - 155) * 0.7);
      }
      const c = Math.max(0, Math.min(255, Math.round(v)));
      px[i] = c;
      px[i + 1] = c;
      px[i + 2] = c;
      px[i + 3] = 255;
    }
    ctx.putImageData(imgData, pad, pad);
    return out;
  }

  function parseInfoBlock(rawText, index) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map(l => l.replace(/[|•·_]+/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    let weight = '';
    for (const line of lines) {
      const m = line.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*%/);
      if (m) {
        const num = Number(m[1].replace(',', '.'));
        if (num > 0 && num <= 100) {
          weight = m[1].replace('.', ',');
          break;
        }
      }
    }

    let name = '';
    let nameWasFallback = false;
    let nameWasFixed = false;
    for (const line of lines) {
      if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(line)) continue;
      if (/^\d{1,3}(?:[.,]\d{1,2})?\s*%$/.test(line)) continue;
      if (IGNORED_CATEGORIES.test(line)) continue;
      if (line.length < 2) continue;
      let cand = line.replace(/\s*\d{1,3}(?:[.,]\d{1,2})?\s*%.*$/, '').trim();
      const corrected = cand
        .replace(/^PS[Il|]$/i, 'PS1')
        .replace(/^PS[?Z]$/i, 'PS2')
        .replace(/^P5([1-9])$/i, 'PS$1');
      if (corrected !== cand) nameWasFixed = true;
      cand = corrected;
      if (cand && !IGNORED_CATEGORIES.test(cand)) {
        name = cand;
        break;
      }
    }

    if (!name) {
      name = 'Evaluación ' + (index + 1);
      nameWasFallback = true;
    }

    return {
      name: name.slice(0, 80),
      weight,
      nameWasFallback,
      nameWasFixed
    };
  }

  /**
   * Robust offline text parser for pasted grades (Portal Académico, Aula Virtual, notes).
   * - Supports integer grades ("PS1 25% 5" -> real "5,0")
   * - Preserves full decimal precision ("PS2 25% 3,94" -> real "3,94")
   * - Treats 0 / 0,0 / 0.0 / -- / N/A as pending WITHOUT appending 0 to the name
   * - Never mistakes evaluation numbers like "Taller 1 10%" for grade 1,0
   */
  function parseGradesFromText(rawText) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map(l => l.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    const items = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const pctMatch = line.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*%/);
      if (!pctMatch) continue;
      const pctVal = Number(pctMatch[1].replace(',', '.'));
      if (!(pctVal > 0 && pctVal <= 100)) continue;

      const weight = pctMatch[1].replace('.', ',');
      const pctStart = pctMatch.index;
      const pctEnd = pctStart + pctMatch[0].length;

      let beforePct = line.slice(0, pctStart).replace(/\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/g, ' ').trim();
      let afterPct = line.slice(pctEnd).replace(/\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/g, ' ').trim();

      let gradeStr = '';
      let explicitPending = false;

      // 1) Inspect tokens AFTER the % (most common format: "PS1 25% 5", "PS2 25% 3,94", "PS3 30% 0")
      if (afterPct) {
        const afterTokens = afterPct.split(/\s+/);
        const keptAfter = [];
        for (const tok of afterTokens) {
          const cleanTok = tok.replace(/^[([]|[)\].,;:]$/g, '');
          if (!gradeStr && !explicitPending) {
            if (PENDING_TOKEN.test(cleanTok)) {
              explicitPending = true;
              continue;
            }
            const parsedG = formatPreservedGrade(cleanTok);
            if (parsedG) {
              gradeStr = parsedG;
              continue;
            }
          }
          keptAfter.push(tok);
        }
        afterPct = keptAfter.join(' ').trim();
      }

      // 2) If nothing found after %, check for a decimal grade or pending token BEFORE %
      if (!gradeStr && !explicitPending && beforePct) {
        const decBefore = beforePct.match(/(?:^|\s)([1-7][.,]\d{1,3})(?=\s|$)/);
        if (decBefore) {
          gradeStr = formatPreservedGrade(decBefore[1]);
          beforePct = beforePct.replace(decBefore[0], ' ').replace(/\s+/g, ' ').trim();
        } else {
          // Strip trailing standalone zero/pending marker before % (e.g. "PS3 0,0 30%")
          const zeroBefore = beforePct.match(/(?:^|\s)(0(?:[.,]0{1,3})?|--+|n\/?a|s\/?n)$/i);
          if (zeroBefore) {
            explicitPending = true;
            beforePct = beforePct.slice(0, zeroBefore.index).trim();
          }
        }
      }

      // 3) If still nothing, check standalone grade/pending up to 2 lines before (stopping at previous %)
      if (!gradeStr && !explicitPending && i > 0) {
        for (let back = 1; back <= 2 && i - back >= 0; back++) {
          const prevLine = lines[i - back];
          if (/\d+\s*%/.test(prevLine)) break;
          if (PENDING_TOKEN.test(prevLine)) {
            explicitPending = true;
            break;
          }
          const prevG = formatPreservedGrade(prevLine);
          if (prevG) {
            gradeStr = prevG;
            break;
          }
        }
      }

      // Clean leftover pending markers or category tags from name candidate
      let name = (beforePct || afterPct)
        .replace(/(?:^|\s)(?:0(?:[.,]0{1,3})?|--+|n\/?a|s\/?n)(?=\s|$)/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if ((!name || IGNORED_CATEGORIES.test(name)) && i > 0) {
        for (let back = 1; back <= 2 && i - back >= 0; back++) {
          const cand = lines[i - back];
          if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(cand)) continue;
          if (PENDING_TOKEN.test(cand) || formatPreservedGrade(cand)) continue;
          if (/\d+\s*%/.test(cand)) continue;
          if (IGNORED_CATEGORIES.test(cand)) continue;
          name = cand;
          break;
        }
      }

      const finalName = (name || 'Evaluación ' + (items.length + 1)).slice(0, 80);
      items.push({
        row: [finalName, weight, gradeStr ? 'real' : 'pending', gradeStr],
        doubtful: !name,
        reason: !name ? 'Nombre asignado automáticamente; verifica el título.' : ''
      });
    }
    return items;
  }

  async function processScreenshot(file, onStatus) {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('La imagen es demasiado pesada (máximo 15 MB).');
    }
    onStatus('Analizando estructura de la captura...', 8);
    const { img, url } = await loadImageFromFile(file);

    const previewImg = byId('ocrThumb');
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = url;
    if (previewImg) {
      previewImg.src = url;
      previewImg.hidden = false;
    }

    const src = document.createElement('canvas');
    src.width = img.naturalWidth;
    src.height = img.naturalHeight;
    const ctx = src.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);

    const fullData = ctx.getImageData(0, 0, src.width, src.height).data;
    const bgLuma = estimateBackgroundLuma(fullData, src.width, src.height);
    const bands = detectApptuiBands(fullData, src.width, src.height, bgLuma);

    const worker = await getWorker(onStatus);
    const items = [];

    if (bands.length >= 1) {
      const badgeX = Math.floor(src.width * 0.04);
      const badgeW = Math.floor(src.width * 0.23);
      const infoX = Math.floor(src.width * 0.27);
      const infoW = Math.floor(src.width * 0.38);

      for (let i = 0; i < bands.length; i++) {
        const b = bands[i];
        const pctProgress = 34 + Math.round(((i + 1) / bands.length) * 60);
        onStatus('Leyendo evaluación ' + (i + 1) + ' de ' + bands.length + '...', pctProgress);

        const digitY = Math.min(src.height - 1, b.y0 + Math.floor(b.h * 0.32));
        const digitH = Math.max(12, Math.floor(b.h * 0.64));
        const isDarkPendingBox = bgLuma < 80 && b.avgLuma < 145;
        let gradeStr = '';
        let gradeConf = 100;
        let gradeUncertain = false;

        if (!isDarkPendingBox) {
          const gradeCanvas = prepareCropCanvas(src, badgeX, digitY, badgeW, digitH, true, true);
          await worker.setParameters({
            tessedit_pageseg_mode: '7',
            tessedit_char_whitelist: '0123456789.,-'
          });
          const gRes = await worker.recognize(gradeCanvas);
          gradeConf = Number(gRes.data.confidence) || 0;
          gradeStr = normalizeGradeToken(gRes.data.text);
          const rawClean = String(gRes.data.text || '').trim();
          if (gradeStr && gradeConf < 72) gradeUncertain = true;
          if (!gradeStr && rawClean && !PENDING_TOKEN.test(rawClean)) gradeUncertain = true;
        }

        const textY = Math.max(0, b.y0 - Math.floor(b.h * 0.14));
        const textBottom = Math.min(src.height, b.y1 + Math.floor(b.h * 0.22));
        const infoCanvas = prepareCropCanvas(src, infoX, textY, infoW, Math.max(20, textBottom - textY), true, true);
        await worker.setParameters({
          tessedit_pageseg_mode: '6',
          tessedit_char_whitelist: ''
        });
        const infoRes = await worker.recognize(infoCanvas);
        const infoConf = Number(infoRes.data.confidence) || 0;
        const info = parseInfoBlock(infoRes.data.text, i);

        const reasons = [];
        if (!info.weight) reasons.push('ponderación no detectada');
        if (gradeUncertain) reasons.push('nota con lectura dudosa');
        if (info.nameWasFallback || info.nameWasFixed || /[?|~]/.test(info.name)) reasons.push('verifica el nombre');
        if (infoConf < 60 && !reasons.length) reasons.push('baja confianza OCR');

        items.push({
          row: [info.name, info.weight, gradeStr ? 'real' : 'pending', gradeStr],
          doubtful: reasons.length > 0,
          reason: reasons.length ? 'Revisar: ' + reasons.join(' · ') : ''
        });
      }
    } else {
      onStatus('Leyendo texto completo de la captura...', 60);
      const fullCanvas = prepareCropCanvas(src, 0, 0, src.width, src.height, true, false);
      await worker.setParameters({
        tessedit_pageseg_mode: '6',
        tessedit_char_whitelist: ''
      });
      const res = await worker.recognize(fullCanvas);
      const fallbackItems = parseGradesFromText(res.data.text).map(item => ({
        ...item,
        doubtful: true,
        reason: item.reason || 'Lectura general (no APPTUI): confirma los valores.'
      }));
      items.push(...fallbackItems);
    }

    onStatus('Lectura completada.', 100);
    return items;
  }

  // Expose parser for verification tests
  window.ElementalesOCR = {
    parseGradesFromText: text => parseGradesFromText(text).map(x => x.row),
    normalizeGradeToken,
    formatPreservedGrade
  };

  // =========================================================================
  // ACCESSIBLE MODAL UI (Tab/Shift+Tab trap, Escape, return focus)
  // =========================================================================
  const modal = byId('ocrModal');
  const backdrop = byId('ocrBackdrop');
  const statusEl = byId('ocrStatus');
  const meterEl = byId('ocrMeter');
  const previewWrap = byId('ocrPreview');
  const reviewHintEl = byId('ocrReviewHint');
  const previewList = byId('ocrRows');
  const sumNote = byId('ocrSumNote');
  const fileInput = byId('ocrFile');
  const textArea = byId('ocrTextInput');

  function setStatus(message, progress = null, isError = false) {
    if (statusEl) {
      statusEl.textContent = message;
      statusEl.hidden = !message;
      statusEl.classList.toggle('is-error', Boolean(isError));
    }
    if (meterEl) {
      if (progress === null) {
        meterEl.hidden = true;
      } else {
        meterEl.hidden = false;
        meterEl.value = progress;
      }
    }
  }

  function updateDetectedSum() {
    if (!sumNote) return;
    let total = 0;
    let doubtfulCount = 0;
    for (const item of detectedItems) {
      const w = Number(String(item.row[1] || '').replace(',', '.'));
      if (Number.isFinite(w) && w > 0) total += w;
      if (item.doubtful) doubtfulCount++;
    }
    const rounded = Math.round(total * 100) / 100;
    sumNote.textContent = detectedItems.length + ' evaluaciones detectadas · Suma de ponderaciones: ' + rounded.toLocaleString('es-CL') + ' %';
    if (reviewHintEl) {
      reviewHintEl.hidden = doubtfulCount === 0;
    }
  }

  function renderPreviewTable() {
    if (!previewList || !previewWrap) return;
    previewList.replaceChildren();
    previewWrap.hidden = detectedItems.length === 0;
    if (!detectedItems.length) return;

    detectedItems.forEach((item, idx) => {
      const row = item.row;
      const tr = document.createElement('div');
      tr.className = 'ocr-preview-row' + (item.doubtful ? ' is-doubtful' : '');

      const clearDoubt = () => {
        if (!item.doubtful) return;
        item.doubtful = false;
        tr.classList.remove('is-doubtful');
        const tag = tr.querySelector('.ocr-doubt-tag');
        if (tag) tag.remove();
        updateDetectedSum();
      };

      const nameIn = document.createElement('input');
      nameIn.value = row[0];
      nameIn.maxLength = 80;
      nameIn.setAttribute('aria-label', 'Nombre evaluación ' + (idx + 1));
      nameIn.addEventListener('input', () => { row[0] = nameIn.value; clearDoubt(); });

      const wIn = document.createElement('input');
      wIn.value = row[1];
      wIn.inputMode = 'decimal';
      wIn.placeholder = '%';
      wIn.setAttribute('aria-label', 'Ponderación evaluación ' + (idx + 1));
      wIn.addEventListener('input', () => {
        row[1] = wIn.value;
        clearDoubt();
        updateDetectedSum();
      });

      const typeSel = document.createElement('select');
      typeSel.setAttribute('aria-label', 'Estado evaluación ' + (idx + 1));
      const o1 = document.createElement('option'); o1.value = 'real'; o1.textContent = 'Con nota';
      const o2 = document.createElement('option'); o2.value = 'pending'; o2.textContent = 'Pendiente';
      typeSel.append(o1, o2);
      typeSel.value = row[2];
      typeSel.addEventListener('change', () => {
        row[2] = typeSel.value;
        if (row[2] === 'pending') { row[3] = ''; gIn.value = ''; }
        clearDoubt();
      });

      const gIn = document.createElement('input');
      gIn.value = row[3];
      gIn.inputMode = 'decimal';
      gIn.placeholder = '--';
      gIn.setAttribute('aria-label', 'Nota evaluación ' + (idx + 1));
      gIn.addEventListener('input', () => {
        row[3] = gIn.value;
        if (gIn.value.trim()) {
          row[2] = 'real';
          typeSel.value = 'real';
        }
        clearDoubt();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'remove';
      delBtn.textContent = '×';
      delBtn.setAttribute('aria-label', 'Quitar fila ' + (idx + 1));
      delBtn.addEventListener('click', () => {
        detectedItems.splice(idx, 1);
        renderPreviewTable();
      });

      tr.append(nameIn, wIn, typeSel, gIn, delBtn);

      if (item.doubtful && item.reason) {
        const tag = document.createElement('span');
        tag.className = 'ocr-doubt-tag';
        tag.textContent = '⚠ ' + item.reason;
        tr.append(tag);
      }

      previewList.append(tr);
    });

    updateDetectedSum();
  }

  function setModalTab(mode) {
    activeMode = mode;
    const imgPanel = byId('ocrImagePane');
    const txtPanel = byId('ocrTextPane');
    const tabImg = byId('ocrTabImage');
    const tabTxt = byId('ocrTabText');
    if (imgPanel) imgPanel.hidden = mode !== 'image';
    if (txtPanel) txtPanel.hidden = mode !== 'text';
    if (tabImg) tabImg.setAttribute('aria-pressed', String(mode === 'image'));
    if (tabTxt) tabTxt.setAttribute('aria-pressed', String(mode === 'text'));
  }

  function openModal() {
    if (!modal || !backdrop) return;
    lastOpenerEl = document.activeElement || byId('openOcr');
    detectedItems = [];
    renderPreviewTable();
    setStatus('', null, false);
    setModalTab('image');
    const thumb = byId('ocrThumb');
    if (thumb) thumb.hidden = true;
    const courseTitleIn = byId('ocrCourseName');
    if (courseTitleIn) courseTitleIn.value = '';
    backdrop.hidden = false;
    modal.hidden = false;
    if (window.ElementalesDialog) window.ElementalesDialog.syncScrollLock();
    const closeBtn = byId('closeOcr');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    if (!modal || !backdrop) return;
    modal.hidden = true;
    backdrop.hidden = true;
    if (window.ElementalesDialog) window.ElementalesDialog.syncScrollLock();
    const target = lastOpenerEl && lastOpenerEl.isConnected ? lastOpenerEl : byId('openOcr');
    if (target) target.focus();
    lastOpenerEl = null;
  }

  async function handleImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      setStatus('Selecciona una imagen PNG o JPG (captura de APPTUI UV).', null, true);
      return;
    }
    try {
      detectedItems = [];
      renderPreviewTable();
      const items = await processScreenshot(file, setStatus);
      if (!items.length) {
        setStatus('No pudimos detectar evaluaciones con %. Prueba recortar «Notas Parciales» o usar «Pegar texto».', null, true);
        return;
      }
      detectedItems = items;
      renderPreviewTable();
      const hasDoubt = items.some(it => it.doubtful);
      setStatus(hasDoubt
        ? 'Lectura lista. Revisa las filas resaltadas antes de aplicar.'
        : '¡Listo! Revisa los datos detectados y aplica al ramo.', null, false);
    } catch (err) {
      setStatus(err?.message || 'No se pudo procesar la captura. Puedes usar la pestaña «Pegar texto» sin conexión.', null, true);
    }
  }

  const openBtn = byId('openOcr');
  if (openBtn) openBtn.addEventListener('click', openModal);

  const closeBtn = byId('closeOcr');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (backdrop) backdrop.addEventListener('click', closeModal);

  const tabImg = byId('ocrTabImage');
  const tabTxt = byId('ocrTabText');
  if (tabImg) tabImg.addEventListener('click', () => setModalTab('image'));
  if (tabTxt) tabTxt.addEventListener('click', () => setModalTab('text'));

  const pickBtn = byId('ocrPickBtn');
  if (pickBtn && fileInput) {
    pickBtn.addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) handleImageFile(file);
    });
  }

  const dropzone = byId('ocrDropzone');
  if (dropzone) {
    dropzone.addEventListener('dragover', event => {
      event.preventDefault();
      dropzone.classList.add('drag-over');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
    dropzone.addEventListener('drop', event => {
      event.preventDefault();
      dropzone.classList.remove('drag-over');
      const file = event.dataTransfer?.files?.[0];
      if (file) handleImageFile(file);
    });
  }

  document.addEventListener('paste', event => {
    if (!modal || modal.hidden || activeMode !== 'image') return;
    const items = event.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          handleImageFile(file);
          return;
        }
      }
    }
  });

  document.addEventListener('keydown', event => {
    if (!modal || modal.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }
    if (window.ElementalesDialog) {
      window.ElementalesDialog.trapFocus(modal, event);
    }
  });

  const parseTextBtn = byId('ocrParseText');
  if (parseTextBtn && textArea) {
    parseTextBtn.addEventListener('click', () => {
      const items = parseGradesFromText(textArea.value);
      if (!items.length) {
        setStatus('No encontramos filas con porcentaje (%). Ejemplo: "PS1 25% 5", "PS2 25% 3,94" o "PS3 30% 0".', null, true);
        return;
      }
      detectedItems = items;
      renderPreviewTable();
      setStatus('¡Listo! Revisa las filas detectadas antes de aplicar.', null, false);
    });
  }

  function applyDetected(createNew) {
    if (!detectedItems.length) return;
    if (!window.ElementalesGrades || typeof window.ElementalesGrades.importRows !== 'function') return;
    const customName = (byId('ocrCourseName')?.value || '').trim();
    const res = window.ElementalesGrades.importRows(
      detectedItems.map(it => it.row),
      createNew ? 'new' : 'replace',
      customName
    );
    if (res && res.ok === false) {
      setStatus(res.error || 'No se pudo aplicar la importación.', null, true);
      return;
    }
    closeModal();
  }

  const applyCurrentBtn = byId('ocrApplyCurrent');
  const applyNewBtn = byId('ocrApplyNew');
  if (applyCurrentBtn) applyCurrentBtn.addEventListener('click', () => applyDetected(false));
  if (applyNewBtn) applyNewBtn.addEventListener('click', () => applyDetected(true));
})();
