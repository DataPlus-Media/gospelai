// Local-only checks for bundled reference content and non-destructive highlighting.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const zlib = require('node:zlib');
const ts = require('typescript');
const store = new Map();
const storage = { getItem: async key => store.get(key) ?? null, setItem: async (key, value) => { store.set(key, value); } };
function load(path, deps) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 } }).outputText, { exports, require: name => deps[name] });
  return exports;
}
const books = load('constants/bibleBooks.ts', {});
const api = load('utils/highlights.ts', { '@react-native-async-storage/async-storage': { default: storage }, '@/constants/bibleBooks': books });
async function main() {
  assert.equal(Object.keys(api.HIGHLIGHT_COLORS).length, 6);
  store.set('legacy.user.data', 'untouched');
  const one = { id: 'bible:John:3:16', color: 'Mint', text: 'First', reference: 'John 3:16', book: 'John' };
  const two = { id: 'author:henry:section:0', color: 'Peach', text: 'Second', reference: 'Henry', work: 'henry' };
  await Promise.all([api.saveHighlight(one), api.saveHighlight(two)]);
  assert.equal((await api.getHighlights()).length, 2, 'concurrent writes retain both selections');
  await api.saveHighlight({ ...one, color: 'Blue' });
  assert.equal((await api.getHighlights()).find(row => row.id === one.id).color, 'Blue');
  await api.saveHighlight(one, true);
  assert.equal((await api.getHighlights()).length, 1);
  assert.equal(store.get('legacy.user.data'), 'untouched');
  assert.equal(api.highlightBook('1 John 3:16'), '1 John');
  assert.equal(api.highlightBook('John 3 · Chapter introduction'), 'John');
  for (const translation of ['bsb', 'webbe', 'msb', 'asv', 'ylt']) {
    const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(`assets/content/bible-${translation}.dat`)));
    assert.equal(data.length, 66);
    assert.ok(data[42][2][16], `${translation}: canonical John 3:16`);
  }
  const stories = JSON.parse(zlib.gunzipSync(fs.readFileSync('assets/content/study-stories.dat')));
  assert.equal(stories.length, 50);
  assert.ok(stories.every(row => row[2].length && row[2].every(frame => /^\d{2}-\d{2}$/.test(frame[0]))));
  console.log('PASS six colours, concurrent local persistence, recolour/removal, legacy storage isolation, Bible book identities, five translations and all 50 illustrated stories');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
