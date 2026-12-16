import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const dbPath = path.join(rootDir, 'src', 'data', 'spellsData.json');
const publicDir = path.join(rootDir, 'public');

const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));

/** @type {Array<{ icon: string, wikiFile: string, label: string }>} */
const entries = [];

for (const book of db.books) {
  if (book.icon && book.wikiFile) {
    entries.push({ icon: book.icon, wikiFile: book.wikiFile, label: book.name });
  }
  if (book.familiar?.icon && book.familiar?.wikiFile) {
    entries.push({
      icon: book.familiar.icon,
      wikiFile: book.familiar.wikiFile,
      label: `Familiar: ${book.familiar.name}`,
    });
  }
  for (const spell of book.spells) {
    if (spell.icon && spell.wikiFile) {
      entries.push({ icon: spell.icon, wikiFile: spell.wikiFile, label: spell.name });
    }
  }
}

const uniqueWikiFiles = [...new Set(entries.map((e) => e.wikiFile))];
const wikiUrlMap = new Map();

// Query Fandom MediaWiki API in batches of 40 titles
for (let i = 0; i < uniqueWikiFiles.length; i += 40) {
  const batch = uniqueWikiFiles.slice(i, i + 40);
  const titlesParam = batch.map((name) => `File:${name}`).join('|');
  const apiUrl = `https://arcanists.fandom.com/api.php?action=query&titles=${encodeURIComponent(
    titlesParam
  )}&prop=imageinfo&iiprop=url&format=json`;

  const res = await fetch(apiUrl, {
    headers: { 'User-Agent': 'ArcanistsSpellbookBuilder/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Wiki API error ${res.status} on batch ${i}`);
  }
  const data = await res.json();

  // Map normalized titles back
  const normalizedMap = new Map();
  for (const n of data.query?.normalized ?? []) {
    normalizedMap.set(n.to, n.from);
  }

  for (const page of Object.values(data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    if (!info?.url) {
      console.warn(`Missing imageinfo URL for ${page.title}`);
      continue;
    }
    const rawTitle = normalizedMap.get(page.title) ?? page.title;
    const fileKey = rawTitle.replace(/^File:/, '');
    wikiUrlMap.set(fileKey, info.url);
    wikiUrlMap.set(page.title.replace(/^File:/, ''), info.url);
  }
}

let downloaded = 0;
let missing = [];

for (const entry of entries) {
  const relPath = entry.icon.replace(/^\//, '');
  const destPath = path.join(publicDir, relPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });

  const url = wikiUrlMap.get(entry.wikiFile);
  if (!url) {
    missing.push(`${entry.label} (${entry.wikiFile})`);
    continue;
  }

  const originalUrl = url.includes('?') ? `${url}&format=original` : `${url}?format=original`;
  const imgRes = await fetch(originalUrl, {
    headers: { 'User-Agent': 'ArcanistsSpellbookBuilder/1.0' },
  });
  if (!imgRes.ok) {
    missing.push(`${entry.label} (${entry.wikiFile}) -> HTTP ${imgRes.status}`);
    continue;
  }

  const buf = Buffer.from(await imgRes.arrayBuffer());
  if (buf.length === 0) {
    missing.push(`${entry.label} (${entry.wikiFile}) -> empty file`);
    continue;
  }
  fs.writeFileSync(destPath, buf);
  downloaded += 1;
}

console.log(`Downloaded ${downloaded}/${entries.length} icons into public/icons/`);
if (missing.length > 0) {
  console.error('Missing icons:', missing);
  process.exit(1);
}
