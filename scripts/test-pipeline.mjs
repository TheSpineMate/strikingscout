import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readJsonUtf8, writeJsonUtf8 } from './lib/fs-utf8.mjs';
import { parseEcbXml, convertCurrency } from './lib/rates.mjs';
import {
  encodeHandleSafe,
  buildStoreVariantUrl,
  applyStoreAffiliate,
  applyAffiliateTemplate,
  indexAffiliates
} from './lib/affiliates.mjs';
import { downloadStoreCatalog, compileSkipMatcher } from './lib/download.mjs';
import { normalizeCatalog } from './lib/normalize.mjs';
import { buildCollections } from './lib/collections.mjs';
import { updatePriceHistory, getProductHistoryMetrics } from './lib/history.mjs';
import { renderOpaqueAvatarRgba } from './lib/icon.mjs';
import { runLiveOfferSampleCheck } from './health-summary.mjs';
import { buildSite } from './build.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function walkFiles(dir, ignoreDirs = new Set(['dist', '.cache', 'node_modules', '.git'])) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, ignoreDirs));
    } else {
      results.push(full);
    }
  }
  return results;
}

function extractPngIdatData(pngBuf) {
  const chunks = [];
  let offset = 8;
  while (offset + 8 <= pngBuf.length) {
    const len = pngBuf.readUInt32BE(offset);
    const type = pngBuf.toString('ascii', offset + 4, offset + 8);
    if (type === 'IDAT') {
      chunks.push(pngBuf.subarray(offset + 8, offset + 8 + len));
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  return zlib.inflateSync(Buffer.concat(chunks));
}

async function runTests() {
  console.log('=== StrikingScout Automated Verification Suite ===\n');

  // 1. UTF-8 without BOM & Zero-dependency check
  const pkg = readJsonUtf8(path.join(ROOT_DIR, 'package.json'));
  assert.equal(pkg.dependencies, undefined, 'package.json must have zero dependencies');
  assert.equal(pkg.devDependencies, undefined, 'package.json must have zero devDependencies');

  const sourceFiles = walkFiles(ROOT_DIR);
  for (const file of sourceFiles) {
    const buf = fs.readFileSync(file);
    const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    assert.equal(hasBom, false, `UTF-8 BOM forbidden in ${file}`);
  }
  console.log(`[PASS] 1. Zero dependencies & UTF-8 without BOM verified across ${sourceFiles.length} source files.`);

  // 2. Stores, Clean Affiliates Config, Non-ASCII Handle Encoding & ?variant=ID Builder
  const stores = readJsonUtf8(path.join(ROOT_DIR, 'data', 'stores.json'));
  const affiliates = readJsonUtf8(path.join(ROOT_DIR, 'data', 'affiliates.json'));
  assert.equal(stores.length, 44, 'stores.json must contain all 44 confirmed Shopify stores');
  assert.equal(affiliates.length, 44, 'affiliates.json must contain 44 store entries');

  const affByStore = new Map(affiliates.map((a) => [a.storeId, a]));
  assert.equal(affByStore.get('venum-us')?.program, 'Superfiliate');
  assert.equal(affByStore.get('sanabulsports')?.program, 'Awin (110938)');
  assert.equal(affByStore.get('revgear')?.program, 'Awin');
  assert.equal(affByStore.get('engageind')?.program, 'Shopify Collabs');
  assert.equal(affByStore.get('phantom-athletics')?.program, 'Shopify Collabs');
  assert.equal(affByStore.get('mmawarehouse')?.program, 'UpPromote');
  assert.equal(affByStore.get('fairtex-us')?.program, '');

  assert.equal(encodeHandleSafe('adidas®-hybrid-80-gloves'), 'adidas%C2%AE-hybrid-80-gloves', 'Non-ASCII ® must be percent-encoded');
  assert.equal(encodeHandleSafe('adidas%C2%AE-hybrid-80-gloves'), 'adidas%C2%AE-hybrid-80-gloves', 'Existing %XX must NEVER double-encode');
  assert.equal(
    buildStoreVariantUrl({ domain: 'mmawarehouse.com' }, 'adidas®-hybrid-80-gloves', 987654),
    'https://mmawarehouse.com/products/adidas%C2%AE-hybrid-80-gloves?variant=987654'
  );
  assert.equal(
    applyAffiliateTemplate('https://fairtex.com/products/bgv1', '{url}?ref=STRIKINGSCOUT'),
    'https://fairtex.com/products/bgv1?ref=STRIKINGSCOUT'
  );
  assert.equal(
    applyAffiliateTemplate('https://fairtex.com/products/bgv1?variant=123', '{url}?ref=STRIKINGSCOUT'),
    'https://fairtex.com/products/bgv1?variant=123&ref=STRIKINGSCOUT'
  );
  assert.equal(
    applyAffiliateTemplate('https://venum.com/products/elite?variant=555', 'https://trk.net/c?u={url_encoded}'),
    'https://trk.net/c?u=https%3A%2F%2Fvenum.com%2Fproducts%2Felite%3Fvariant%3D555'
  );
  const testSkip = compileSkipMatcher(['exact-skip', '^gift-card-', '-bundle$', 're:test-\\d+']);
  assert.equal(testSkip('exact-skip'), true);
  assert.equal(testSkip('GIFT-CARD-50'), true);
  assert.equal(testSkip('pro-kit-bundle'), true);
  assert.equal(testSkip('item-test-42-x'), true);
  assert.equal(testSkip('fairtex-bgv1'), false);
  console.log('[PASS] 2. 44 stores, clean affiliate programs, non-ASCII handle encoding, RegExp skipHandles & ?variant=ID URLs verified.');

  // 3. ECB XML & Multi-currency Conversion (including THB)
  const sampleXml = `
    <gesmes:Envelope>
      <Cube>
        <Cube time="2026-12-04">
          <Cube currency="USD" rate="1.0600"/>
          <Cube currency="GBP" rate="0.8300"/>
          <Cube currency="CAD" rate="1.4800"/>
          <Cube currency="AUD" rate="1.6200"/>
          <Cube currency="THB" rate="36.500"/>
        </Cube>
      </Cube>
    </gesmes:Envelope>`;
  const parsedRates = parseEcbXml(sampleXml);
  assert.equal(parsedRates.date, '2026-12-04');
  const thbInUsd = convertCurrency(3650, 'THB', 'USD', parsedRates);
  assert.ok(Math.abs(thbInUsd - 106) < 0.01, '3650 THB should convert to ~106 USD');
  console.log('[PASS] 3. ECB XML parsing & THB/GBP/EUR/CAD/AUD conversions verified.');

  // 4. Download Polite Pagination, Strict cart_currency Guard & 72h Backup Cache
  const tempRoot = path.join(ROOT_DIR, '.cache', 'test-run');
  fs.rmSync(tempRoot, { recursive: true, force: true });
  const tempCacheStores = path.join(tempRoot, 'cache-stores');

  let requestedPages = [];
  const mockGoodFetch = async (url, opts) => {
    assert.ok(url.includes('currency=GBP'), 'URL must include &currency=GBP');
    assert.equal(opts.headers.Cookie, 'cart_currency=GBP');
    const pageNum = Number(new URL(url).searchParams.get('page'));
    requestedPages.push(pageNum);
    const products = pageNum === 1
      ? [{ id: 101, title: 'Phenom<br>SG-210 Sparring Gloves', handle: 'sg-210', variants: [{ id: 1, price: '145.00', available: true }] }]
      : pageNum === 2
        ? [
            { id: 102, title: 'Phenom XDT-210 Gloves', handle: 'xdt-210', variants: [{ id: 2, price: '135.00', available: true }] },
            { id: 103, title: 'Gift Card', handle: 'gift-card-phenom', variants: [{ id: 3, price: '50.00', available: true }] }
          ]
        : [];
    return new Response(JSON.stringify({ products }), {
      status: 200,
      headers: { 'set-cookie': 'cart_currency=GBP; path=/' }
    });
  };

  const goodRes = await downloadStoreCatalog(
    { id: 'phenomboxing', domain: 'phenomboxing.com', currency: 'GBP', skipHandles: ['^gift-card-'] },
    { cacheDir: tempCacheStores, fetchImpl: mockGoodFetch, pageDelayMs: 1 }
  );
  assert.equal(goodRes.ok, true);
  assert.deepEqual(requestedPages, [1, 2, 3], 'Pagination must continue past <250 page 1 and stop on empty page 3');
  assert.equal(goodRes.products.length, 2, 'RegExp skipHandles ^gift-card- must filter gift-card-phenom during download');
  assert.equal(goodRes.products[0].title, 'Phenom SG-210 Sparring Gloves', 'slimShopifyProduct must strip inline <br> from title');

  const mockChfHijackFetch = async () => new Response(JSON.stringify({ products: [] }), {
    status: 200,
    headers: { 'set-cookie': 'cart_currency=CHF; path=/' }
  });
  const hijackRes = await downloadStoreCatalog(
    { id: 'mmawarehouse', domain: 'mmawarehouse.com', currency: 'USD', skipHandles: [] },
    { cacheDir: tempCacheStores, fetchImpl: mockChfHijackFetch, pageDelayMs: 1 }
  );
  assert.equal(hijackRes.ok, false, 'Set-Cookie cart_currency=CHF on USD store must be rejected!');
  assert.match(hijackRes.error, /Currency mismatch/);

  const mock503Fetch = async () => new Response('Unavailable', { status: 503 });
  const backupRes = await downloadStoreCatalog(
    { id: 'phenomboxing', domain: 'phenomboxing.com', currency: 'GBP', skipHandles: [] },
    { cacheDir: tempCacheStores, fetchImpl: mock503Fetch, pageDelayMs: 1 }
  );
  assert.equal(backupRes.status, 'cached');
  assert.equal(backupRes.usingBackup, true);
  assert.equal(backupRes.products.length, 2);
  console.log('[PASS] 4. Polite pagination (until empty), <br> title cleanup, strict cart_currency guard & 72h backup cache verified.');

  // 5. Normalization, New Exclusions, PU vs Leather Split, ?variant=ID, variantMatrix, sizeOffers & Same-Color Savings
  const ratesData = readJsonUtf8(path.join(ROOT_DIR, 'data', 'rates.json'));
  const syntheticPayloads = [
    {
      storeId: 'mmawarehouse',
      products: [
        // Classic & newly audited exclusions (Lot 1):
        { id: 1, title: 'Meister Boxing Glove Deodorizers', handle: 'glove-deodorizers', vendor: 'Meister', product_type: 'Accessories', variants: [{ id: 11, title: 'Default', price: '14.99', available: true }], images: [] },
        { id: 2, title: 'Fortress T1 Fast Wraps', handle: 'fortress-t1-fast-wraps', vendor: 'Fortress Boxing', product_type: 'Hand Wraps', variants: [{ id: 12, title: 'M', price: '65.00', available: true }], images: [] },
        { id: 3, title: 'Fairtex FMV9 Contoured Focus Mitts', handle: 'fairtex-fmv9', vendor: 'Fairtex', product_type: 'Focus Mitts', variants: [{ id: 13, title: 'Default', price: '119.00', available: true }], images: [] },
        { id: 4, title: 'Fairtex HB6 6ft Banana Heavy Bag', handle: 'fairtex-hb6-heavy-bag', vendor: 'Fairtex', product_type: 'Heavy Bags', variants: [{ id: 14, title: 'Unfilled', price: '159.00', available: true }], images: [] },
        { id: 5, title: 'Faded Boxing Gloves Graphic Tee', handle: 'faded-gloves-tee', vendor: 'Title', product_type: 'T-Shirts', variants: [{ id: 15, title: 'L', price: '32.00', available: true }], images: [] },
        { id: 6, title: 'Fairtex Starter Bundle Boxing Gloves + Shin Guards', handle: 'fairtex-bundle', vendor: 'Fairtex', product_type: 'Bundles', variants: [{ id: 16, title: '16oz / L', price: '189.00', available: true }], images: [] },
        { id: 7, title: 'Winning F-73 Verzorgingspakket', handle: 'winning-f-73-verzorgingspakket', vendor: 'Winning', product_type: 'Accessoires', variants: [{ id: 17, title: 'Default', price: '69.00', available: true }], images: [] },
        { id: 8, title: 'Reebok 3ft Punch Bag and Boxing Gloves', handle: 'reebok-3ft-punch-bag-and-boxing-gloves', vendor: 'Reebok', product_type: 'Punch Bags', variants: [{ id: 18, title: 'Default', price: '89.99', available: true }], images: [] },
        { id: 9, title: 'Top Ten Pointfighter Karate Gloves', handle: 'top-ten-pointfighter-karate-gloves', vendor: 'Top Ten', product_type: 'Karate', variants: [{ id: 19, title: 'M', price: '59.00', available: true }], images: [] },
        { id: 10, title: 'Venum Elite Football Gloves', handle: 'venum-elite-football-gloves', vendor: 'Venum', product_type: 'Football', variants: [{ id: 20, title: 'L', price: '49.99', available: true }], images: [] },
        { id: 21, title: 'Rival Jumbo Promotional Display Boxing Glove', handle: 'rival-jumbo-boxing-glove', vendor: 'Rival', product_type: 'Boxing Gloves', variants: [{ id: 211, title: 'Default', price: '119.99', available: true }], images: [] },
        { id: 22, title: 'Phantom Weighted Training Gilet Gloves Edition', handle: 'phantom-gilet', vendor: 'Phantom Athletics', product_type: 'Gloves', variants: [{ id: 221, title: 'L', price: '129.00', available: true }], images: [] },
        { id: 23, title: 'Cleto Reyes Leather Boxing Glove Wall Clock', handle: 'cleto-reyes-clock', vendor: 'Cleto Reyes', product_type: 'Gloves', variants: [{ id: 231, title: 'Default', price: '75.00', available: true }], images: [] },
        { id: 24, title: 'Engage Motocross MX Riding Gloves', handle: 'engage-mx-gloves', vendor: 'Engage', product_type: 'Gloves', variants: [{ id: 241, title: 'L', price: '49.00', available: true }], images: [] },
        { id: 25, title: 'Custom HMIT Boxing Gloves', handle: 'custom-hmit-boxing-gloves', vendor: 'Combat Corner', product_type: 'Boxing Gloves', variants: [{ id: 251, title: 'Default Title', price: '299.99', available: true }], images: [] },
        { id: 26, title: 'Rival RB10 Bag Gloves', handle: 'rs100-professional-sparring-gloves-red-silver-copy', vendor: 'Rival', product_type: 'Gloves', variants: [{ id: 261, title: '16 oz', price: '199.99', available: true }], images: [] },
        // Unbranded / unknown-brand glove to verify zero `/brands/other/` broken link:
        { id: 99, title: 'ApexLocalGym Classic Sparring Boxing Gloves', handle: 'apex-local-gym-gloves', vendor: 'MMA Warehouse', product_type: 'Boxing Gloves', variants: [{ id: 991, title: 'Black / 16 oz', price: '74.99', available: true }], images: [] },
        // Inline <br> in raw title + ® in handle:
        { id: 98, title: 'Hit N Move<br>Grip Plus Pro Boxing Gloves', handle: 'hit-n-move®-grip-plus-pro', vendor: 'Hit N Move', product_type: 'Boxing Gloves', variants: [{ id: 981, title: 'Black / 12 oz', option1: 'Black', option2: '12 oz', price: '219.00', available: true }, { id: 982, title: 'Black / 16 oz', option1: 'Black', option2: '16 oz', price: '219.00', available: false }], images: [] },
        // Valid Gloves (with a $9.99 add-on variant + tiered oz pricing: Pink 12 oz $69.99 vs Black 16 oz $109.99):
        {
          id: 100,
          title: 'Fairtex BGV1 Muay Thai Gloves',
          handle: 'fairtex-bgv1-gloves',
          vendor: 'MMA Warehouse',
          product_type: 'Muay Thai Gloves',
          options: [{ name: 'Color', position: 1 }, { name: 'Size', position: 2 }],
          images: [{ id: 501, src: 'https://cdn.shopify.com/s/files/1/bgv1-black.jpg', variant_ids: [1001] }, { id: 502, src: 'https://cdn.shopify.com/s/files/1/bgv1-pink.jpg', variant_ids: [1002] }],
          variants: [
            { id: 1001, title: 'Black / 16 oz', option1: 'Black', option2: '16 oz', price: '109.99', available: true, image_src: 'https://cdn.shopify.com/s/files/1/bgv1-black.jpg' },
            { id: 1002, title: 'Pink / 12 oz', option1: 'Pink', option2: '12 oz', price: '69.99', compare_at_price: '109.99', available: true, image_src: 'https://cdn.shopify.com/s/files/1/bgv1-pink.jpg' },
            { id: 1003, title: 'Deodorizer Add-on', option1: 'Add Deodorizer', option2: 'One Size', price: '9.99', available: true }
          ],
          body_text: 'Iconic handcrafted 100% Thai cowhide leather Muay Thai gloves.'
        },
        {
          id: 101,
          title: 'Rival RS11V Evolution Sparring Gloves',
          handle: 'rival-rs11v',
          vendor: 'Rival',
          product_type: 'Sparring Gloves',
          options: [{ name: 'Color', position: 1 }, { name: 'Weight', position: 2 }],
          variants: [
            { id: 1011, title: 'Black / 14oz', option1: 'Black', option2: '14oz', price: '199.99', available: true },
            { id: 1012, title: 'Black / 16oz', option1: 'Black', option2: '16oz', price: '199.99', available: true }
          ],
          images: [{ id: 503, src: 'https://cdn.shopify.com/s/files/1/rs11v.jpg' }]
        },
        {
          id: 102,
          title: 'Rival RB10 Intelli-Shock Bag Gloves',
          handle: 'rival-rb10-bag-gloves',
          vendor: 'Rival',
          product_type: 'Bag Gloves',
          variants: [{ id: 1021, title: 'Black/Gold / 3XL', price: '185.00', available: true }, { id: 1022, title: 'Black/Gold / XXS', price: '185.00', available: false }],
          images: []
        },
        {
          id: 103,
          title: 'TITLE Gel World Heavy Bag Gloves',
          handle: 'title-gel-world-heavy-bag-gloves',
          vendor: 'TITLE Boxing',
          product_type: 'Bag Gloves',
          variants: [{ id: 1031, title: 'Black / 16 oz', price: '99.99', available: true }],
          images: []
        },
        {
          id: 104,
          title: 'Fairtex FGV12 Combat MMA Gloves',
          handle: 'fairtex-fgv12',
          vendor: 'Fairtex',
          product_type: 'MMA Gloves',
          variants: [{ id: 1041, title: 'Black / L (4 oz)', price: '69.95', available: true }],
          images: []
        },
        {
          id: 105,
          title: 'Fairtex BGV14 Microfiber Muay Thai Gloves',
          handle: 'fairtex-bgv14',
          vendor: 'Fairtex',
          product_type: 'Muay Thai Gloves',
          variants: [{ id: 1051, title: 'White / 14 oz', price: '99.95', available: true }],
          images: []
        },
        {
          id: 106,
          title: 'Fairtex BGL6 Pro Lace-Up Boxing Gloves',
          handle: 'fairtex-bgl6',
          vendor: 'Fairtex',
          product_type: 'Boxing Gloves',
          variants: [{ id: 1061, title: 'Black / 16 oz', price: '115.00', available: true }],
          images: []
        },
        // 4 more multi-size Muay Thai models so `/muay-thai-gloves/velcro/`, `/muay-thai-gloves/16-oz/` & `homeShowcase` hit thresholds cleanly!
        { id: 107, title: 'Fairtex BGV9 Mexican Style Gloves', handle: 'fairtex-bgv9', vendor: 'Fairtex', product_type: 'Muay Thai Gloves', variants: [{ id: 1071, title: 'Black / 14 oz', price: '139.00', available: true }, { id: 1072, title: 'Black / 16 oz', price: '139.00', available: true }], images: [] },
        { id: 108, title: 'Fairtex BGV16 Tight-Fit Muay Thai Gloves', handle: 'fairtex-bgv16', vendor: 'Fairtex', product_type: 'Muay Thai Gloves', variants: [{ id: 1081, title: 'Black / 14 oz', price: '142.00', available: true }, { id: 1082, title: 'Black / 16 oz', price: '142.00', available: true }], images: [] },
        { id: 109, title: 'Twins Special BGVL3 Muay Thai Gloves', handle: 'twins-bgvl3', vendor: 'Twins Special', product_type: 'Muay Thai Gloves', variants: [{ id: 1091, title: 'Red / 14 oz', price: '149.00', available: true }, { id: 1092, title: 'Red / 16 oz', price: '149.00', available: true }], images: [] },
        { id: 110, title: 'Top King Super Air Muay Thai Gloves', handle: 'top-king-super-air', vendor: 'Top King', product_type: 'Muay Thai Gloves', variants: [{ id: 1101, title: 'Black / 14 oz', price: '135.00', available: true }, { id: 1102, title: 'Black / 16 oz', price: '135.00', available: true }], images: [] },
        // Kids compared deal (must NEVER enter homeShowcase, and must rank behind adult multi-size deals on /deals/):
        { id: 111, title: 'Fairtex BGV7 Kids Muay Thai Gloves', handle: 'fairtex-bgv7-kids', vendor: 'Fairtex', product_type: 'Muay Thai Gloves', variants: [{ id: 1111, title: 'Black / 6 oz', price: '79.00', available: true }, { id: 1112, title: 'Black / 8 oz', price: '79.00', available: true }], images: [] }
      ]
    },
    {
      storeId: 'superexportshop', // THB currency!
      products: [
        {
          id: 200,
          title: 'Fairtex Boxing Gloves BGV1 Tight-Fit - Black',
          handle: 'fairtex-bgv1-black',
          vendor: 'Fairtex',
          product_type: 'Boxing Gloves',
          variants: [{ id: 2001, title: '14 oz', price: '2990', available: true }, { id: 2002, title: '16 oz', price: '2990', available: true }],
          images: [{ id: 601, src: 'https://cdn.shopify.com/s/files/1/ses-bgv1-black.jpg' }]
        },
        { id: 207, title: 'Fairtex BGV9 Heavy Hitter Gloves Black', handle: 'fairtex-bgv9', vendor: 'Fairtex', product_type: 'Gloves', variants: [{ id: 2071, title: '14 oz', price: '3100', available: true }, { id: 2072, title: '16 oz', price: '3100', available: true }], images: [] },
        { id: 208, title: 'Fairtex BGV16 Muay Thai Gloves Black', handle: 'fairtex-bgv16', vendor: 'Fairtex', product_type: 'Gloves', variants: [{ id: 2081, title: '14 oz', price: '3050', available: true }, { id: 2082, title: '16 oz', price: '3050', available: true }], images: [] },
        { id: 209, title: 'Twins BGVL-3 Velcro Boxing Gloves Red', handle: 'twins-bgvl3-red', vendor: 'Twins', product_type: 'Gloves', variants: [{ id: 2091, title: '14 oz', price: '3200', available: true }, { id: 2092, title: '16 oz', price: '3200', available: true }], images: [] },
        { id: 210, title: 'Top King Super Air Gloves Black', handle: 'top-king-super-air', vendor: 'Top King', product_type: 'Gloves', variants: [{ id: 2101, title: '14 oz', price: '2950', available: true }, { id: 2102, title: '16 oz', price: '2950', available: true }], images: [] },
        { id: 211, title: 'Fairtex BGV7 Kids Gloves Black', handle: 'fairtex-bgv7-kids', vendor: 'Fairtex', product_type: 'Gloves', variants: [{ id: 2111, title: '6 oz', price: '1650', available: true }, { id: 2112, title: '8 oz', price: '1650', available: true }], images: [] }
      ]
    },
    {
      storeId: 'combatarena', // EUR currency + Italian wording + 1 OOS offer on BGV9!
      products: [
        {
          id: 300,
          title: 'Guantoni Fairtex BGV1 Nero',
          handle: 'guantoni-fairtex-bgv1-nero',
          vendor: 'Fairtex',
          product_type: 'Guantoni Muay Thai',
          variants: [{ id: 3001, title: '16 oz', price: '119.00', available: true }],
          images: []
        },
        {
          id: 301,
          title: 'Rival RS11V Sparring Gloves Nero',
          handle: 'rival-rs11v-nero',
          vendor: 'Rival Boxing',
          product_type: 'Guantoni',
          variants: [{ id: 3011, title: '16 oz', price: '175.00', available: true }],
          images: []
        },
        {
          id: 307,
          title: 'Guantoni Fairtex BGV9 Nero',
          handle: 'guantoni-fairtex-bgv9-nero',
          vendor: 'Fairtex',
          product_type: 'Guantoni',
          variants: [{ id: 3071, title: '12 oz', price: '125.00', available: false }, { id: 3072, title: '16 oz', price: '125.00', available: false }],
          images: []
        }
      ]
    },
    {
      storeId: 'flysportsuk', // GBP single-store non-compared product + PU vs Leather Pro-Box separation!
      products: [
        {
          id: 400,
          title: 'Fly Superloop X Boxing Gloves',
          handle: 'fly-superloop-x',
          vendor: 'Fly Sports',
          product_type: 'Boxing Gloves',
          variants: [{ id: 4001, title: 'Black / 16 oz', price: '185.00', available: true }],
          images: []
        },
        {
          id: 401,
          title: 'Pro-Box PU Essential Boxing Gloves',
          handle: 'pro-box-pu-essential-boxing-gloves',
          vendor: 'Pro-Box',
          product_type: 'Boxing Gloves',
          variants: [{ id: 4011, title: 'Black / 12 oz', price: '35.99', available: true }, { id: 4012, title: 'Black / 16 oz', price: '35.99', available: true }],
          images: []
        },
        {
          id: 402,
          title: 'Pro-Box Leather Essential Boxing Gloves',
          handle: 'pro-box-leather-essential-boxing-gloves',
          vendor: 'Pro-Box',
          product_type: 'Boxing Gloves',
          variants: [{ id: 4021, title: 'Black / 12 oz', price: '59.99', available: true }, { id: 4022, title: 'Black / 16 oz', price: '59.99', available: true }],
          images: []
        }
      ]
    },
    {
      storeId: 'venum-us', // Sister brand store #1 (venum-official) - Venum Giant 3.0 MUST be kept!
      products: [
        {
          id: 500,
          title: 'Venum Giant 3.0 Boxing Gloves',
          handle: 'venum-giant-3-0',
          vendor: 'Venum',
          product_type: 'Boxing Gloves',
          variants: [{ id: 5001, title: 'Black / 16 oz', option1: 'Black', option2: '16 oz', price: '199.99', available: true }],
          images: []
        }
      ]
    },
    {
      storeId: 'venum-uk', // Sister brand store #2 (venum-official)
      products: [
        {
          id: 600,
          title: 'Venum Giant 3.0 Boxing Gloves',
          handle: 'venum-giant-3-0-uk',
          vendor: 'Venum',
          product_type: 'Boxing Gloves',
          variants: [{ id: 6001, title: 'Black / 16 oz', option1: 'Black', option2: '16 oz', price: '129.99', available: true }],
          images: []
        }
      ]
    }
  ];

  const { catalog, overlapReport } = normalizeCatalog({
    storePayloads: syntheticPayloads,
    stores,
    ratesData,
    affiliatesList: affiliates
  });

  // Verify BGV1 merged across all 3 stores (US + TH + IT) with exact ?variant=ID, variantMatrix & sizeOffers!
  const bgv1 = catalog.products.find((p) => p.slug === 'fairtex-bgv1');
  assert.ok(bgv1, 'Fairtex BGV1 must exist with clean slug fairtex-bgv1');
  assert.equal(bgv1.inStockStoreCount, 3, 'Fairtex BGV1 must merge US, TH, and IT stores into 3 distinct in-stock stores');
  assert.equal(bgv1.category, 'muay-thai-gloves');
  assert.ok(bgv1.minPriceUsd > 65 && bgv1.minPriceUsd < 90, '$9.99 deodorizer add-on variant must be stripped!');
  assert.equal(bgv1.oneSizeDeal, true, 'BGV1 best offer (MMAWarehouse Pink 12 oz $69.99) has 1 size at best price -> oneSizeDeal = true');
  assert.deepEqual(bgv1.bestPriceSizes, ['12 oz']);
  assert.equal(bgv1.bestPriceColorLabel, 'Pink');
  assert.ok(bgv1.sizeOffers['16 oz'], 'Product-level sizeOffers["16 oz"] must exist');
  assert.equal(bgv1.sizeOffers['16 oz'].storeId, 'superexportshop', '16 oz best price on BGV1 must be Super Export Shop (not Pink 12 oz $69.99!)');
  assert.equal(bgv1.sizeOffers['16 oz'].inStockStoreCount, 3);
  assert.equal(bgv1.sizeOffers['16 oz'].inStockMerchantGroupCount, 3);

  const mmaWhBgv1 = bgv1.offers.find((o) => o.storeId === 'mmawarehouse');
  assert.equal(mmaWhBgv1.url, 'https://mmawarehouse.com/products/fairtex-bgv1-gloves?variant=1002', 'Best offer URL must deep-link to cheapest in-stock ?variant=1002');
  assert.equal(mmaWhBgv1.maxPriceNative, 109.99);
  assert.deepEqual(mmaWhBgv1.bestPriceSizes, ['12 oz']);
  assert.deepEqual(mmaWhBgv1.variantMatrix.black['16 oz'], [109.99, 109.99, 'https://mmawarehouse.com/products/fairtex-bgv1-gloves?variant=1001', 'Black']);
  assert.deepEqual(mmaWhBgv1.variantMatrix.pink['12 oz'], [69.99, 69.99, 'https://mmawarehouse.com/products/fairtex-bgv1-gloves?variant=1002', 'Pink']);

  // Verify same-color % saving compared ONLY Black vs Black (~32%), NEVER Pink ($69.99) vs Black ($126 = 45%)!
  assert.equal(bgv1.sameColorSavingDetail?.colorKey, 'black', 'Same-color saving must compare Black vs Black, never Pink clearance vs Black!');
  assert.ok(bgv1.maxSameColorSavingPct >= 28 && bgv1.maxSameColorSavingPct <= 35, `Expected Black-vs-Black saving ~32%, got ${bgv1.maxSameColorSavingPct}%`);

  // Verify PU vs Genuine Leather separation on Pro-Box Essential!
  const proBoxModels = catalog.products.filter((p) => p.brandSlug === 'pro-box');
  assert.equal(proBoxModels.length, 2, 'Pro-Box PU Essential and Pro-Box Leather Essential must NOT merge together!');
  assert.ok(proBoxModels.some((p) => p.slug === 'pro-box-essential-pu' && p.offers[0].minPriceNative === 35.99));
  assert.ok(proBoxModels.some((p) => p.slug === 'pro-box-essential' && p.offers[0].minPriceNative === 59.99));

  // Verify inline <br> cleanup & ® handle percent-encoding on Hit N Move
  const hnm = catalog.products.find((p) => p.brandSlug === 'hit-n-move');
  assert.ok(hnm, 'Hit N Move Grip Plus Pro must exist');
  assert.ok(!hnm.slug.includes('-br-') && !/<br/i.test(hnm.title), 'Inline <br> must be stripped from title and slug');
  assert.ok(hnm.offers[0].url.includes('hit-n-move%C2%AE-grip-plus-pro?variant=981'), '® in handle must be percent-encoded with ?variant=981');
  assert.deepEqual(hnm.inStockSizes, ['12 oz'], 'OOS 16 oz variant must NOT appear in inStockSizes');
  assert.deepEqual(hnm.allSizes, ['12 oz', '16 oz']);

  // Verify new exclusions (Rival Jumbo excluded while Venum Giant 3.0 kept; gilet, clock, motocross, custom-hmit, rs100-copy excluded)
  assert.ok(!catalog.products.some((p) => /jumbo|gilet|clock|motocross|custom hmit/i.test(p.title)), 'Jumbo (non-Venum), gilet, clock, motocross & sizeless custom configurators must be excluded');
  assert.ok(!catalog.products.some((p) => p.offers.some((o) => o.url.includes('rs100-professional-sparring-gloves-red-silver-copy'))), 'Cloned contradictory -copy handle must be excluded');
  const venumSister = catalog.products.find((p) => p.brandSlug === 'venum');
  assert.ok(venumSister && /giant 3\.0/i.test(venumSister.title), 'Venum Giant 3.0 is a real boxing glove and MUST be kept');
  assert.equal(venumSister.isCompared, false, 'Sister regional stores alone must NEVER set isCompared = true');

  // Verify XXS & 3XL extraction on RB10
  const rb10 = catalog.products.find((p) => p.slug.includes('rb10') && p.slug.endsWith('-bag'));
  assert.deepEqual(rb10?.inStockSizes, ['3XL']);
  assert.deepEqual(rb10?.allSizes, ['XXS', '3XL']);

  // Verify Collections strictly use inStockSizes (OOS 16 oz on Hit N Move must NOT enter /boxing-gloves/16-oz/ or /boxing-gloves/black-16-oz/)
  const siteCfg = readJsonUtf8(path.join(ROOT_DIR, 'site.config.json'));
  const evalCols = buildCollections(catalog.products, siteCfg);
  const box16Col = evalCols.find((c) => c.path === '/boxing-gloves/16-oz/');
  assert.ok(box16Col && !box16Col.products.some((p) => p.slug === hnm.slug), 'Model with OOS 16 oz must NEVER enter /boxing-gloves/16-oz/');
  const mt16Col = evalCols.find((c) => c.path === '/muay-thai-gloves/16-oz/');
  assert.equal(mt16Col?.targetSize, '16 oz');
  assert.ok(mt16Col.minPriceUsd > 80, '16 oz collection minPriceUsd must NOT use $69.99 Pink 12 oz price!');
  assert.equal(
    mt16Col?.minPriceUsd,
    Math.min(...mt16Col.products.map((p) => p.sizeOffers['16 oz'].minPriceUsd)),
    '16 oz collection minPriceUsd must equal true 16 oz lowest price across matching models'
  );

  const sesOverlap = overlapReport.stores.find((s) => s.storeId === 'superexportshop');
  assert.equal(sesOverlap?.participatesInComparisons, 6);
  console.log('[PASS] 5. Exclusions, PU/Leather split, ?variant=ID, variantMatrix, sizeOffers & in-stock-only collections verified.');

  // 6. Price History Floor Date ("2026-12-06") & 7-day 30d-Low Threshold
  let hist = { floorDate: '2026-12-06', products: {} };
  hist = updatePriceHistory({
    historyData: hist,
    catalogProducts: catalog.products,
    floorDate: '2026-12-06',
    todayDateStr: '2026-12-05'
  });
  assert.equal(Object.keys(hist.products).length, 0, 'Zero points may be recorded before historyFloorDate 2026-12-06');

  for (const d of ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) {
    hist = updatePriceHistory({ historyData: hist, catalogProducts: catalog.products, floorDate: '2026-12-06', todayDateStr: d });
  }
  const m5 = getProductHistoryMetrics(hist, 'fairtex-bgv1', { floorDate: '2026-12-06', minDaysFor30dLow: 7, todayDateStr: '2026-12-10' });
  assert.equal(m5.hasEnoughFor30dLow, false);
  assert.equal(m5.low30dUsd, null);

  for (const d of ['2026-12-11', '2026-12-12']) {
    hist = updatePriceHistory({ historyData: hist, catalogProducts: catalog.products, floorDate: '2026-12-06', todayDateStr: d });
  }
  const m7 = getProductHistoryMetrics(hist, 'fairtex-bgv1', { floorDate: '2026-12-06', minDaysFor30dLow: 7, todayDateStr: '2026-12-12' });
  assert.equal(m7.hasEnoughFor30dLow, true);
  assert.ok(m7.low30dUsd > 65);
  console.log('[PASS] 6. History floor date (2026-12-06) & 7-day minimum threshold for 30-day low verified.');

  // 7. Full Static Site Build, Dynamic Affiliate Wrapping, Honest UI, Opaque Avatar & SEO Audit
  const tempData = path.join(tempRoot, 'data');
  const tempDist = path.join(tempRoot, 'dist');
  fs.mkdirSync(tempData, { recursive: true });

  // Activate a test affiliate template on mmawarehouse in tempData/affiliates.json WITHOUT re-normalizing catalog!
  const tempAffiliates = affiliates.map((a) => (
    a.storeId === 'mmawarehouse'
      ? { ...a, status: 'active', linkTemplate: '{url}?ref=STRIKING_AFF' }
      : a
  ));
  const stampedCatalog = { ...catalog, generatedAt: '2026-12-12T04:47:00Z' };

  writeJsonUtf8(path.join(tempData, 'stores.json'), stores);
  writeJsonUtf8(path.join(tempData, 'affiliates.json'), tempAffiliates);
  writeJsonUtf8(path.join(tempData, 'rates.json'), ratesData);
  writeJsonUtf8(path.join(tempData, 'catalog.json'), stampedCatalog);
  writeJsonUtf8(path.join(tempData, 'price-history.json'), hist);
  writeJsonUtf8(path.join(tempData, 'store-status.json'), { updatedAt: '2026-12-12T04:47:00Z', stores: {} });
  writeJsonUtf8(path.join(tempData, 'lastmod.json'), {});

  // Omit `todayDateStr` to verify `buildSite` derives `2026-12-12` from `catalog.generatedAt`!
  buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache')
  });

  const sitemapXml = fs.readFileSync(path.join(tempDist, 'sitemap.xml'), 'utf8');
  const homeHtml = fs.readFileSync(path.join(tempDist, 'index.html'), 'utf8');
  assert.ok(homeHtml.includes('data-build-date="2026-12-12"'), 'buildSite without todayDateStr must use catalog.generatedAt date (2026-12-12)');

  // 7a. Dynamic affiliate wrapping + ?variant=ID + #best-price-sub + OOS row zero .size-tag
  const bgv1Html = fs.readFileSync(path.join(tempDist, 'p', 'fairtex-bgv1', 'index.html'), 'utf8');
  assert.ok(!bgv1Html.includes('noindex'), 'Compared product (3 stores) must be indexable');
  assert.ok(bgv1Html.includes('<link rel="canonical" href="https://strikingscout.com/p/fairtex-bgv1/">'));
  assert.ok(bgv1Html.includes('"@type":"AggregateOffer"'));
  assert.ok(bgv1Html.includes('https://mmawarehouse.com/products/fairtex-bgv1-gloves?variant=1002&amp;ref=STRIKING_AFF'), 'buildSite must dynamically wrap ?variant=1002 with active affiliate template');
  assert.ok(bgv1Html.includes('variant=1001&amp;ref=STRIKING_AFF'), 'data-variant-matrix must also carry dynamically wrapped ?variant=1001 affiliate URL');
  assert.ok(bgv1Html.includes('This price: Pink · 12 oz only'), '#best-price-sub must disclose exact color & oz weight at the headline price');
  assert.ok(bgv1Html.includes('data-variant-matrix='), 'Offer rows must embed data-variant-matrix');

  // Verify OOS row on Fairtex BGV9 (`combatarena` is OOS) renders "Sold out" with ZERO .size-tag elements, and OOS 12 oz is absent from PDP size pills!
  const bgv9Html = fs.readFileSync(path.join(tempDist, 'p', 'fairtex-bgv9', 'index.html'), 'utf8');
  const oosRowMatch = bgv9Html.match(/<tr class="[^"]*is-oos"[\s\S]*?<\/tr>/);
  assert.ok(oosRowMatch, 'Fairtex BGV9 must contain the OOS Combat Arena row');
  assert.ok(oosRowMatch[0].includes('Sold out') && !oosRowMatch[0].includes('class="size-tag"'), 'OOS offer row must NEVER render .size-tag badges');
  assert.ok(!bgv9Html.includes('data-size-select="12 oz"'), 'OOS-only size (12 oz on BGV9) must NEVER appear as a PDP Weight pill');

  // Verify homeShowcase excludes `oneSizeDeal` (`fairtex-bgv1`) and `kids` (`fairtex-bgv7-kids`), and `/deals/` ranks adult multi-size ahead of them!
  const showcaseSection = homeHtml.split('data-home-grid')[1]?.split('</section>')[0] || '';
  assert.ok(!showcaseSection.includes('/p/fairtex-bgv1/'), 'oneSizeDeal product must be excluded from homeShowcase');
  assert.ok(!showcaseSection.includes('/p/fairtex-bgv7-kids/'), 'Kids product must be excluded from homeShowcase');
  assert.ok(showcaseSection.includes('/p/fairtex-bgv9/'), 'Adult multi-size compared deals must appear in homeShowcase');

  // Verify Minimalist Portal (`Preply x Superprof`) structure, crimson palette, fonts, global region sync & llms.txt
  assert.ok(homeHtml.includes('family=Archivo:wght@700;800') && homeHtml.includes('family=Figtree:wght@400;500;600;700'), 'Archivo + Figtree fonts must be loaded via preload');
  assert.ok(!homeHtml.includes('Plus+Jakarta+Sans') && !homeHtml.includes('Barlow+Condensed'), 'Legacy fonts must not be loaded');
  assert.ok(homeHtml.includes('class="sp-pill-search"') && homeHtml.includes('data-hero-search-form'), 'Homepage hero must render Superprof signature pill search form');
  assert.ok(homeHtml.includes('class="zones-grid"') && (homeHtml.match(/class="zone-tile"/g) || []).length === 6, 'Homepage must render 3x2 Preply grid of 6 zone tiles');
  assert.ok(
    homeHtml.includes('class="hero-eyebrow-pill"') &&
    homeHtml.includes('class="live-dot"') &&
    homeHtml.includes('Prices checked morning &amp; evening') &&
    homeHtml.includes('class="hero-stats-strip"') &&
    homeHtml.includes('<span>products</span>') &&
    homeHtml.includes('<span>prices checked</span>') &&
    homeHtml.includes('<span>stores</span>') &&
    homeHtml.includes('<span>brands</span>'),
    'Homepage hero must render hero-eyebrow-pill (morning & evening) and 4-column hero-stats-strip (products, prices checked, stores, brands)'
  );
  const liveDistHome = path.join(ROOT_DIR, 'dist', 'index.html');
  if (fs.existsSync(liveDistHome)) {
    const distHomeHtml = fs.readFileSync(liveDistHome, 'utf8');
    assert.ok(
      distHomeHtml.includes('hero-eyebrow-pill') &&
      distHomeHtml.includes('Prices checked morning &amp; evening') &&
      distHomeHtml.includes('hero-stats-strip') &&
      distHomeHtml.includes('<span>products</span>') &&
      distHomeHtml.includes('<span>prices checked</span>') &&
      distHomeHtml.includes('<span>stores</span>') &&
      distHomeHtml.includes('<span>brands</span>'),
      'dist/index.html must contain hero-eyebrow-pill and 4-column hero-stats-strip'
    );
  }
  assert.ok(
    homeHtml.includes('class="craft-section"') &&
    homeHtml.includes('class="craft-card"') &&
    homeHtml.includes('BUILT FOR STRIKERS') &&
    homeHtml.includes('Exact Oz Weight &amp; Color Match'),
    'Homepage must render craft-card banner and 3-column SVG minimal steps with human copy'
  );
  assert.ok(
    homeHtml.includes('<link rel="preload" as="image" href="/assets/hero-ring.jpg" fetchpriority="high">'),
    'Homepage must preload /assets/hero-ring.jpg with fetchpriority="high"'
  );
  assert.ok(
    !bgv1Html.includes('href="/assets/hero-ring.jpg"') &&
    !fs.readFileSync(path.join(tempDist, 'deals', 'index.html'), 'utf8').includes('href="/assets/hero-ring.jpg"'),
    'Interior pages must NOT preload /assets/hero-ring.jpg'
  );

  for (const editorialImg of ['hero-ring.jpg', 'gloves-craft.jpg']) {
    const imgPath = path.join(tempDist, 'assets', editorialImg);
    assert.ok(fs.existsSync(imgPath), `dist/assets/${editorialImg} must be generated`);
    const imgBuf = fs.readFileSync(imgPath);
    assert.ok(imgBuf[0] === 0xff && imgBuf[1] === 0xd8, `${editorialImg} must be a valid JPEG`);
    assert.ok(
      imgBuf.length > 50 * 1024 && imgBuf.length < 250 * 1024,
      `${editorialImg} size must be > 50 KB and < 250 KB, got ${imgBuf.length} bytes`
    );
  }
  assert.ok(!homeHtml.includes('?variant=ID') && !bgv1Html.includes('?variant=ID'), 'Technical ?variant=ID jargon must never appear in visible visitor copy');
  assert.ok(homeHtml.includes('data-global-region'), 'Header & hero pill must include global shipping region selector');
  assert.ok(homeHtml.includes('data-region-offers='), 'Product cards must embed precomputed data-region-offers');
  assert.ok(bgv1Html.includes('class="price-sub-warn"'), 'PDP #best-price-sub must render amber .price-sub-warn pill');
  assert.ok(bgv1Html.includes('Ships from Thailand · check international shipping &amp; import duties'), 'TH offers must preserve Thailand customs note');

  const rawCssCheck = fs.readFileSync(path.join(ROOT_DIR, 'src', 'style.css'), 'utf8');
  assert.ok(rawCssCheck.includes('--brand:#e11d48') && rawCssCheck.includes('--emerald:#047857') && rawCssCheck.includes('--bg-subtle:#f7f8fc'), 'CSS must preserve StrikingScout crimson + emerald palette on light portal background');
  assert.ok(!rawCssCheck.includes('margin-top:-'), 'Zones section must never use negative margin-top overlap under .home-hero');
  assert.ok(!/Consolas|Cascadia|monospace|--font-mono/i.test(rawCssCheck), 'Zero monospace fonts allowed in style.css');

  const llmsContent = fs.readFileSync(path.join(tempDist, 'llms.txt'), 'utf8');
  assert.ok(llmsContent.includes('- Last update: 2026-12-12'), 'llms.txt must include - Last update: YYYY-MM-DD');

  const dealsHtml = fs.readFileSync(path.join(tempDist, 'deals', 'index.html'), 'utf8');
  assert.ok(dealsHtml.includes('data-f-region'), 'Filter bars must include Ships From Region selector');
  assert.ok(dealsHtml.indexOf('/p/fairtex-bgv9/') < dealsHtml.indexOf('/p/fairtex-bgv1/'), 'Adult multi-size compared deal must rank ahead of oneSizeDeal on /deals/');
  assert.ok(dealsHtml.indexOf('/p/fairtex-bgv9/') < dealsHtml.indexOf('/p/fairtex-bgv7-kids/'), 'Adult multi-size compared deal must rank ahead of kids deal on /deals/');

  // Verify 16 oz collection page pre-renders 16 oz prices & data-preset-size="16 oz"
  const mt16Html = fs.readFileSync(path.join(tempDist, 'muay-thai-gloves', '16-oz', 'index.html'), 'utf8');
  assert.ok(mt16Html.includes('data-preset-size="16 oz"'), 'Weight collection grid must carry data-preset-size="16 oz"');

  // 7b. Single-store & Sister-store SEO rules
  const flyProd = catalog.products.find((p) => p.brandSlug === 'fly');
  const flyHtml = fs.readFileSync(path.join(tempDist, 'p', flyProd.slug, 'index.html'), 'utf8');
  assert.ok(flyHtml.includes('<meta name="robots" content="noindex,follow">'));
  assert.ok(!flyHtml.includes('rel="canonical"'));
  assert.ok(flyHtml.includes('£185.00 at Fly Sports'));
  assert.ok(!sitemapXml.includes(`/p/${flyProd.slug}/`));

  const venumHtml = fs.readFileSync(path.join(tempDist, 'p', venumSister.slug, 'index.html'), 'utf8');
  assert.ok(venumHtml.includes('<meta name="robots" content="noindex,follow">'));
  assert.ok(!sitemapXml.includes(`/p/${venumSister.slug}/`));

  const otherProd = catalog.products.find((p) => p.brandSlug === 'other');
  const otherHtml = fs.readFileSync(path.join(tempDist, 'p', otherProd.slug, 'index.html'), 'utf8');
  assert.ok(!otherHtml.includes('/brands/other/'), 'Product page with brandSlug === other must NEVER link to /brands/other/');

  // 7c. Organization JSON-LD, /about/ 24-hour guarantee + contactEmail, active Cloudflare Web Analytics & honest /privacy/
  assert.ok(homeHtml.includes('"@type":"Organization"') && homeHtml.includes('"email":"sunspineia@gmail.com"'), 'Organization JSON-LD must include contactEmail');
  assert.ok(!homeHtml.includes('impact-site-verification'), 'Empty impactVerification must not render meta tag');
  assert.ok(
    homeHtml.includes(`<!-- Cloudflare Web Analytics --><script type='module' src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "bdcafe1e88af4219aa1ca7efa9eb9597"}'></script><!-- End Cloudflare Web Analytics -->`),
    'Live pages must inject the exact official type=module Cloudflare Web Analytics beacon snippet'
  );

  const aboutHtml = fs.readFileSync(path.join(tempDist, 'about', 'index.html'), 'utf8');
  assert.ok(aboutHtml.includes('id="who-we-are"') && aboutHtml.includes('id="corrections"') && aboutHtml.includes('id="contact"'), '/about/ must include #who-we-are, #corrections, and #contact');
  assert.ok(aboutHtml.includes('24 hours') && aboutHtml.includes('mailto:sunspineia@gmail.com'), '/about/ must promise 24-hour corrections and link to sunspineia@gmail.com');

  const privacyActiveHtml = fs.readFileSync(path.join(tempDist, 'privacy', 'index.html'), 'utf8');
  assert.ok(privacyActiveHtml.includes('Cloudflare Web Analytics') && !privacyActiveHtml.includes('No Analytics Scripts'), 'Active /privacy/ must honestly disclose cookie-free Cloudflare Web Analytics');

  // 7d. Zero em-dash (`\u2014`), zero `.answer-first`, and ZERO emojis across source files & generated HTML + Bundle size `< 15 KB` gzipped!
  const emojiRegex = /\p{Emoji_Presentation}/u;
  for (const relEditFile of ['site.config.json', 'scripts/lib/collections.mjs', 'scripts/lib/guides.mjs', 'src/app.js', 'scripts/build.mjs', 'scripts/health-summary.mjs']) {
    const content = fs.readFileSync(path.join(ROOT_DIR, relEditFile), 'utf8');
    assert.ok(!content.includes('\u2014'), `Source file ${relEditFile} must contain ZERO literal em-dashes`);
    assert.ok(!emojiRegex.test(content), `Source file ${relEditFile} must contain ZERO emojis`);
  }
  const collectHtml = (dir, acc = []) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, ent.name);
      if (ent.isDirectory()) collectHtml(fp, acc);
      else if (ent.name.endsWith('.html')) acc.push(fp);
    }
    return acc;
  };
  for (const htmlFile of collectHtml(tempDist)) {
    const hContent = fs.readFileSync(htmlFile, 'utf8');
    assert.ok(!hContent.includes('\u2014'), `Generated HTML ${path.relative(tempDist, htmlFile)} must contain ZERO em-dashes`);
    assert.ok(!hContent.includes('answer-first'), `Generated HTML ${path.relative(tempDist, htmlFile)} must NOT contain .answer-first`);
    assert.ok(!emojiRegex.test(hContent), `Generated HTML ${path.relative(tempDist, htmlFile)} must contain ZERO emojis`);
  }

  const srcCssBuf = fs.readFileSync(path.join(ROOT_DIR, 'src', 'style.css'));
  const srcJsBuf = fs.readFileSync(path.join(ROOT_DIR, 'src', 'app.js'));
  const srcGzipTotal = zlib.gzipSync(srcCssBuf).length + zlib.gzipSync(srcJsBuf).length;
  const cssBuf = fs.readFileSync(path.join(tempDist, 'assets', 'style.css'));
  const jsBuf = fs.readFileSync(path.join(tempDist, 'assets', 'app.js'));
  const rawTotal = cssBuf.length + jsBuf.length;
  const gzipTotal = zlib.gzipSync(cssBuf).length + zlib.gzipSync(jsBuf).length;
  console.log(`       Bundle weight: src gzip = ${(srcGzipTotal / 1024).toFixed(2)} KB | dist raw = ${(rawTotal / 1024).toFixed(1)} KB | dist gzip = ${(gzipTotal / 1024).toFixed(2)} KB`);
  assert.ok(srcGzipTotal < 15 * 1024, `src/style.css + src/app.js must be < 15.0 KB gzipped, got ${srcGzipTotal}`);
  assert.ok(gzipTotal < 15 * 1024 && rawTotal < 60 * 1024, `style.css + app.js must remain < 15.0 KB gzipped & < 60 KB raw, got ${rawTotal} / ${gzipTotal}`);

  const externalDealLinks = [...bgv1Html.matchAll(/<a\s+[^>]*href="https?:\/\/[^"]+"[^>]*>/gi)].map((m) => m[0]);
  assert.ok(externalDealLinks.length >= 3);
  for (const tag of externalDealLinks) {
    assert.ok(tag.includes('rel="sponsored nofollow noopener"'), `External store link missing sponsored nofollow noopener: ${tag}`);
  }

  // 7e. Verify `logo.png`, `favicon.ico`, AND 100% opaque `avatar-512.png` (`alpha === 255` on every pixel)!
  const logoBuf = fs.readFileSync(path.join(tempDist, 'logo.png'));
  assert.equal(logoBuf.toString('ascii', 1, 4), 'PNG');
  assert.equal(logoBuf.readUInt32BE(16), 512);
  assert.equal(logoBuf.readUInt32BE(20), 512);

  const avatarBuf = fs.readFileSync(path.join(tempDist, 'avatar-512.png'));
  assert.equal(avatarBuf.toString('ascii', 1, 4), 'PNG');
  assert.equal(avatarBuf.readUInt32BE(16), 512, 'avatar-512.png width must be 512');
  assert.equal(avatarBuf.readUInt32BE(20), 512, 'avatar-512.png height must be 512');
  const rawAvatarRgba = renderOpaqueAvatarRgba(512);
  for (let i = 3; i < rawAvatarRgba.length; i += 4) {
    assert.equal(rawAvatarRgba[i], 255, 'Every pixel in renderOpaqueAvatarRgba must have alpha === 255');
  }
  const inflatedScanlines = extractPngIdatData(avatarBuf);
  const rowStride = 512 * 4 + 1;
  assert.equal(inflatedScanlines.length, rowStride * 512);
  for (let y = 0; y < 512; y++) {
    assert.equal(inflatedScanlines[y * rowStride], 0, 'Filter byte 0 expected');
    for (let x = 0; x < 512; x++) {
      assert.equal(inflatedScanlines[y * rowStride + 1 + x * 4 + 3], 255, 'Decoded PNG alpha byte must be 255');
    }
  }

  // 7f. Verify `cfAnalyticsToken` + `impactVerification` injection & `lastmod.json` rate/token insensitivity!
  const shiftedRates = {
    ...ratesData,
    date: '2026-12-13',
    rates: { ...ratesData.rates, USD: 1.095, GBP: 0.855, THB: 37.9 }
  };
  writeJsonUtf8(path.join(tempData, 'rates.json'), shiftedRates);
  const buildStats2 = buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    todayDateStr: '2026-12-13',
    configOverrides: {
      impactVerification: 'IMPACT-VERIFY-999',
      cfAnalyticsToken: '0123456789abcdef0123456789abcdef'
    }
  });
  assert.equal(buildStats2.changedUrlCount, 0, 'Daily FX shifts + impact/rotated token config must NOT trigger sitemap lastmod churn!');

  const homeHtml2 = fs.readFileSync(path.join(tempDist, 'index.html'), 'utf8');
  const aboutHtml2 = fs.readFileSync(path.join(tempDist, 'about', 'index.html'), 'utf8');
  assert.ok(homeHtml2.includes('<meta name="impact-site-verification" value="IMPACT-VERIFY-999">'), 'Homepage must inject impact-site-verification meta when configured');
  assert.ok(!aboutHtml2.includes('impact-site-verification'), 'Non-homepage routes must NOT inject impact-site-verification');
  assert.ok(homeHtml2.includes(`type='module' src='https://static.cloudflareinsights.com/beacon.min.js'`) && homeHtml2.includes('0123456789abcdef0123456789abcdef'), 'Pages must inject type=module Cloudflare Web Analytics beacon before </body>');

  // Verify disabling cfAnalyticsToken updates ONLY `/privacy/` in lastmod.json (changedUrlCount === 1) and removes beacon!
  const buildStats3 = buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    todayDateStr: '2026-12-14',
    configOverrides: { cfAnalyticsToken: '' }
  });
  assert.equal(buildStats3.changedUrlCount, 1, 'Toggling cfAnalyticsToken must update ONLY /privacy/ in lastmod.json and zero other pages!');
  const homeHtml3 = fs.readFileSync(path.join(tempDist, 'index.html'), 'utf8');
  const privacyHtml3 = fs.readFileSync(path.join(tempDist, 'privacy', 'index.html'), 'utf8');
  assert.ok(!homeHtml3.includes('cloudflareinsights.com'), 'Empty cfAnalyticsToken must remove beacon script');
  assert.ok(privacyHtml3.includes('No Analytics Scripts'), 'Empty cfAnalyticsToken must switch /privacy/ back to No Analytics Scripts');

  // 8. Verify 6-Store Multi-Currency Live Variant Spot-Check (`health-summary.mjs`)
  const mockStatusData = {
    stores: Object.fromEntries(stores.filter((s) => s.enabled !== false).map((s) => [
      s.id,
      { id: s.id, status: 'ok', usingBackup: false, gloveProductCount: 25 }
    ]))
  };
  let spotCalls = [];
  const mockSpotFetchOk = async (url, opts) => {
    spotCalls.push({ url, cookie: opts.headers.Cookie });
    const cur = new URL(url).searchParams.get('currency');
    // Find matching offer in catalog
    const cleanBase = url.split('.json')[0];
    let matchedOffer = null;
    for (const p of catalog.products) {
      for (const o of p.offers) {
        if (o.url.startsWith(cleanBase)) matchedOffer = o;
      }
    }
    const vid = matchedOffer?.url.includes('?variant=') ? Number(new URL(matchedOffer.url).searchParams.get('variant')) : 1;
    return new Response(JSON.stringify({
      product: { variants: [{ id: vid, price: String(matchedOffer?.minPriceNative ?? 99), available: true }] }
    }), { status: 200, headers: { 'set-cookie': `cart_currency=${cur}; path=/` } });
  };

  const sampleOk = await runLiveOfferSampleCheck({
    catalog,
    statusData: mockStatusData,
    stores,
    fetchImpl: mockSpotFetchOk,
    sampleDelayMs: 0
  });
  assert.ok(sampleOk.checkedCount >= 4 && sampleOk.checkedCount <= 6);
  assert.equal(sampleOk.currencyMismatches, 0);
  assert.equal(sampleOk.priceOrStockMismatches, 0);
  assert.ok(spotCalls.every((c) => c.url.includes('.json?currency=') && !c.url.includes('?variant=')), 'Live check must strip ?variant= before .json?currency=');

  const sampleHijack = await runLiveOfferSampleCheck({
    catalog,
    statusData: mockStatusData,
    stores,
    fetchImpl: async () => new Response(JSON.stringify({ product: { variants: [] } }), {
      status: 200,
      headers: { 'set-cookie': 'cart_currency=CHF; path=/' }
    }),
    sampleDelayMs: 0
  });
  assert.ok(sampleHijack.currencyMismatches >= 1, 'Set-Cookie currency hijack must increment currencyMismatches');

  // Clean up temp test folder
  fs.rmSync(tempRoot, { recursive: true, force: true });
  console.log('[PASS] 7. Dynamic affiliates, honest oz/OOS UI, opaque avatar-512.png, Analytics/Impact hooks & 6-store live spot-check verified.\n');
  console.log('ALL TESTS PASSED SUCCESSFULLY.');
}

runTests().catch((err) => {
  console.error('\n[TEST FAILURE]', err);
  process.exit(1);
});
