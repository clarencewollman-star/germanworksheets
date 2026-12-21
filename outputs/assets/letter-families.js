(() => {
  const get = name => document.getElementById('family-' + name);
  const form = get('form');
  const settings = get('settings');
  const preview = get('preview');
  const save = get('save');
  const worksheets = get('worksheets');
  const status = get('status');
  const error = get('error');
  const width = 612, height = 792;
  const {left: leftMargin, right: rightEdge, width: contentWidth, centerX: contentCenter, bottom} = GermanPDF.worksheetArea(width, height);
  const familyTop = 77, groupPadding = 6, cellGap = 10, groupGap = 8, cutLineSpace = 46;
  const ink = '#181818', border = '#566473', pasteBorder = '#91a0ae', navy = '#193652';
  get('script').textContent = convertHandschrift('b');
  const encoders = {Fraktur: convertFraktur, Handschrift: convertHandschrift, Hand: convert};
  const longS = {Fraktur: 's', Handschrift: 'Ý', Hand: 'Ý'};
  const fontSets = {mixed: ['Fraktur', 'Handschrift'], all: ['Fraktur', 'Handschrift', 'Hand', 'Arial']};
  const alphabet = [...'abcdefghijklmnopqrstuvwxyz'].map(letter => ({
    key: letter, forms: [letter.toUpperCase(), letter], pictures: ['alphabet-reader/' + letter]
  }));
  const sounds = new Map();
  for (const [key, forms] of Object.entries(readerCards)) {
    const cue = forms[0];
    if (!sounds.has(cue)) sounds.set(cue, {key, forms: [], pictures: []});
    const entry = sounds.get(cue);
    entry.forms = [...new Set(entry.forms.concat([...forms].reverse()))];
    // Two trees for Bäume keep the äu picture distinct from the eye used for au.
    entry.pictures.push(key === 'aeu' ? 'alphabet-reader/b' : 'doppellaute-reader/' + key);
    if (key === 'aeu') entry.repeatPicture = true;
  }
  const pools = {alphabet, sounds: [...sounds.values()]};
  const activePool = () => pools[get('kind').value];
  let pdf;
  let pdfTitle;

  for (const [kind, entries] of Object.entries(pools)) {
    for (const entry of entries) {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `family-${kind === 'alphabet' ? 'letter' : 'sound'}-${entry.key}`;
      checkbox.checked = true;
      entry.checkbox = checkbox;
      label.append(checkbox, entry.forms.join(' ').replace('_st', '-st'));
      get(kind === 'alphabet' ? 'letters' : 'sounds').append(label);
    }
  }

  function updateControls() {
    const isAlphabet = get('kind').value === 'alphabet';
    const count = activePool().filter(entry => entry.checkbox.checked).length;
    get('letters').hidden = !isAlphabet;
    get('sounds').hidden = isAlphabet;
    get('summary').textContent = `Choose ${isAlphabet ? 'letters' : 'sounds'} (${count} selected)`;
    get('count').labels[0].textContent = isAlphabet ? 'Letter families' : 'Sound families';
    get('count').querySelector('option[value="all"]').textContent = count === activePool().length
      ? (isAlphabet ? 'All 26 letters' : 'All sounds') : 'All selected';
    const all = get('count').value === 'all';
    get('quantity').hidden = all;
    worksheets.disabled = all;
    const perSheet = Number(get('count').value);
    if (!all && worksheets.validity.valid && worksheets.valueAsNumber > 1 && count >= perSheet) {
      const unit = isAlphabet ? 'letter' : 'sound';
      const note = count === perSheet
        ? `Select more ${unit}s for different groups.`
        : `All selected ${unit}s are used before any repeat.`;
      get('help').textContent = `${worksheets.value} worksheets with ${perSheet} ${unit} families each. ${note}`;
      return;
    }
    const messages = {
      mixed: 'Each family has a picture and the same letter in uppercase and lowercase in both fonts.',
      all: 'Each family has a picture and the same letter in uppercase and lowercase in all four fonts.'
    };
    get('help').textContent = isAlphabet
      ? messages[get('font').value] || 'Each family has an uppercase letter, a lowercase letter and a picture.'
      : 'Match each sound with its picture and the different ways it appears in print.';
  }

  function clearResult() {
    pdf = undefined;
    save.disabled = true;
    preview.hidden = true;
    preview.replaceChildren();
    error.hidden = true;
    status.textContent = '';
  }

  form.addEventListener('input', () => { updateControls(); clearResult(); });
  form.addEventListener('change', () => { updateControls(); clearResult(); });
  for (const [name, checked] of [['all', true], ['none', false]]) {
    get(name).addEventListener('click', () => {
      for (const {checkbox} of activePool()) {
        if (checkbox.checked === checked) continue;
        checkbox.checked = checked;
        checkbox.dispatchEvent(new Event('change', {bubbles: true}));
      }
    });
  }

  function shuffle(values) {
    const shuffled = values.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  function worksheetGroups(pool, count, quantity) {
    const uses = new Map(pool.map(entry => [entry, 0]));
    const seen = new Set();
    return Array.from({length: quantity}, () => {
      // Shuffle ties, then use the least-practiced letters first.
      const candidates = shuffle(pool).sort((a, b) => uses.get(a) - uses.get(b));
      const group = [];
      // Visit only as many combinations as needed to find a new group.
      function choose(start) {
        if (group.length === count) {
          const key = group.map(entry => entry.key).sort().join(',');
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }
        for (let i = start; i <= candidates.length - (count - group.length); i++) {
          group.push(candidates[i]);
          if (choose(i + 1)) return true;
          group.pop();
        }
        return false;
      }
      if (!choose(0)) {
        // Small selections may have fewer possible groups than worksheets.
        seen.clear();
        choose(0);
      }
      for (const entry of group) uses.set(entry, uses.get(entry) + 1);
      return shuffle(group);
    });
  }

  function makeFamilies(entries, fonts) {
    const clueTypes = new Map();
    return entries.map(({forms, pictures, repeatPicture}) => {
      const cards = fonts.flatMap(font => forms.map(text => ({font, text})));
      cards.push({picture: pictures[Math.floor(Math.random() * pictures.length)], repeatPicture});
      let choices = clueTypes.get(cards.length);
      if (!choices?.length) {
        choices = shuffle(cards.map((_, index) => index));
        clueTypes.set(cards.length, choices);
      }
      const [clue] = cards.splice(choices.pop(), 1);
      return [clue, ...cards];
    });
  }

  function text(ctx, value, x, y, size = 14, bold = false) {
    ctx.fillStyle = ink;
    ctx.font = `${bold ? 'bold ' : ''}${size}px Arial`;
    ctx.textAlign = 'left';
    ctx.fillText(value, x, y);
  }

  function line(ctx, x1, y1, x2, y2, color = border) {
    ctx.strokeStyle = color;
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function box(ctx, x, y, w, h, {dashed = false, color = border, weight = .8, fill} = {}) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    if (dashed) ctx.setLineDash([5, 3]);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
  }

  function studentFields(ctx) {
    text(ctx, 'Name', leftMargin, 55, 16, true);
    line(ctx, leftMargin + 53, 57, rightEdge - 212, 57);
    text(ctx, 'Datum', rightEdge - 188, 55, 16, true);
    line(ctx, rightEdge - 130, 57, rightEdge, 57);
  }

  function paintCard(ctx, card, images, x, y, side) {
    const cx = x + side / 2, cy = y + side / 2;
    const maxWidth = side - 18, maxHeight = side - 18;
    if (card.picture) {
      const image = images.get(card.picture);
      const copies = card.repeatPicture ? 2 : 1;
      const slotWidth = maxWidth / copies;
      const fit = Math.min(slotWidth / image.naturalWidth, maxHeight / image.naturalHeight);
      const iw = image.naturalWidth * fit, ih = image.naturalHeight * fit;
      for (let i = 0; i < copies; i++) {
        ctx.drawImage(image, cx - maxWidth / 2 + i * slotWidth + (slotWidth - iw) / 2, cy - ih / 2, iw, ih);
      }
      return;
    }
    const {font} = card;
    const encode = encoders[font];
    const finalSt = card.text === '_st';
    const plain = finalSt ? 'st' : card.text;
    let encoded = encode ? encode(plain) : plain;
    // The script fonts have two lowercase s forms, taught together on one card.
    if (card.text === 's' && longS[font]) encoded += ' ' + longS[font];
    ctx.save();
    ctx.fontKerning = 'none';
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    const size = 58;
    ctx.font = `${size}px ${font}`;
    let metrics = ctx.measureText(encoded);
    const fit = Math.min(1,
      maxWidth / Math.max(1, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight + (finalSt ? .58 * size : 0)),
      maxHeight / Math.max(1, metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent));
    const actual = size * fit;
    ctx.font = `${actual}px ${font}`;
    metrics = ctx.measureText(encoded);
    const lead = finalSt ? .58 * actual : 0;
    const tx = cx + (lead + metrics.actualBoundingBoxLeft - metrics.actualBoundingBoxRight) / 2;
    const ty = cy + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    if (finalSt) ctx.fillRect(tx - metrics.actualBoundingBoxLeft - lead, ty - .035 * actual, .5 * actual, .035 * actual);
    ctx.fillText(encoded, tx, ty);
    ctx.restore();
  }

  function makeLayout(familySizes) {
    const familySize = Math.max(...familySizes), count = familySizes.length;
    const allFonts = familySize === 9;
    const vertical = familySize <= 3 && count <= 4;
    const cardColumns = allFonts ? 3 : vertical ? 1 : familySize;
    const groupColumns = allFonts ? Math.min(2, count) : vertical ? count : 1;
    const padding = allFonts ? 4 : groupPadding;
    const gap = allFonts ? 6 : cellGap;
    const columnGap = allFonts ? groupGap : cellGap;
    const maxSide = (contentWidth - 2 - (groupColumns - 1) * columnGap - groupColumns * (2 * padding + (cardColumns - 1) * gap)) / (groupColumns * cardColumns);
    const side = Math.min(allFonts ? 75 : vertical ? 104 : 92, Math.floor(maxSide));
    const cardPitch = side + gap;
    const groupWidth = cardColumns * cardPitch - gap + 2 * padding;
    const groupPitchX = groupWidth + columnGap;
    const gridWidth = groupColumns * groupPitchX - columnGap;
    const left = contentCenter - gridWidth / 2;
    const groups = [];
    let y = familyTop;
    for (let start = 0; start < count; start += groupColumns) {
      const row = familySizes.slice(start, start + groupColumns).map((size, index) => ({
        x: left + index * groupPitchX,
        y,
        width: Math.min(size, cardColumns) * cardPitch - gap + 2 * padding,
        height: Math.ceil(size / cardColumns) * cardPitch - gap + 2 * padding
      }));
      groups.push(...row);
      y += Math.max(...row.map(group => group.height)) + groupGap;
    }
    const familyBottom = y - groupGap;
    const cutoutSide = side - 8;
    const cutoutPitch = cutoutSide + 12;
    const columns = allFonts ? Math.floor((contentWidth + 12) / cutoutPitch) : vertical ? count : familySize;
    const cutoutTop = familyBottom + cutLineSpace;
    const cutoutCount = familySizes.reduce((total, size) => total + size - 1, 0);
    const cutoutRows = Math.ceil(cutoutCount / columns);
    const cutoutBottom = cutoutTop + (cutoutRows - 1) * cutoutPitch + cutoutSide;
    const cutoutColumnPitch = allFonts ? cutoutPitch : vertical ? groupPitchX : cardPitch;
    const cutoutLeft = contentCenter - ((columns - 1) * cutoutColumnPitch + cutoutSide) / 2;
    return {
      cardColumns, padding, columns, side, cardPitch, groups,
      familyBottom, cutoutTop, cutoutSide, cutoutPitch, cutoutColumnPitch, cutoutLeft,
      familiesFit: familyBottom <= bottom - .5,
      cutoutsOnPage: cutoutBottom <= bottom - .5,
    };
  }

  function paintFamilies(ctx, families, images, layout, answer) {
    const {cardColumns, padding, side, cardPitch, groups} = layout;
    if (answer) text(ctx, 'Lösungen', leftMargin, 55, 16, true);
    else studentFields(ctx);
    families.forEach((family, row) => {
      const group = groups[row];
      box(ctx, group.x, group.y, group.width, group.height, {
        color: border, weight: 1, fill: '#f1f4f7'
      });
      family.forEach((card, col) => {
        const x = group.x + padding + (col % cardColumns) * cardPitch;
        const y = group.y + padding + Math.floor(col / cardColumns) * cardPitch;
        box(ctx, x, y, side, side, {
          fill: 'white', color: col === 0 ? navy : pasteBorder, weight: col === 0 ? 1.8 : .8
        });
        if (col === 0 || answer) paintCard(ctx, card, images, x, y, side);
      });
    });
  }

  function cutLine(ctx, y) {
    ctx.save();
    ctx.translate(leftMargin + 19, y);
    ctx.strokeStyle = navy;
    ctx.lineJoin = 'round';
    // Mirror the two halves around the cut line, with the pivot on the line.
    for (const direction of [1, -1]) {
      ctx.save();
      ctx.scale(1, direction);
      ctx.lineWidth = 1;
      ctx.fillStyle = direction === 1 ? '#b2c0cc' : '#e4eaf0';
      ctx.beginPath();
      ctx.moveTo(-8, -6);
      ctx.lineTo(22, 7);
      ctx.quadraticCurveTo(20, 9, 15, 8);
      ctx.lineTo(-8, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(-11.5, -7.5, 6, 4.5, .47, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = 'white';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.setLineDash([7, 4]);
    line(ctx, leftMargin + 36, y, rightEdge, y, border);
    ctx.restore();
  }

  function paintCutouts(ctx, cards, images, layout) {
    const {cutoutsOnPage, cutoutTop, columns, cutoutSide, cutoutPitch, cutoutColumnPitch, cutoutLeft} = layout;
    if (!cutoutsOnPage) text(ctx, 'Karten', leftMargin, 49, 16, true);
    const start = cutoutsOnPage ? cutoutTop : 99;
    cutLine(ctx, start - cutLineSpace / 2);
    cards.forEach((card, index) => {
      const x = cutoutLeft + (index % columns) * cutoutColumnPitch;
      const y = start + Math.floor(index / columns) * cutoutPitch;
      box(ctx, x, y, cutoutSide, cutoutSide, {dashed: true});
      paintCard(ctx, card, images, x, y, cutoutSide);
    });
  }

  function addPage(pages, caption, paint, previewScale, role = 'student') {
    const canvas = document.createElement('canvas');
    canvas.width = width * 3;
    canvas.height = height * 3;
    const ctx = canvas.getContext('2d');
    ctx.scale(3, 3);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    paint(ctx);
    pages.push(GermanPDF.canvasPage(canvas, width, height, role));
    const figure = document.createElement('figure');
    const label = document.createElement('figcaption');
    label.textContent = caption;
    const copy = document.createElement('canvas');
    copy.width = width * previewScale;
    copy.height = height * previewScale;
    copy.getContext('2d').drawImage(canvas, 0, 0, copy.width, copy.height);
    canvas.width = canvas.height = 1;
    copy.setAttribute('role', 'img');
    copy.setAttribute('aria-label', caption);
    figure.append(label, copy);
    preview.append(figure);
  }

  function layoutWorksheet(entries, fonts, all) {
    const families = makeFamilies(entries, fonts);
    const batches = [];
    // For the entire alphabet, use the largest groups that fit with their cards.
    for (let start = 0; start < families.length;) {
      const remaining = families.length - start;
      const sizes = [6, 5, 4, 3, 2, 1].filter(size => size <= remaining);
      const layoutFor = size => makeLayout(families.slice(start, start + size).map(family => family.length));
      let batchSize = sizes.find(size => all ? layoutFor(size).cutoutsOnPage : layoutFor(size).familiesFit);
      // Avoid a single-family remainder when a larger request can form two groups.
      if (!all && batchSize > 2 && remaining - batchSize === 1) batchSize--;
      const group = families.slice(start, start + batchSize);
      batches.push({group, layout: layoutFor(batchSize), cutouts: shuffle(group.flatMap(family => family.slice(1)))});
      start += batchSize;
    }
    return batches;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (settings.disabled) return;
    clearResult();
    settings.disabled = true;
    try {
      const isAlphabet = get('kind').value === 'alphabet';
      const entryName = isAlphabet ? 'letter' : 'sound';
      const title = isAlphabet ? 'Buchstabenfamilien' : 'Doppellaute und Umlaute';
      const pool = activePool().filter(entry => entry.checkbox.checked);
      const all = get('count').value === 'all';
      const count = all ? pool.length : Number(get('count').value);
      if (!count) throw new Error(`Choose at least one ${entryName}.`);
      if (pool.length < count) throw new Error(`Choose at least ${count} ${entryName}s, or reduce the number of families.`);
      const font = get('font').value;
      const fonts = fontSets[font] || [font];
      const answer = get('key').checked;
      const quantity = all ? 1 : worksheets.valueAsNumber;
      const groups = all ? [shuffle(pool)] : worksheetGroups(pool, count, quantity);
      const batches = groups.flatMap(entries => layoutWorksheet(entries, fonts, all));
      const pictureKeys = new Set(batches.flatMap(batch => batch.group.flat())
        .filter(card => card.picture).map(card => card.picture));
      const images = new Map();
      status.textContent = batches.length > 1 ? 'Creating worksheets…' : 'Creating worksheet…';
      await Promise.all([
        ...fonts.map(family => document.fonts.load('58px ' + family)),
        ...Array.from(pictureKeys, async picture => {
          const image = new Image();
          image.src = readerPictures[picture];
          await image.decode();
          images.set(picture, image);
        })
      ]);

      const pages = [];
      const pageCount = batches.reduce((n, batch) => n + (batch.layout.cutoutsOnPage ? 1 : 2) + Number(answer), 0);
      // Limit preview memory for class sets. The printed pages stay at full resolution.
      const previewScale = pageCount <= 12 ? 1.5 : pageCount <= 30 ? 1 : .65;
      for (const [index, {group, layout, cutouts}] of batches.entries()) {
        if (batches.length > 1) status.textContent = `Creating worksheet ${index + 1} of ${batches.length}…`;
        const suffix = batches.length > 1 ? ` ${index + 1}` : '';
        const caption = 'Worksheet' + suffix + (layout.cutoutsOnPage ? ' and cut-out cards' : '');
        addPage(pages, caption, ctx => {
          paintFamilies(ctx, group, images, layout, false);
          if (layout.cutoutsOnPage) paintCutouts(ctx, cutouts, images, layout);
        }, previewScale);
        if (!layout.cutoutsOnPage) addPage(pages, 'Cut-out cards' + suffix,
          ctx => paintCutouts(ctx, cutouts, images, layout), previewScale);
        if (batches.length > 1) await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (answer) {
        for (const [index, {group, layout}] of batches.entries()) {
          const suffix = batches.length > 1 ? ` ${index + 1}` : '';
          addPage(pages, 'Answer key' + suffix, ctx => paintFamilies(ctx, group, images, layout, true), previewScale, 'answer');
          if (batches.length > 1) await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      pdf = GermanPDF.fromPages(pages);
      pdfTitle = title;
      preview.hidden = false;
      const cutoutCount = batches.reduce((total, batch) => total + batch.cutouts.length, 0);
      const summary = quantity > 1 ? `${quantity} worksheets · ${count} ${entryName} families each`
        : `${count} ${entryName} ${count === 1 ? 'family' : 'families'}`;
      status.textContent = `${summary} · ${cutoutCount} cut-out cards · ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`;
    } catch (failure) {
      clearResult();
      error.textContent = failure.message || 'Could not create the worksheet. Please try again.';
      error.hidden = false;
    } finally {
      settings.disabled = false;
      save.disabled = !pdf;
    }
  });

  save.addEventListener('click', () => {
    if (pdf) GermanPDF.download(pdf, pdfTitle + '.pdf');
  });
  window.addEventListener('load', () => { updateControls(); form.requestSubmit(); }, {once: true});
})();
