// Each level fills eight three-card sheets. Capitalized forms are separate cards.
const sightWordLevels = {
 '1': [
  'die', 'der', 'das', 'Die', 'Der', 'Das',
  'ich', 'du', 'ist', 'Ich', 'Du', 'und',
  'er', 'es', 'da', 'Da', 'am', 'an',
  'in', 'im', 'ein', 'In', 'Im', 'Ein'
 ],
 '2': [
  'meine', 'deine', 'diese', 'mein', 'dein', 'Mein',
  'dem', 'den', 'eine', 'Eine', 'sind', 'Sind',
  'wir', 'wie', 'uns', 'Wir', 'Wie', 'zu',
  'von', 'vor', 'auf', 'hat', 'hast', 'haben'
 ],
 '3': [
  'immer', 'wieder', 'heute', 'sein', 'hier', 'sehr',
  'nicht', 'auch', 'noch', 'schon', 'kann', 'muss',
  'geht', 'kommt', 'mehr', 'alle', 'viele', 'jetzt',
  'über', 'aber', 'oder', 'dann', 'weil', 'wenn'
 ],
 '4': [
  'manchmal', 'plötzlich', 'vielleicht', 'morgen', 'gestern', 'später',
  'zurück', 'zuerst', 'zusammen', 'natürlich', 'endlich', 'überall',
  'zwischen', 'hinter', 'neben', 'unter', 'durch', 'weiter',
  'können', 'müssen', 'wollen', 'sollen', 'werden', 'bleiben'
 ]
};
const sightLevel = document.getElementById('sight-level');
for (const [level,words] of Object.entries(sightWordLevels)) {
 const examples=words.slice(0,level==='4'?2:3).join(', ');
 sightLevel.add(new Option('Level '+level+' · '+examples,level));
}
const sightWords = Object.values(sightWordLevels).flat();
sightLevel.add(new Option('All levels · '+sightWords.length+' cards','all'));
function selectedSightWords(){
 return sightLevel.value==='all'?sightWords:sightWordLevels[sightLevel.value];
}
