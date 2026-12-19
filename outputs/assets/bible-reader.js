(() => {
 const locationButton = document.getElementById('bible-location');
 const picker = document.getElementById('bible-picker');
 const pickerTitle = document.getElementById('bible-picker-title');
 const bookGrid = document.getElementById('bible-book-grid');
 const chapterPanel = document.getElementById('bible-chapter-panel');
 const chapterGrid = document.getElementById('bible-chapter-grid');
 const font = document.getElementById('bible-font');
 const encoders = {fraktur: convertFraktur, hand: convert, handschrift: convertHandschrift};
 const heading = document.getElementById('bible-heading');
 const verses = document.getElementById('bible-verses');
 const copyButton = document.getElementById('bible-copy');
 const worksheetButton = document.getElementById('bible-worksheet');
 const converterButton = document.getElementById('bible-converter');
 const projectButton = document.getElementById('bible-project');
 const projector = document.getElementById('bible-projector');
 const projectorShell = document.getElementById('bible-projector-shell');
 const projectorStage = document.getElementById('bible-projector-stage');
 const projectorReference = document.getElementById('bible-projector-reference');
 const projectorText = document.getElementById('bible-projector-text');
 const projectorStatus = document.getElementById('bible-projector-status');
 const projectorBack = document.getElementById('bible-projector-back');
 const projectorNext = document.getElementById('bible-projector-next');
 const projectorSize = document.getElementById('bible-projector-size');
 const projectorSizeValue = document.getElementById('bible-projector-size-value');
 const projectorSyllables = document.getElementById('bible-projector-syllables');
 const projectorLineMode = document.getElementById('bible-projector-line-mode');
 const projectorLineCount = document.getElementById('bible-projector-line-count');
 const fullscreenButton = document.getElementById('bible-projector-fullscreen');
 const selectionActions = document.getElementById('bible-selection-actions');
 const selectionSummary = document.getElementById('bible-selection-summary');
 const selectionStatus = document.getElementById('bible-selection-status');
 const exportNumbers = document.getElementById('bible-export-numbers');
 const status = document.getElementById('bible-status');
 const previous = document.getElementById('bible-prev');
 const next = document.getElementById('bible-next');
 const {books, loadBook, verseText} = Luther1912;
 const sections = {ot:'Old Testament', ap:'Apocrypha', nt:'New Testament'};
 const ordered = [];
 const bookButtons = new Map();
 let currentBook;
 let currentChapter;
 let linkedVerse;
 let focusLinkedVerse = false;
 let lastBookButton;
 let request = 0;
 let verseRows = [];
 const clickedVerses = new Set();
 const tip=document.getElementById('verse-tip');
 const tipKey='german-worksheets:verse-selection-known';
 try{tip.hidden=localStorage.getItem(tipKey)==='yes'}catch{tip.hidden=false}
 let selectedRows = [];
 let selectionAnchor = null;
 let projection;
 let readerRange;

 const placeKey = 'german-worksheets:bible-place';
 let readingIndex;
 let restoredScrollY;
 let scrollTimer;

 function savedPlace() {
  try {
   const place = JSON.parse(localStorage.getItem(placeKey));
   if (ordered.some(book => book.id === place?.book && book.chapters.includes(place.chapter))) return place;
  } catch {}
 }

 function rememberPlace(index) {
  // Use the row index because some chapters repeat verse numbers.
  readingIndex = index;
  try {
   localStorage.setItem(placeKey, JSON.stringify({book: currentBook.id, chapter: currentChapter, index}));
  } catch {}
 }

 function rememberScroll() {
  clearTimeout(scrollTimer);
  scrollTimer = undefined;
  if (!verseRows.length || projector.open || picker.open) return;
  // Near either end of a chapter, the browser cannot center the requested verse.
  if (window.scrollY === restoredScrollY) return;
  restoredScrollY = undefined;
  // Keep an explicitly chosen verse while it remains in view.
  const chosen = verseRows[selectedRows[0]?.index]?.row.getBoundingClientRect();
  if (chosen && chosen.bottom > 0 && chosen.top < innerHeight) return;
  const index = verseRows[0].row.getBoundingClientRect().top >= 0 ? undefined :
   verseRows.findIndex(({row}) => row.getBoundingClientRect().bottom >= innerHeight / 2);
  if (index !== readingIndex) rememberPlace(index === -1 ? verseRows.length - 1 : index);
 }

 window.addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(rememberScroll, 180);
 });
 window.addEventListener('pagehide', () => {
  if (scrollTimer) rememberScroll();
 });

 const scriptGlyphs = {'#':'', '$':'', '<':'sch', '`':'ch', '¤':'ck', 'µ':'tt', '{':'ff', '\\':'ll', '~':'tz'};
 const frakturGlyphs = {'¡':'ch', '¿':'ck', '|':'tz'};

 // Map each displayed caret position back to the original German, including
 // legacy-font ligatures and joining marks with no corresponding letter.
 function sourceOffsets(text, display, glyphs) {
  const offsets = [0];
  let sourceIndex = 0;
  for (let i = 0; i < display.length; i++) {
   const glyph = display[i];
   const expansion = glyphs[glyph];
   sourceIndex += expansion !== undefined && glyph !== text[sourceIndex]
    && text.startsWith(expansion, sourceIndex) ? expansion.length : 1;
   offsets.push(sourceIndex);
  }
  return offsets;
 }

 function readSelection(selection) {
  if (!selection || selection.isCollapsed || !selection.rangeCount) return [];
  const range = selection.getRangeAt(0);
  if (!range.intersectsNode(verses)) return [];
  const rows = [];
  for (const [index, {node, text, offsets, number}] of verseRows.entries()) {
   if (!range.intersectsNode(node)) continue;
   const start = range.startContainer === node ? range.startOffset : 0;
   const end = range.endContainer === node ? range.endOffset : node.length;
   const line = text.slice(offsets ? offsets[start] : start, offsets ? offsets[end] : end);
   if (line.trim()) rows.push({index, number, text: line});
  }
  return rows;
 }

 function formatPassage(rows) {
  if (!rows.length) return '';
  const references = [];
  let first = rows[0];
  for (const [position, last] of rows.entries()) {
   const next = rows[position + 1];
   if (next?.index === last.index + 1) continue;
   references.push(first.number === last.number ? first.number : first.number + '-' + last.number);
   first = next;
  }
  const reference = currentBook.name + ' ' + currentChapter + ':' + references.join(',');
  const lines = rows.map(row => exportNumbers.checked ? row.number + ' ' + row.text : row.text);
  return [...lines, reference].join('\n');
 }

 function updateSelectionSummary() {
  const count = selectedRows.length;
  const summary = count ? count + (count === 1 ? ' verse selected' : ' verses selected') : '';
  if (summary !== selectionSummary.textContent) selectionSummary.textContent = summary;
 }

 function updateSelection(rows) {
  const changed = rows.length !== selectedRows.length || rows.some((row, index) =>
   row.index !== selectedRows[index].index || row.text !== selectedRows[index].text);
  selectedRows = rows;
  if (changed && rows.length && rows[0].index !== readingIndex) rememberPlace(rows[0].index);
  // Keep the chapter still while reading. Retire the hint on the next visit.
  if(changed && rows.length>1 && !tip.hidden){
   try{localStorage.setItem(tipKey,'yes')}catch{}
  }
  selectionActions.hidden = !rows.length;
  updateSelectionSummary();
  if (changed) selectionStatus.textContent = '';
 }

 function markVerse(index, selected) {
  const {row, button} = verseRows[index];
  row.toggleAttribute('data-selected', selected);
  button.setAttribute('aria-pressed', String(selected));
  if (selected) clickedVerses.add(index);
  else clickedVerses.delete(index);
 }

 function clearClickedVerses() {
  for (const index of clickedVerses) markVerse(index, false);
  selectionAnchor = null;
 }

 function selectVerse(index) {
  if (selectionAnchor === index && clickedVerses.size === 1) {
   clearClickedVerses();
   return;
  }
  selectionAnchor ??= index;
  const start = Math.min(selectionAnchor, index);
  const end = Math.max(selectionAnchor, index);
  for (const selected of clickedVerses) {
   if (selected < start || selected > end) markVerse(selected, false);
  }
  for (let selected = start; selected <= end; selected++) {
   if (!clickedVerses.has(selected)) markVerse(selected, true);
  }
 }

 function updateReaderSelection() {
  const highlighted = readSelection(window.getSelection());
  if (highlighted.length) clearClickedVerses();
  updateSelection(highlighted.length ? highlighted : verseRows.flatMap(({number, text}, index) =>
   clickedVerses.has(index) ? [{index, number, text}] : []
  ));
 }

 document.addEventListener('selectionchange', updateReaderSelection);
 selectionActions.addEventListener('pointerdown', event => {
  // Keep the browser's text selection when using one of its actions or options.
  if (selectedRows.length && event.target.closest('button, label, input')) event.preventDefault();
 });
 verses.addEventListener('mousedown', event => {
  // Shift-click extends the verse selection instead of creating a text highlight.
  if (selectionAnchor !== null && event.shiftKey && event.target.closest('.bibel-verse-number, .bibel-verse-text')) event.preventDefault();
 });
 exportNumbers.addEventListener('change', () => { selectionStatus.textContent = ''; });

 document.addEventListener('click', event => {
  if (event.target.closest('dialog, #bible-selection-actions, .bibel-verse-number, .bibel-verse-text')) return;
  if (!window.getSelection()?.isCollapsed) return;
  clearClickedVerses();
  updateSelection([]);
 });
 document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !selectedRows.length || picker.open || projector.open) return;
  window.getSelection().removeAllRanges();
  clearClickedVerses();
  updateSelection([]);
 });

 document.addEventListener('copy', event => {
  const selection = window.getSelection();
  const withinPassage = verses.contains(selection?.anchorNode) && verses.contains(selection?.focusNode);
  const typing = document.activeElement?.matches('input:not([type="checkbox"]), textarea, [contenteditable]');
  const passage = withinPassage && !selection.isCollapsed ? formatPassage(readSelection(selection))
   : clickedVerses.size && selection?.isCollapsed && !typing ? formatPassage(selectedRows) : '';
  if (!passage || !event.clipboardData) return;
  event.clipboardData.setData('text/plain', passage);
  event.preventDefault();
 });

 copyButton.addEventListener('click', async () => {
  const text = formatPassage(selectedRows);
  if (!text) return;
  const revision = request;
  try {
   await navigator.clipboard.writeText(text);
  } catch {
   const selection = window.getSelection();
   const range = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
   const focused = document.activeElement;
   const field = document.createElement('textarea');
   field.className = 'visually-hidden';
   field.value = text;
   document.body.append(field);
   field.select();
   let copied = false;
   try { copied = document.execCommand('copy'); } catch {}
   field.remove();
   focused?.focus({preventScroll: true});
   if (range && range.startContainer.isConnected) {
    selection.removeAllRanges();
    selection.addRange(range);
   }
   if (!copied) {
    selectionStatus.textContent = 'Could not copy the text. Highlight it and use your device’s Copy command.';
    return;
   }
  }
  if (revision === request && text === formatPassage(selectedRows)) selectionStatus.textContent = 'Text copied.';
 });

 function openTool(page) {
  const text = formatPassage(selectedRows);
  if (text) location.assign(page + '#bible-text=' + encodeURIComponent(text));
 }
 worksheetButton.addEventListener('click', () => openTool('handwriting-worksheet-generator.html'));
 converterButton.addEventListener('click', () => openTool('text-converter.html'));

 function tile(text, label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn-outline-secondary';
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', action);
  return button;
 }

 for (const [key, label] of Object.entries(sections)) {
  const section = document.createElement('section');
  const title = document.createElement('h3');
  title.textContent = label;
  const group = document.createElement('div');
  group.className = 'bibel-grid';
  group.dataset.section = key;
  for (const book of luther1912Catalog.filter(book => book.section === key)) {
   ordered.push(book);
   const button = tile(book.short, book.name, () => {
    lastBookButton = button;
    showChapterGrid(book);
   });
   button.title = book.name;
   button.lang = 'de';
   bookButtons.set(book.id, button);
   group.append(button);
  }
  section.append(title, group);
  bookGrid.append(section);
 }

 function showBookGrid() {
  pickerTitle.textContent = 'Choose a book';
  bookGrid.hidden = false;
  chapterPanel.hidden = true;
  if (lastBookButton) lastBookButton.focus();
  else {
   picker.scrollTop = 0;
   pickerTitle.focus();
  }
 }

 function showChapterGrid(book) {
  pickerTitle.textContent = book.name + ' · Choose a chapter';
  chapterGrid.replaceChildren(...book.chapters.map(chapter => {
   const button = tile(chapter, 'Chapter ' + chapter, () => {
    picker.close();
    navigate(book.id, chapter);
   });
   if (book === currentBook && chapter === currentChapter) button.setAttribute('aria-current', 'true');
   return button;
  }));
  bookGrid.hidden = true;
  chapterPanel.hidden = false;
  picker.scrollTop = 0;
  pickerTitle.focus();
 }

 locationButton.addEventListener('click', () => {
  lastBookButton = null;
  for (const [id, button] of bookButtons) {
   if (id === currentBook.id) button.setAttribute('aria-current', 'true');
   else button.removeAttribute('aria-current');
  }
  picker.showModal();
  showBookGrid();
 });
 document.getElementById('bible-picker-back').addEventListener('click', showBookGrid);

 function chapterTarget(book, chapter, delta) {
  const chapterIndex = book.chapters.indexOf(chapter);
  const sameBook = book.chapters[chapterIndex + delta];
  if (sameBook) return [book, sameBook];
  const other = ordered[ordered.indexOf(book) + delta];
  if (!other) return null;
  return [other, delta < 0 ? other.chapters.at(-1) : other.chapters[0]];
 }

 function appendVerseText(container, text, node) {
  if (node.data === text) {
   container.append(node);
   return;
  }
  const printed = document.createElement('span');
  printed.setAttribute('aria-hidden', 'true');
  printed.append(node);
  const spoken = document.createElement('span');
  spoken.className = 'visually-hidden';
  spoken.textContent = text;
  container.append(printed, spoken);
 }

 function updateProjectionButtons() {
  const {book, chapter, index, rows, loading, lines, lineIndex} = projection;
  projectorBack.disabled = Boolean(loading || ((!lines || lineIndex === 0) && index === 0 && !chapterTarget(book, chapter, -1)));
  projectorNext.disabled = Boolean(loading || ((!lines || lineIndex === lines.length - 1) && index === rows.length - 1 && !chapterTarget(book, chapter, 1)));
 }

 function projectionLines(readable, encoded) {
  // Measure words as indivisible units, even when they contain syllable hyphens.
  const measure = document.createElement('div');
  measure.className = 'bibel-projector-text bibel-projector-measure';
  measure.setAttribute('aria-hidden', 'true');
  const words = [];
  for (const {0: text, index} of encoded.matchAll(/\S+/g)) {
   const node = document.createElement('span');
   node.textContent = text;
   if (words.length) measure.append(' ');
   measure.append(node);
   words.push({node, start: index, end: index + text.length});
  }
  if (!words.length) return [{start: 0, end: 0, text: '', spoken: ''}];
  projectorText.after(measure);
  const width = measure.getBoundingClientRect().width;
  const lines = [];
  for (const {node, start, end} of words) {
   const rect = node.getBoundingClientRect();
   const line = lines.at(-1);
   if (line && rect.top === line.top) {
    line.end = end;
    line.width = rect.right - line.left;
   } else {
    lines.push({start, end, top: rect.top, left: rect.left, width: rect.width});
   }
  }
  measure.remove();
  const offsets = encoded === readable ? null : sourceOffsets(readable, encoded, projector.dataset.font === 'fraktur' ? frakturGlyphs : scriptGlyphs);
  return lines.map(line => ({
   start: line.start,
   end: line.end,
   text: encoded.slice(line.start, line.end),
   spoken: readable.slice(offsets?.[line.start] ?? line.start, offsets?.[line.end] ?? line.end),
   // A single exceptionally long word may need a smaller size on a narrow display.
   fontSize: width > 1 && line.width > width ? (Number(projectorSize.value) * (width - 1) / line.width) + 'px' : ''
  }));
 }

 function showProjectionLine() {
  const {lines, lineIndex} = projection;
  const line = lines[lineIndex];
  projectorText.style.fontSize = line.fontSize || '';
  projectorText.replaceChildren();
  appendVerseText(projectorText, line.spoken, document.createTextNode(line.text));
  projectorLineCount.textContent = 'Line ' + (lineIndex + 1) + ' of ' + lines.length;
  projectorStage.scrollTop = 0;
  updateProjectionButtons();
 }

 function renderProjection({lastLine = false, offset = 0} = {}) {
  const {book, chapter, index, rows} = projection;
  const [number, source] = rows[index];
  const text = verseText(source);
  const encode = encoders[projector.dataset.font];
  const useMarkedBreaks = projectorSyllables.checked && encode === convertFraktur;
  const separator = useMarkedBreaks ? '\u00ad' : '-';
  const marked = projectorSyllables.checked ? splitGermanSyllables(text, separator) : text;
  const display = useMarkedBreaks ? marked.replaceAll(separator, '-') : marked;
  const converted = encode ? encode(marked) : marked;
  const encoded = useMarkedBreaks ? converted.replaceAll(separator, '-') : converted;
  const reference = book.name + ' ' + chapter + ':' + number;
  if (projectorReference.textContent !== reference) projectorReference.textContent = reference;
  const lineMode = projectorLineMode.checked;
  projector.dataset.lineMode = String(lineMode);
  projectorLineCount.hidden = !lineMode;
  projectorBack.setAttribute('aria-label', lineMode ? 'Back one line' : 'Back one verse');
  projectorNext.setAttribute('aria-label', lineMode ? 'Next line' : 'Next verse');
  projectorStatus.textContent = '';
  if (lineMode) {
   const lines = projectionLines(display, encoded);
   projection.lines = lines;
   projection.lineIndex = lastLine ? lines.length - 1 : Math.max(0, lines.findIndex(line => offset < line.end));
   showProjectionLine();
   projection.lineWidth = projectorText.clientWidth;
   return;
  }
  projection.lines = null;
  projectorText.style.fontSize = '';
  projectorText.replaceChildren();
  appendVerseText(projectorText, text, document.createTextNode(encoded));
  projectorStage.scrollTop = 0;
  updateProjectionButtons();
 }

 function reflowProjection() {
  if (!projector.open || !projection?.lines) return;
  renderProjection({offset: projection.lines[projection.lineIndex].start});
 }

 function updateProjectionSize() {
  const value = projectorSize.value + ' px';
  projector.style.setProperty('--projection-size', projectorSize.value + 'px');
  projectorSizeValue.value = value;
  reflowProjection();
 }

 projectorSize.addEventListener('input', updateProjectionSize);
 projectorSize.addEventListener('change', updateProjectionSize);
 projectorSize.addEventListener('pointerup', () => projectorStage.focus({preventScroll: true}));
 for (const toggle of [projectorSyllables, projectorLineMode]) {
  toggle.addEventListener('change', () => {
   if (!projector.open) return;
   renderProjection();
   projectorStage.focus({preventScroll: true});
  });
 }
 new ResizeObserver(() => {
  if (projection?.lineWidth !== projectorText.clientWidth) reflowProjection();
 }).observe(projectorText);
 document.fonts.addEventListener('loadingdone', reflowProjection);

 projectButton.addEventListener('click', () => {
  const rows = books.get(currentBook.id)?.[currentChapter];
  const index = selectedRows[0]?.index;
  if (!rows?.[index] || projector.open) return;
  const selection = window.getSelection();
  readerRange = selection.isCollapsed ? null : selection.getRangeAt(0).cloneRange();
  projection = {book: currentBook, chapter: currentChapter, index, rows};
  projector.dataset.font = font.value;
  updateProjectionSize();
  projector.showModal();
  renderProjection();
    window.GermanAnalytics?.record('project');
  projectorStage.focus({preventScroll: true});
 });

 async function stepProjection(delta) {
  if (!projection || projection.loading) return;
  const {book, chapter, index, rows, lines, lineIndex} = projection;
  const nextLine = lineIndex + delta;
  if (lines?.[nextLine]) {
   projection.lineIndex = nextLine;
   showProjectionLine();
   return;
  }
  const nextIndex = index + delta;
  if (rows[nextIndex]) {
   projection.index = nextIndex;
   renderProjection({lastLine: delta < 0});
   return;
  }
  const target = chapterTarget(book, chapter, delta);
  if (!target) return;
  const [targetBook, targetChapter] = target;
  const waiting = projection;
  waiting.loading = true;
  updateProjectionButtons();
  try {
   const chapters = await loadBook(targetBook.id);
   if (projection !== waiting || !projector.open) return;
   const targetRows = chapters[targetChapter];
   projection = {book: targetBook, chapter: targetChapter, index: delta < 0 ? targetRows.length - 1 : 0, rows: targetRows};
   renderProjection({lastLine: delta < 0});
  } catch {
   if (projection !== waiting || !projector.open) return;
   waiting.loading = false;
   updateProjectionButtons();
   projectorStatus.textContent = 'Could not load the next passage. Try again.';
  }
 }

 for (const [button, delta] of [[projectorBack, -1], [projectorNext, 1]]) {
  button.addEventListener('click', event => {
   if (event.detail > 0) projectorStage.focus({preventScroll: true});
   stepProjection(delta);
  });
 }
 projector.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const key = event.key && event.key !== 'Unidentified' ? event.key : event.code;
  const paging = key === 'PageUp' || key === 'PageDown';
  if (!paging && event.target.closest('input')) return;
  const backward = key === 'ArrowLeft' || key === 'PageUp';
  const forward = key === 'ArrowRight' || key === 'PageDown'
   || ((key === ' ' || key === 'Space') && !event.target.closest('button'));
  if (!backward && !forward) return;
  event.preventDefault();
  if (!event.repeat) stepProjection(backward ? -1 : 1);
 });

 fullscreenButton.hidden = !document.fullscreenEnabled || !projectorShell.requestFullscreen;
 fullscreenButton.addEventListener('click', async () => {
  try {
   if (document.fullscreenElement === projectorShell) await document.exitFullscreen();
   else await projectorShell.requestFullscreen();
  } catch {
   projectorStatus.textContent = 'Could not change full screen mode.';
  } finally {
   if (projector.open) projectorStage.focus({preventScroll: true});
  }
 });
 document.addEventListener('fullscreenchange', () => {
  fullscreenButton.textContent = document.fullscreenElement === projectorShell ? 'Leave full screen' : 'Full screen';
 });
 projector.addEventListener('close', () => {
  projection = null;
  if (document.fullscreenElement === projectorShell) document.exitFullscreen().catch(() => {});
  if (readerRange && verses.contains(readerRange.startContainer) && verses.contains(readerRange.endContainer)) {
   const selection = window.getSelection();
   selection.removeAllRanges();
   selection.addRange(readerRange);
   updateSelection(readSelection(selection));
  }
  if (selectedRows.length) projectButton.focus({preventScroll: true});
  readerRange = null;
 });

 async function render() {
  clearTimeout(scrollTimer);
  scrollTimer = undefined;
  restoredScrollY = undefined;
  const revision = ++request;
  const book = currentBook;
  const chapter = currentChapter;
  const encode = encoders[font.value];
  heading.textContent = book.name + ' ' + chapter;
  locationButton.textContent = heading.textContent + ' ▾';
  locationButton.lang = 'de';
  previous.disabled = !chapterTarget(book, chapter, -1);
  next.disabled = !chapterTarget(book, chapter, 1);
  verses.dataset.font = font.value;
  status.hidden = books.has(book.id);
  status.textContent = 'Loading chapter…';
  clearClickedVerses();
  verses.replaceChildren();
  verseRows = [];
  updateSelection([]);
  try {
   const chapters = await loadBook(book.id);
   if (revision !== request) return;
   const fragment = document.createDocumentFragment();
   for (const [number, sourceText] of chapters[chapter]) {
    const text = verseText(sourceText);
    const display = encode ? encode(text) : text;
    const row = document.createElement('p');
    row.lang = 'de';
    const numberLabel = document.createElement('sup');
    const verseNumber = document.createElement('button');
    verseNumber.type = 'button';
    verseNumber.className = 'bibel-verse-number';
    verseNumber.textContent = number;
    verseNumber.lang = 'en';
    verseNumber.setAttribute('aria-label', 'Select verse ' + number);
    verseNumber.setAttribute('aria-pressed', 'false');
    numberLabel.append(verseNumber);
    const node = document.createTextNode(display);
    const verseContent = document.createElement('span');
    verseContent.className = 'bibel-verse-text';
    appendVerseText(verseContent, text, node);
    row.append(numberLabel, ' ', verseContent);
    const offsets = encode ? sourceOffsets(text, display, font.value === 'fraktur' ? frakturGlyphs : scriptGlyphs) : null;
    const index = verseRows.length;
    verseRows.push({number, node, text, offsets, row, button: verseNumber});
    row.addEventListener('click', event => {
     const selection = window.getSelection();
     const numberClicked = event.target === verseNumber;
     if (!numberClicked && (!verseContent.contains(event.target) || !selection.isCollapsed)) return;
     if (!selection.isCollapsed) selection.removeAllRanges();
     selectVerse(index);
     updateReaderSelection();
    });
    fragment.append(row);
   }
   verses.replaceChildren(fragment);
   status.hidden = true;
   const target = focusLinkedVerse && linkedVerse !== undefined ?
    verseRows.find(verse => verse.number === linkedVerse) : verseRows[readingIndex];
   rememberPlace(target ? verseRows.indexOf(target) : undefined);
   if (target) {
    const {row, number} = target;
    row.dataset.linkedVerse = String(number);
    row.tabIndex = -1;
    if (focusLinkedVerse) {
     await document.fonts.ready;
     if (revision !== request) return;
     if (linkedVerse !== undefined) row.focus({preventScroll: true});
     row.scrollIntoView({block: 'center', behavior: 'instant'});
     restoredScrollY = window.scrollY;
    }
   }
   focusLinkedVerse = false;
  } catch {
   if (revision !== request) return;
   status.textContent = 'Could not load the chapter. Please reload the page.';
   status.hidden = false;
  }
 }

 function show(bookId, chapter, verse, index) {
  const book = ordered.find(book => book.id === bookId);
  currentBook = book || ordered[0];
  currentChapter = currentBook.chapters.includes(chapter) ? chapter : currentBook.chapters[0];
  linkedVerse = book && currentChapter === chapter ? verse : undefined;
  readingIndex = Number.isInteger(index) && index >= 0 ? index : undefined;
  focusLinkedVerse = linkedVerse !== undefined || readingIndex !== undefined;
  render();
 }

 function showFromHash() {
  if (!location.hash) {
   const place = savedPlace();
   show(place?.book, place?.chapter, undefined, place?.index);
   return;
  }
  const [book, chapter, verse] = location.hash.slice(1).split('/').map(Number);
  show(book, chapter, verse);
 }

 function navigate(book, chapter) {
  // Back should return to the chapter we left, even after the saved place changes.
  if (!location.hash) history.replaceState(history.state, '', '#' + currentBook.id + '/' + currentChapter);
  const hash = '#' + book + '/' + chapter;
  if (location.hash === hash) show(book, chapter);
  else location.hash = hash;
 }

 font.addEventListener('change', render);
 function step(delta) {
  const target = chapterTarget(currentBook, currentChapter, delta);
  if (target) {
   navigate(target[0].id, target[1]);
   heading.focus();
  }
 }
 previous.addEventListener('click', () => step(-1));
 next.addEventListener('click', () => step(1));
 window.addEventListener('hashchange', showFromHash);
 showFromHash();
})();
