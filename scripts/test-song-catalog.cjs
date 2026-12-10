const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../outputs');
const catalog = fs.readFileSync(path.join(root, 'assets/song-catalog.js'), 'utf8').trim();
const prefix = 'window.GermanWorksheetSongs = ';
assert.ok(catalog.startsWith(prefix) && catalog.endsWith(';'));
const songs = JSON.parse(catalog.slice(prefix.length, -1));
assert.ok(songs.length > 0);
const ids = new Set();
for (const song of songs) {
  assert.match(song.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(!ids.has(song.id)); ids.add(song.id);
  assert.ok(song.title && song.duration > 0);
  if ('songNumber' in song) {
    assert.ok(Number.isSafeInteger(song.songNumber) && song.songNumber > 0, song.id + ': invalid source song number');
  }
  for (const asset of [song.audio, song.image].filter(Boolean)) {
    assert.ok(asset.startsWith('assets/songs/'));
    assert.ok(!asset.includes('..'));
    assert.ok(fs.statSync(path.join(root, asset)).size > 0);
  }
  if (song.imageCredit) {
    assert.ok(song.image && song.imageCredit.title && song.imageCredit.artist);
    assert.match(song.imageCredit.source, /^https:\/\/hdl\.handle\.net\/10113\/POM\d{8}$/);
    assert.match(song.imageCredit.license, /Public domain/);
  }
  assert.equal(song.verseStart.length, song.lyrics.length);
  assert.ok(song.verseStart.every((start, i) => Number.isFinite(start) &&
    start >= 0 && start < song.duration && (!i || start > song.verseStart[i - 1])));
  const words = new Set(), heard = new Set();
  song.lyrics.forEach((verse, v) => verse.forEach((line, r) =>
    line.split(' ').forEach((_, w) => words.add([v, r, w].join(':')))));
  let end = 0, verse = 0;
  for (const cue of song.cues) {
    const key = [cue.verse, cue.row, cue.word].join(':');
    assert.ok(words.has(key), song.id + ': unknown word ' + key);
    heard.add(key);
    assert.ok(cue.start >= end && cue.end > cue.start && cue.end <= song.duration,
      song.id + ': invalid cue ' + key);
    assert.ok(cue.verse >= verse);
    assert.ok(cue.start >= song.verseStart[cue.verse]);
    assert.ok(cue.verse === song.verseStart.length - 1 || cue.end <= song.verseStart[cue.verse + 1]);
    end = cue.end; verse = cue.verse;
  }
  assert.deepEqual(heard, words, song.id + ': missing word cue');
}
console.log('Verified ' + songs.length + ' songs and ' +
  songs.reduce((sum, song) => sum + song.cues.length, 0) + ' fixed word cues.');
