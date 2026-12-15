// Bygger søgeindekset med Pagefind efter `astro build` og tjekker det.
// Scriptet kører som en del af `npm run build`.
//
// Kun indholdet i <main data-pagefind-body> kommer i søgningen. Hvilke sider
// der har det, står i src/lib/soegning.ts. Scriptet stopper buildet, hvis
// - en side ikke kommer i søgningen uden at stå på listen IKKE_SOEGBARE
//   herunder, eller en side på listen alligevel kommer med
// - en side i søgningen mangler en titel, linjen under titlen eller en type
// - Pagefind melder en fejl, eller indekset ikke har alle siderne.

import { readdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pagefind from 'pagefind';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const UDDATA = path.join(DIST, 'pagefind');

/** Sider, der ikke skal i søgningen: fejlsiden, søgesiden og lister over andre sider. */
const IKKE_SOEGBARE = new Set([
  '404.html',
  'index.html',
  'fag/index.html',
  'vaerktoejer/index.html',
  'studieteknik/index.html',
  'soeg/index.html',
]);

/**
 * Ting, Pagefind ikke skal læse som tekst, ud over dem, der er mærket med
 * data-pagefind-ignore i HTML'en: formlerne (KaTeX skriver både MathML og
 * HTML, og det giver rod i uddragene), teksten, der vises, mens et værktøj
 * henter, og teksten til browsere uden JavaScript.
 */
const UDELAD = ['.katex', '.vaerktoej-henter', 'noscript'];

async function findHtml(mappe) {
  const filer = [];
  for (const indgang of await readdir(mappe, { withFileTypes: true })) {
    const fuld = path.join(mappe, indgang.name);
    if (indgang.isDirectory()) filer.push(...(await findHtml(fuld)));
    else if (indgang.name.endsWith('.html')) filer.push(fuld);
  }
  return filer;
}

async function findes(fil) {
  try {
    return (await stat(fil)).isFile();
  } catch {
    return false;
  }
}

const fejl = [];
await rm(UDDATA, { recursive: true, force: true });

const sider = [];
const udeladte = [];
for (const fil of await findHtml(DIST)) {
  const relativ = path.relative(DIST, fil).split(path.sep).join('/');
  const html = await readFile(fil, 'utf8');
  const antalKroppe = (html.match(/\sdata-pagefind-body[\s>=]/g) ?? []).length;
  const soegbar = antalKroppe > 0;
  if (antalKroppe > 1) fejl.push(`${relativ}: data-pagefind-body står ${antalKroppe} gange`);
  if (IKKE_SOEGBARE.has(relativ)) {
    if (soegbar) fejl.push(`${relativ}: siden står på listen IKKE_SOEGBARE, men kommer alligevel i søgningen`);
    udeladte.push(relativ);
    continue;
  }
  if (!soegbar) {
    fejl.push(
      `${relativ}: siden kommer ikke i søgningen. Giv den en type i soegetype() i src/lib/soegning.ts, ` +
        'eller skriv den på listen IKKE_SOEGBARE i scripts/byg-soegning.mjs.',
    );
    continue;
  }
  if (!/\sdata-pagefind-filter="type"/.test(html)) fejl.push(`${relativ}: siden har ingen type i søgningen`);
  sider.push({ relativ, html });
}

for (const relativ of IKKE_SOEGBARE) {
  if (!udeladte.includes(relativ)) fejl.push(`${relativ} står på listen IKKE_SOEGBARE, men findes ikke. Fjern den fra listen.`);
}

const { index, errors: oprettelsesfejl } = await pagefind.createIndex({ excludeSelectors: UDELAD });
fejl.push(...oprettelsesfejl.map((f) => `Pagefind: ${f}`));
if (!index) {
  console.error(`Søgeindekset kunne ikke bygges:\n- ${fejl.join('\n- ')}`);
  process.exit(1);
}

for (const side of sider) {
  const { errors, file } = await index.addHTMLFile({ sourcePath: side.relativ, content: side.html });
  fejl.push(...errors.map((f) => `${side.relativ}: Pagefind: ${f}`));
  if (!file) continue;
  if (!file.meta.title?.trim()) fejl.push(`${side.relativ}: siden har ingen titel (<h1>) i søgningen`);
  if (!file.meta.info?.trim()) fejl.push(`${side.relativ}: siden har ingen linje under titlen i søgningen`);
  if (file.uniqueWords === 0) fejl.push(`${side.relativ}: Pagefind fandt ingen ord på siden`);
}

const { errors: skrivefejl } = await index.writeFiles({ outputPath: UDDATA });
fejl.push(...skrivefejl.map((f) => `Pagefind: ${f}`));
await pagefind.close();

// Indekset skal være skrevet og have alle siderne
if (!(await findes(path.join(UDDATA, 'pagefind.js')))) fejl.push('dist/pagefind/pagefind.js blev ikke skrevet');
let antal = 0;
try {
  const indgang = JSON.parse(await readFile(path.join(UDDATA, 'pagefind-entry.json'), 'utf8'));
  antal = Object.values(indgang.languages ?? {}).reduce((sum, sprog) => sum + (sprog.page_count ?? 0), 0);
  const sprog = Object.keys(indgang.languages ?? {});
  if (sprog.join() !== 'da') fejl.push(`Søgeindekset skal kun være på dansk, men har sprogene: ${sprog.join(', ')}`);
} catch (e) {
  fejl.push(`dist/pagefind/pagefind-entry.json kunne ikke læses: ${e.message}`);
}
if (antal !== sider.length) fejl.push(`Søgeindekset har ${antal} sider, men der er ${sider.length} søgbare sider`);

if (fejl.length > 0) {
  console.error(`Fejl i søgningen:\n- ${fejl.join('\n- ')}`);
  process.exit(1);
}
console.log(`Søgning OK: ${sider.length} sider i indekset, ${udeladte.length} sider er udeladt med vilje.`);
