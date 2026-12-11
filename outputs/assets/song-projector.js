(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const audio = $('song-audio'), player = $('song-player'), sheet = $('song-lyrics');
  const play = $('song-play'), position = $('song-position'), verseSelect = $('song-verse');
  const font = $('song-font'), select = $('song-select');
  const previousSong = $('song-previous'), nextSong = $('song-next');
  const songNumber = item => Number.isSafeInteger(item.songNumber) && item.songNumber > 0 ? item.songNumber : null;
  const songs = Array.isArray(window.GermanWorksheetSongs) ? [...window.GermanWorksheetSongs].sort((a, b) => {
    const first = songNumber(a) ?? Infinity, second = songNumber(b) ?? Infinity;
    return first === second ? 0 : first < second ? -1 : 1;
  }) : [];
  const songTitle = item => {
    const number = songNumber(item);
    if (number === null) return item.title;
    // A supplied title may already include the original song number.
    return new RegExp('^' + number + '(?:\\s|[.\u2013-])').test(item.title)
      ? item.title : number + '. ' + item.title;
  };
  let song = null, lyrics = [], cues = [], verseStart = [];
  let displayedVerse = -1, activeWord = null, frame = null;
  let countedPlayback = false;
  let fitFrame = null;
  const encoders = {Fraktur: convertFraktur, Handschrift: convertHandschrift, Hand: convert};
  const timeLabel = value => {
    const seconds = Math.max(0, Math.floor(value));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  };
  function seek(time) {
    if (!song) return;
    const duration = Number.isFinite(audio.duration) ? audio.duration : song.duration;
    audio.currentTime = Math.max(0, Math.min(duration, time));
    sync();
  }
  function fitLyrics() {
    if (fitFrame !== null) cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => {
      fitFrame = null;
      sheet.style.removeProperty('--song-fit-size');
      sheet.classList.remove('song-lyrics-wrap');
      if (document.fullscreenElement !== player) return;
      const container = sheet.parentElement;
      const style = getComputedStyle(container);
      const available = container.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      if (available <= 0 || !sheet.clientWidth) return;
      const lines = Math.max(1, sheet.children.length);
      // Use the actual available width and height, including the chosen font.
      // Preserve musical line breaks whenever possible instead of applying a fixed vw cap.
      const fits = size => {
        sheet.style.setProperty('--song-fit-size', size + 'px');
        return sheet.offsetHeight <= available - 4 && sheet.scrollWidth <= sheet.clientWidth + 1;
      };
      let low = 14, high = Math.max(low, Math.floor((available - 4) / (lines * 1.27)));
      if (!fits(low)) sheet.classList.add('song-lyrics-wrap');
      let best = low;
      while (low <= high) {
        const size = Math.floor((low + high) / 2);
        if (fits(size)) { best = size; low = size + 1; }
        else high = size - 1;
      }
      sheet.style.setProperty('--song-fit-size', best + 'px');
    });
  }
  function render(verse) {
    displayedVerse = verse;
    verseSelect.value = String(verse);
    $('song-verse-label').textContent = 'Verse ' + (verse + 1) + ' of ' + lyrics.length;
    sheet.style.fontFamily = font.value + (font.value === 'Arial' ? ', sans-serif' : ', serif');
    sheet.style.setProperty('--song-line-count', String(lyrics[verse].length));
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
          const cue = cues.find(item => item.verse === verse && item.row === row && item.word === word);
          if (cue) seek(cue.start);
        });
        lineEl.append(span);
      });
      sheet.append(lineEl);
    });
    fitLyrics();
    document.fonts.ready.then(fitLyrics);
  }
  function sync() {
    if (!song) return;
    const time = audio.currentTime;
    const duration = Number.isFinite(audio.duration) ? audio.duration : song.duration;
    position.value = String(time);
    $('song-time').value = timeLabel(time) + ' / ' + timeLabel(duration);
    let verse = 0;
    for (let i = 1; i < verseStart.length && time >= verseStart[i]; i++) verse = i;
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
    if (!song) return;
    if (!audio.paused) { audio.pause(); return; }
    const requestedSong = song;
    try {
      if (audio.ended) seek(0);
      await audio.play();
      $('song-error').hidden = true;
    } catch (error) {
      if (song !== requestedSong) return;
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
  position.addEventListener('input', () => seek(Number(position.value)));
  audio.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(audio.duration)) position.max = String(audio.duration);
    sync();
  });
  for (const event of ['timeupdate', 'seeking', 'seeked']) audio.addEventListener(event, sync);
  for (const event of ['play', 'pause', 'ended']) audio.addEventListener(event, playbackState);
  audio.addEventListener('playing', () => {
    if (!countedPlayback) {
      countedPlayback = true;
      window.GermanAnalytics?.record('song_play');
    }
  });
  audio.addEventListener('ended', () => { countedPlayback = false; });
  audio.addEventListener('error', () => {
    $('song-error').textContent = 'Could not load the song recording.';
    $('song-error').hidden = false;
  });
  const full = $('song-fullscreen');
  const stage = sheet.closest('.song-stage');
  const settings = $('song-settings'), settingsToggle = $('song-settings-toggle');
  function setSettings(open) {
    settings.hidden = !open;
    player.classList.toggle('song-settings-open', open);
    settingsToggle.setAttribute('aria-expanded', String(open));
    if (!open && document.fullscreenElement === player) stage.focus({preventScroll:true});
    fitLyrics();
  }
  settingsToggle.addEventListener('click', () => setSettings(settings.hidden));
  if (!document.fullscreenEnabled) full.hidden = true;
  full.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        setSettings(false);
        await player.requestFullscreen();
      }
    } catch (_) { /* Some browsers disable fullscreen. */ }
  });
  document.addEventListener('fullscreenchange', () => {
    full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    if (document.fullscreenElement === player) setSettings(false);
    fitLyrics();
  });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fitLyrics).observe(sheet.parentElement);
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const key = event.key && event.key !== 'Unidentified' ? event.key : event.code;
    const target = event.target instanceof Element ? event.target : null;
    const editing = target?.closest('input, select, textarea, [contenteditable]');
    const paging = key === 'PageDown' || key === 'PageUp';
    const presenting = document.fullscreenElement === player;
    const forwards = key === 'ArrowRight' || key === 'PageDown' || (presenting && key === 'ArrowDown');
    const backwards = key === 'ArrowLeft' || key === 'PageUp' || (presenting && key === 'ArrowUp');
    if ((forwards || backwards) && (!editing || (paging && document.fullscreenElement === player))) {
      event.preventDefault();
      if (!event.repeat) {
        if (backwards) stepSong(-1);
        else if (audio.paused && !audio.ended) togglePlayback();
        else stepSong(1);
      }
      return;
    }
    if (key === 'MediaPlayPause' || ((key === ' ' || key === 'Space' || key === 'Enter') &&
        !target?.closest('button, input, select, textarea, a, [contenteditable], summary'))) {
      event.preventDefault();
      if (!event.repeat) togglePlayback();
    }
  });
  function stepSong(delta) {
    if (!song) return;
    const following = songs[songs.indexOf(song) + delta];
    if (following) selectSong(following.id);
  }
  function selectSong(id) {
    const selected = songs.find(value => value.id === id);
    if (!selected) return;
    audio.pause();
    countedPlayback = false;
    song = selected;
    lyrics = song.lyrics;
    cues = song.cues;
    verseStart = [0, ...song.verseStart.slice(1)];
    select.value = song.id;
    const index = songs.indexOf(song);
    const preceding = songs[index - 1], following = songs[index + 1];
    previousSong.disabled = !preceding;
    previousSong.title = preceding ? songTitle(preceding) : 'First song in the list';
    nextSong.disabled = !following;
    nextSong.title = following ? songTitle(following) : 'Last song in the list';
    $('song-title').textContent = songTitle(song);
    const picture = $('song-image');
    picture.hidden = !song.image;
    if (song.image) picture.src = song.image;
    else picture.removeAttribute('src');
    const credit = $('song-art-credit'), attribution = song.imageCredit;
    credit.hidden = !attribution;
    if (attribution) {
      credit.href = attribution.source;
      credit.title = attribution.title + ' — ' + attribution.artist;
      picture.title = attribution.title + ' — ' + attribution.artist;
    } else {
      credit.removeAttribute('href');
      credit.removeAttribute('title');
      picture.removeAttribute('title');
    }
    verseSelect.replaceChildren(...lyrics.map((_, verse) => new Option(String(verse + 1), String(verse))));
    $('song-error').hidden = true;
    position.max = String(song.duration);
    position.value = '0';
    audio.src = song.audio;
    audio.load();
    displayedVerse = -1;
    render(0);
    playbackState();
  }
  if (Array.isArray(songs) && songs.length) {
    select.replaceChildren(...songs.map(item => new Option(songTitle(item), item.id)));
    select.addEventListener('change', () => selectSong(select.value));
    previousSong.addEventListener('click', () => stepSong(-1));
    nextSong.addEventListener('click', () => stepSong(1));
    const id = new URLSearchParams(location.search).get('song');
    selectSong(songs.some(item => item.id === id) ? id : songs[0].id);
  } else {
    $('song-error').textContent = 'No songs have been added.';
    $('song-error').hidden = false;
    play.disabled = true;
  }
})();
