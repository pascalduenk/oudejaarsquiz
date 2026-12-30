import { qrMatrix } from '../js/qr.js'; import { writeFileSync } from 'node:fs';
const T = ['A', 'https://voorbeeld.github.io/oudejaarsquiz/#K7XM2P', 'https://voorbeeld.github.io/' + 'x'.repeat(60), 'https://voorbeeld.github.io/' + 'y'.repeat(150)];
writeFileSync(process.argv[2], JSON.stringify(T.map(t => ({ t, m: qrMatrix(t).map(r => r.map(Number)) }))));
