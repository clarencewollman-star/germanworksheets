const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
const source = path.join(__dirname, '../outputs/assets/pdf.js');
vm.runInNewContext(fs.readFileSync(source, 'utf8'), {window});
const {worksheetArea} = window.GermanPDF;

// Alternate directions as a mixed workbook would. Margins stay in physical units.
for (const [width, height, left, top] of [
  [612, 792, 54, 36],
  [792, 612, 36, 54],
  [792, 1224, 54, 36],
  [1224, 792, 36, 54],
]) {
  const area = worksheetArea(width, height);
  assert.deepEqual(
    [area.left, area.top, width - area.right, height - area.bottom],
    [left, top, 36, 36],
    `Worksheet margins for ${width} × ${height} pt`
  );
  assert.equal(area.width, width - left - 36);
  assert.equal(area.height, height - top - 36);
  assert.equal(area.centerX, left + area.width / 2);
}
console.log('Portrait and landscape worksheet margins passed.');

// The physical sheet is landscape, but both halves are portrait writing pages.
for (const [width, height] of [[396, 612], [612, 792]]) {
  const area = worksheetArea(width, height, {folded: true});
  assert.deepEqual([area.left, area.top, width - area.right, height - area.bottom], [36, 36, 36, 36]);
}
const {bookletSides} = window.GermanPDF;
assert.throws(() => bookletSides([1, 2, 3]), /multiple of four/);
for (const count of [4, 8, 12, 16, 100]) {
  const pages = Array.from({length: count}, (_, i) => i + 1);
  const sides = bookletSides(pages);
  assert.equal(sides.length, count / 2);
  // Read the right fronts and left backs inwards, then the other halves outwards.
  const folded = [];
  for (let i = 0; i < sides.length; i += 2) folded.push(sides[i][1], sides[i+1][0]);
  for (let i = sides.length - 1; i > 0; i -= 2) folded.push(sides[i][1], sides[i-1][0]);
  assert.deepEqual(folded, pages);
}
console.log('Folded booklet margins and page order passed.');
