(() => {
  'use strict';
  // Verbatim text of slide 1 in Weisen Lieder, with its original embedded
  // recording. The fixed word cues were aligned against the German recording
  // with two independent CTC speech models and checked against note onsets
  // and phrase boundaries in the waveform.
  // The recording repeats "im Himmel wär" at the end of each verse.
  const lyrics = [
    [
      'Ach! wie betrübt sind fromme Seelen',
      'Allhier in dieser Jammerwelt;',
      'Wer kann ihr Leiden all’ erzählen,',
      'Das sie fast stets gefangen hält,',
      'Das schmerzet nun und kränket sehr;',
      'Ach, wer nur bald im Himmel wär’!'
    ],
    [
      'Ich mag mich, wo ich will, hinwenden,',
      'Da seh’ ich nichts denn tausend Not,',
      'Ein jeder hat sein Kreuz in Händen',
      'Und sein bescheiden Tränenbrot,',
      'Und das wird immer mehr und mehr;',
      'Ach wenn ich nur im Himmel wär!'
    ]
  ];
  // [start of each word ... , end of the phrase]. Seconds in the source MP3.
  const timings = [
    [
      [0.48, 1.06, 1.58, 3.41, 4.55, 5.82, 8.29],
      [8.76, 10.46, 10.96, 12.60, 15.34],
      [16.00, 16.60, 17.32, 17.81, 20.28, 20.88, 23.82],
      [24.34, 25.59, 26.14, 26.66, 27.98, 29.70, 31.28],
      [31.93, 32.43, 33.81, 35.08, 36.01, 37.27, 39.38],
      [40.03, 40.61, 41.28, 41.79, 43.10, 43.61, 44.86, 46.53]
    ],
    [
      [53.78, 54.29, 54.95, 55.52, 56.85, 57.95, 58.57, 61.82],
      [62.44, 63.66, 64.38, 64.83, 66.05, 66.64, 67.85, 69.44],
      [70.08, 70.60, 71.83, 73.12, 74.29, 75.10, 75.65, 78.21],
      [78.76, 79.92, 80.58, 82.89, 85.74],
      [86.44, 87.02, 87.67, 88.39, 90.55, 91.31, 91.79, 93.74],
      [94.54, 95.14, 95.86, 96.33, 97.64, 98.22, 99.47, 101.70]
    ]
  ];
  const repeats = [[46.53, 47.14, 49.34, 51.48], [102.22, 102.84, 105.14, 107.64]];
  const cues = [];
  lyrics.forEach((lines, verse) => {
    lines.forEach((line, row) => {
      const words = line.split(' ');
      const times = timings[verse][row];
      if (times.length !== words.length + 1) throw new Error('Missing song timing');
      words.forEach((_, word) => cues.push({
        verse, row, word, start: times[word], end: times[word + 1]
      }));
    });
    const last = lines.at(-1).split(' ').length;
    for (let i = 0; i < 3; i++) {
      cues.push({verse, row: lines.length - 1, word: last - 3 + i,
        start: repeats[verse][i], end: repeats[verse][i + 1]});
    }
  });
  const $ = id => document.getElementById(id);
  const audio = $('song-audio'), player = $('song-player'), sheet = $('song-lyrics');
  const play = $('song-play'), position = $('song-position'), verseSelect = $('song-verse');
  const font = $('song-font');
  const verseStart = [0, 53.6];
  let displayedVerse = -1, activeWord = null, frame = null;
  const encoders = {Fraktur: convertFraktur, Handschrift: convertHandschrift, Hand: convert};
  const timeLabel = value => {
    const seconds = Math.max(0, Math.floor(value));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  };
  function seek(time) {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 111.13;
    audio.currentTime = Math.max(0, Math.min(duration, time));
    sync();
  }
  function render(verse) {
    displayedVerse = verse;
    verseSelect.value = String(verse);
    $('song-verse-label').textContent = 'Verse ' + (verse + 1) + ' of ' + lyrics.length;
    sheet.style.fontFamily = font.value + (font.value === 'Arial' ? ', sans-serif' : ', serif');
    const encode = encoders[font.value] || (value => value);
    sheet.replaceChildren();
    activeWord = null;
    lyrics[verse].forEach((line, row) => {
      const lineEl = document.createElement('div');
      lineEl.className = 'song-line';
      line.split(' ').forEach((value, word) => {
        if (word) lineEl.append(' ');
        const span = document.createElement('span');
        span.className = 'song-word';
        span.dataset.word = row + '-' + word;
        span.setAttribute('aria-label', value);
        span.title = 'Jump to ' + value;
        // Encode each entire word to preserve the custom fonts' joins and final letters.
        span.textContent = encode(value);
        span.addEventListener('click', () => {
          seek(timings[verse][row][word]);
        });
        lineEl.append(span);
      });
      sheet.append(lineEl);
    });
  }
  function sync() {
    const time = audio.currentTime;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 111.13;
    position.value = String(time);
    $('song-time').value = timeLabel(time) + ' / ' + timeLabel(duration);
    const verse = time >= verseStart[1] ? 1 : 0;
    if (displayedVerse !== verse) render(verse);
    const cue = cues.find(item => item.verse === verse && time >= item.start && time < item.end);
    const next = cue ? sheet.querySelector('[data-word="' + cue.row + '-' + cue.word + '"]') : null;
    if (next !== activeWord) {
      activeWord?.classList.remove('is-current');
      activeWord?.removeAttribute('aria-current');
      next?.classList.add('is-current');
      next?.setAttribute('aria-current', 'true');
      activeWord = next;
    }
  }
  function tick() {
    sync();
    frame = audio.paused ? null : requestAnimationFrame(tick);
  }
  function playbackState() {
    play.textContent = audio.paused ? '▶ Play' : 'Ⅱ Pause';
    play.setAttribute('aria-label', audio.paused ? 'Play song' : 'Pause song');
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    tick();
  }
  async function togglePlayback() {
    if (!audio.paused) { audio.pause(); return; }
    try {
      if (audio.ended) seek(0);
      await audio.play();
      $('song-error').hidden = true;
    } catch (error) {
      $('song-error').textContent = 'Unable to play the recording. Please try Play again.';
      $('song-error').hidden = false;
    }
  }
  play.addEventListener('click', togglePlayback);
  $('song-restart').addEventListener('click', () => seek(0));
  verseSelect.addEventListener('change', () => {
    seek(verseStart[Number(verseSelect.value)]);
  });
  font.addEventListener('change', () => { render(displayedVerse); sync(); });
  $('song-speed').addEventListener('change', event => { audio.playbackRate = Number(event.target.value); });
  position.addEventListener('input', () => seek(Number(position.value)));
  audio.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(audio.duration)) position.max = String(audio.duration);
    sync();
  });
  for (const event of ['timeupdate', 'seeking', 'seeked']) audio.addEventListener(event, sync);
  for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, playbackState);
  audio.addEventListener('error', () => {
    $('song-error').textContent = 'Could not load the song recording.';
    $('song-error').hidden = false;
  });
  const full = $('song-fullscreen');
  if (!document.fullscreenEnabled) full.hidden = true;
  full.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await player.requestFullscreen();
    } catch (_) { /* Some browsers disable fullscreen. */ }
  });
  document.addEventListener('fullscreenchange', () => {
    full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  });
  document.addEventListener('keydown', event => {
    if (event.code === 'Space' && !event.repeat &&
        !event.target.closest('button, input, select, textarea, a, [contenteditable], summary')) {
      event.preventDefault();
      togglePlayback();
    }
  });
  render(0);
  sync();
})();
