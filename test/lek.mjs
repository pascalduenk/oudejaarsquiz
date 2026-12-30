// Controleert dat geen enkel antwoord of vraag in de bestanden staat die naar GitHub gaan: node test/lek.mjs PAKKET
import { readFileSync } from 'node:fs'; import { execSync } from 'node:child_process'; import { allQuestions } from '../js/parse.js'; import { norm } from '../js/grade.js';
const quiz = JSON.parse(readFileSync(process.argv[2], 'utf8')).quiz, W = new Set();
for (const q of allQuestions(quiz)) { for (const s of [q.answer, q.title, q.artist, q.note, q.text, ...(q.ok || []), ...(q.options || []), q.value && String(q.value), q.value && q.value.toLocaleString('nl-NL')].filter(Boolean)) for (const d of String(s).split('+')) if (norm(d).length > 3) W.add(norm(d)); for (const n of (q.text + ' ' + (q.answer || '')).match(/(?<=\s)[A-Z][a-zé]{3,}/g) || []) W.add(norm(n)); }
W.delete(norm('Raad het nummer: wat is de titel, en wie is de artiest?')); for (const w of ['welk', 'welke', 'waar', 'waarom', 'zette', 'haar', 'onderweg', 'nederland', 'nederlandse', 'olympische']) W.delete(w);
const F = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' }).split('\n').filter(Boolean); let n = 0;
for (const f of F) { const t = ' ' + norm(readFileSync(f, 'utf8')) + ' '; for (const w of W) if (t.includes(' ' + w + ' ')) { n++; console.log('LEK?', f, '->', w); } }
console.log(`${F.length} bestanden, ${W.size} woorden gecontroleerd, ${n} treffers`); console.log(F.join(' '));
