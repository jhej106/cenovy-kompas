import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const entryPath = resolve(__dirname, '../src/utils/formatters.ts');

const outDir = mkdtempSync(join(tmpdir(), 'kompas-unit-'));
const outFile = join(outDir, 'formatters.mjs');

await build({
  entryPoints: [entryPath],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: outFile,
  define: {
    'import.meta.env.BASE_URL': JSON.stringify('/'),
  },
});

const fmt = await import(pathToFileURL(outFile).href);

process.on('exit', () => {
  rmSync(outDir, { recursive: true, force: true });
});

test('formatCzk handles normal values, Czech thousands grouping, and invalid inputs', () => {
  assert.equal(fmt.formatCzk(49.9, 'cs'), '49,90\u00A0Kč');
  assert.equal(fmt.formatCzk(1249.9, 'cs'), '1\u00A0249,90\u00A0Kč');
  assert.equal(fmt.formatCzk(1249.9, 'en'), '1,249.90\u00A0CZK');
  assert.equal(fmt.formatCzk(null, 'cs'), '—');
  assert.equal(fmt.formatCzk(undefined, 'cs'), '—');
  assert.equal(fmt.formatCzk(Number.NaN, 'cs'), '—');
  assert.equal(fmt.formatCzk(Number.POSITIVE_INFINITY, 'cs'), '—');
  assert.equal(fmt.formatCzk(-5, 'cs'), '—');
});

test('formatUnitCzk uses non-breaking spaces and guards invalid inputs', () => {
  assert.equal(fmt.formatUnitCzk(2700, 'kg', 'cs'), '2\u00A0700,00\u00A0Kč/kg');
  assert.equal(fmt.formatUnitCzk(12.5, 'ks', 'en'), '12.50\u00A0CZK/pcs');
  assert.equal(fmt.formatUnitCzk(Number.NaN, 'l', 'cs'), '—');
  assert.equal(fmt.formatUnitCzk(-1, 'kg', 'cs'), '—');
});

test('formatPackageSize converts g/ml nicely and guards invalid values', () => {
  assert.equal(fmt.formatPackageSize(2000, 'ml', false, 'cs'), '2\u00A0l');
  assert.equal(fmt.formatPackageSize(1750, 'ml', false, 'cs'), '1,75\u00A0l');
  assert.equal(fmt.formatPackageSize(1500, 'g', false, 'cs'), '1,5\u00A0kg');
  assert.equal(fmt.formatPackageSize(100, 'g', true, 'cs'), '100\u00A0g (pult)');
  assert.equal(fmt.formatPackageSize(0, 'g', false, 'cs'), '—');
  assert.equal(fmt.formatPackageSize(null, 'ks', false, 'cs'), '—');
});

test('sanitizeDisplayText strips OCR newlines, multi-spaces, and basic HTML entities', () => {
  assert.equal(
    fmt.sanitizeDisplayText('Mléko\n&amp;   jogurt\t&#39;Bio&#39;'),
    "Mléko & jogurt 'Bio'"
  );
  assert.equal(fmt.sanitizeDisplayText('   '), '—');
  assert.equal(fmt.sanitizeDisplayText(null, 'N/A'), 'N/A');
});

test('pluralizeCz and formatCounted follow Czech grammar rules', () => {
  assert.equal(fmt.pluralizeCz(0, 'produkt', 'produkty', 'produktů'), 'produktů');
  assert.equal(fmt.pluralizeCz(1, 'produkt', 'produkty', 'produktů'), 'produkt');
  assert.equal(fmt.pluralizeCz(2, 'produkt', 'produkty', 'produktů'), 'produkty');
  assert.equal(fmt.pluralizeCz(4, 'produkt', 'produkty', 'produktů'), 'produkty');
  assert.equal(fmt.pluralizeCz(5, 'produkt', 'produkty', 'produktů'), 'produktů');
  assert.equal(fmt.pluralizeCz(21, 'produkt', 'produkty', 'produktů'), 'produktů');
  assert.equal(
    fmt.formatCounted(3, 'cs', ['obchod', 'obchody', 'obchodů'], ['store', 'stores']),
    '3\u00A0obchody'
  );
  assert.equal(
    fmt.formatCounted(1, 'en', ['obchod', 'obchody', 'obchodů'], ['store', 'stores']),
    '1\u00A0store'
  );
});

test('getEffectivePrice and getEffectiveUnitPrice handle invalid numbers safely', () => {
  const brokenOffer = {
    offer_id: 'x',
    product_id: 'p',
    chain_id: 'albert',
    price_zone_id: 'z',
    canonical_name: 'Test',
    brand: null,
    category_slug: 'other',
    ean_primary: null,
    price_czk: Number.NaN,
    loyalty_price_czk: null,
    unit_price_czk: Number.POSITIVE_INFINITY,
    loyalty_unit_price_czk: null,
    package_size: 100,
    package_unit: 'g',
    base_unit: 'kg',
    is_per_100g: false,
    min_quantity: 1,
    loyalty_only: false,
    valid_from: '2026-12-25',
    valid_to: '2026-12-31',
    shrinkflation: null,
    standard_rating: { grade: 'INSUFFICIENT_DATA', score: null, is_yearly_low: false, label_cs: '', reasons_cs: [], components: null },
    loyalty_rating: { grade: 'INSUFFICIENT_DATA', score: null, is_yearly_low: false, label_cs: '', reasons_cs: [], components: null },
  };
  assert.equal(fmt.getEffectivePrice(brokenOffer, false), 0);
  assert.equal(fmt.getEffectiveUnitPrice(brokenOffer, false), 0);
  assert.equal(fmt.getMedianDropRatio(brokenOffer, false), -999);
});
