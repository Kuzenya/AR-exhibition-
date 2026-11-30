#!/usr/bin/env node
/**
 * Генератор каталога AR-выставки.
 *
 * Сканирует папку models/ и собирает data/catalog.json:
 *   - каждый файл <slug>.glb становится экспонатом каталога;
 *   - описание читается из одноимённого файла <slug>.txt.
 *
 * Формат <slug>.txt (все поля, кроме «Название», необязательны):
 *
 *   Название: Спираль времени
 *   Автор: Елена Верткова
 *   Год: 2023
 *   Материал: белый мрамор
 *
 *   Описание: Текст описания работы. Можно писать
 *   в несколько строк и абзацев — всё до конца файла
 *   попадёт в поле описания.
 *
 * Запуск:  node tools/generate-catalog.mjs
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MODELS_DIR = join(ROOT, 'models');
const OUT_FILE = join(ROOT, 'data', 'catalog.json');

const KEY_MAP = {
  'название': 'title', 'title': 'title',
  'автор': 'author', 'author': 'author',
  'год': 'year', 'year': 'year',
  'материал': 'material', 'material': 'material',
  'описание': 'description', 'description': 'description',
};

function parseDescription(text) {
  const meta = {};
  let currentKey = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const m = rawLine.match(/^([A-Za-zА-Яа-яЁё]+)\s*:\s*(.*)$/);
    const key = m && KEY_MAP[m[1].toLowerCase()];
    if (key) {
      currentKey = key;
      meta[key] = m[2].trim();
    } else if (currentKey === 'description' || (currentKey && meta[currentKey] && rawLine.trim())) {
      // продолжение многострочного значения (для описания сохраняем абзацы)
      if (currentKey === 'description') {
        meta.description += rawLine.trim() ? ' ' + rawLine.trim() : '\n\n';
      }
    } else if (rawLine.trim() && currentKey === null) {
      // текст до первого ключа игнорируем
    }
  }
  return meta;
}

function titleFromSlug(slug) {
  return slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const files = readdirSync(MODELS_DIR);
const glbs = files.filter((f) => f.toLowerCase().endsWith('.glb')).sort();
const sculptures = [];
const warnings = [];

for (const file of glbs) {
  const slug = file.replace(/\.glb$/i, '');
  const txtPath = join(MODELS_DIR, `${slug}.txt`);
  let meta = {};
  try {
    meta = parseDescription(readFileSync(txtPath, 'utf8'));
  } catch {
    warnings.push(`⚠ ${file}: нет файла описания ${slug}.txt — использованы значения по умолчанию`);
  }
  sculptures.push({
    id: slug,
    title: meta.title || titleFromSlug(slug),
    author: meta.author || 'Автор не указан',
    year: meta.year || '',
    material: meta.material || '',
    description: (meta.description || 'Описание работы пока не добавлено.').trim(),
    model: `models/${file}`,
  });
}

const catalog = {
  title: 'AR-выставка авторских 3D-скульптур',
  generatedAt: new Date().toISOString(),
  sculptures,
};

mkdirSync(dirname(OUT_FILE), { recursive: true });
writeFileSync(OUT_FILE, JSON.stringify(catalog, null, 2) + '\n', 'utf8');

console.log(`✓ Каталог собран: ${sculptures.length} экспонат(ов) → data/catalog.json`);
for (const s of sculptures) console.log(`  · ${s.id} — «${s.title}», ${s.author}`);
for (const w of warnings) console.warn(w);
