// Extracts the content embedded in the owner-supplied GospelAI design export.
// Usage: node scripts/import-reference.cjs <path-to-export.html>
// Writes bundled translations, study material and daily photos to assets/, and
// downloadable author packages to generated-artifacts/library/.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

const source = fs.readFileSync(process.argv[2], 'utf8');
const root = path.join(__dirname, '..');
const unpack = text => JSON.parse(zlib.gunzipSync(Buffer.from(text, 'base64')));
// Reads the JavaScript literal that follows `prefix`, without running the page.
function literal(prefix) {
  const start = source.indexOf(prefix);
  if (start < 0) throw new Error(`Missing ${prefix}`);
  let i = start + prefix.length, depth = 0, quote = '';
  const from = i;
  for (; i < source.length; i++) {
    const c = source[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[' || c === '{') depth++;
    else if ((c === ']' || c === '}') && --depth === 0) break;
  }
  return vm.runInNewContext(`(${source.slice(from, i + 1)})`, {});
}
const write = (file, data) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), data);
};
const gz = value => zlib.gzipSync(JSON.stringify(value), { level: 9 });

// Bible translations (KJV already ships as SQLite): [book][chapter]{verse:text}
const codes = ['BSB', 'WEBBE', 'MSB', 'ASV', 'YLT'];
const books = literal('const packed=').map(unpack);
codes.forEach((code, t) => write(`assets/content/bible-${code.toLowerCase()}.dat`, gz(books.map(chapters =>
  chapters.map(verses => Object.fromEntries(verses.flatMap((row, v) => row && row[t] ? [[v + 1, row[t]]] : [])))))));

const [noteSets, introSets, articleSets, storySet] = literal('const [noteSets,introSets,articleSets,storySet,pictures,preview]=');
write('assets/content/study-notes.dat', gz(noteSets.map(unpack)));
write('assets/content/study-intros.dat', gz(introSets.map(unpack)));
write('assets/content/study-articles.dat', gz(articleSets.map(unpack)));
write('assets/content/study-stories.dat', gz(unpack(storySet)));

const places = literal('const landscapes=');
const photos = Object.entries(places).map(([id, [data, name, credit, url, licence, licenceUrl]]) => {
  write(`assets/images/day/${id}.webp`, Buffer.from(data, 'base64'));
  return { id, name, credit, url, licence, licenceUrl };
});
const verses = literal('const dailySet=').map(([book, chapter, verse, list]) =>
  ({ book: book + 1, chapter, verse, photos: list.split(' ') }));
write('constants/dailyPhotos.json', JSON.stringify({ photos, verses }, null, 1) + '\n');
write('constants/dailyPhotoAssets.ts', `export const DAILY_PHOTOS: Record<string, number> = {\n${photos.map(p =>
  `  '${p.id}': require('@/assets/images/day/${p.id}.webp'),`).join('\n')}\n};\n`);

// Author works. rows: [id, work, title, bookIndex, chapter, gzip paragraphs]
const at = source.indexOf('const [faces,libraryRows]=');
if (at < 0) throw new Error('Missing library rows');
const [faces, rows] = literal('const [faces,libraryRows]=');
const people = literal('const people=');
const works = literal('const works=');
const portraitNames = ['matthew-henry', 'jc-ryle', 'john-calvin', 'charles-spurgeon', 'aw-tozer',
  'martin-luther', 'dl-moody', 'fb-meyer', 'john-gill'];
const portraits = faces.map(([data, file], i) => {
  const match = /^data:image\/(\w+);base64,(.*)$/.exec(data);
  // The three portraits already in the app are left as they are.
  if (![0, 3, 8].includes(i)) write(`assets/images/author-${portraitNames[i]}.jpg`, Buffer.from(match[2], 'base64'));
  return { name: people[i][0], years: people[i][1], bio: people[i][2], file, type: match[1] };
});
write('constants/authorProfiles.json', JSON.stringify(portraits, null, 1) + '\n');

const editions = [
  [1, 'ryle-gospels'], [2, 'calvin-commentaries'], [5, 'spurgeon-checkbook'], [6, 'luther-galatians'],
  [7, 'moody-overcoming'], [8, 'meyer-holiest'], [9, 'meyer-homily'],
];
const manifest = require('../constants/libraryManifest.json');
for (const [index, id] of editions) {
  const [person, title, edition, sourceUrl] = works[index];
  const sections = rows.filter(row => row[1] === index).map(([rowId, , heading, book, chapter, text]) => {
    const section = {
      id: `r${rowId}`, title: heading, sourceUrl,
      attribution: `${people[person][0]} · ${title} (${edition})`,
      paragraphs: unpack(text).filter(p => p.trim()),
    };
    if (book >= 0 && chapter > 0) section.scripture = { book: book + 1, chapter };
    return section;
  });
  const revision = `reference-${id}-1`;
  const data = Buffer.from(JSON.stringify({ schema: 1, workId: id, revision,
    notices: [`${title}. ${edition}. Source: ${sourceUrl}`], sections }));
  write(`generated-artifacts/library/${id}.json`, data);
  manifest[id] = { revision, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), sections: sections.length };
  console.log(id, sections.length, data.length);
}
write('constants/libraryManifest.json', JSON.stringify(manifest, null, 2) + '\n');
