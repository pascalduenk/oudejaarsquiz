import { readFileSync } from 'node:fs'; import { parseNote, allQuestions } from '../js/parse.js';
const z = parseNote(readFileSync(process.argv[2], 'utf8')); console.log(z.title, z.rounds.map(r => r.questions.length), 'reserve', z.reserve.length);
for (const q of allQuestions(z)) console.log(q.id, q.type, '|', q.answer ?? q.title + ' / ' + q.artist, '|', q.correct ?? '', q.order ?? '', q.value ?? '', JSON.stringify(q.unit ?? ''), '|', q.note);
