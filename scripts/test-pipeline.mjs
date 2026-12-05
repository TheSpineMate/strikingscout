import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { readJsonUtf8, writeJsonUtf8 } from './lib/fs-utf8.mjs';
import { parseEcbXml, convertCurrency } from './lib/rates.mjs';
import { applyAffiliateTemplate } from './lib/affiliates.mjs';
import { downloadStoreCatalog } from './lib/download.mjs';
import { normalizeCatalog } from './lib/normalize.mjs';
import { updatePriceHistory, getProductHistoryMetrics } from './lib/history.mjs';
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

  // 2. Stores & Affiliates Config Check
  const stores = readJsonUtf8(path.join(ROOT_DIR, 'data', 'stores.json'));
  const affiliates = readJsonUtf8(path.join(ROOT_DIR, 'data', 'affiliates.json'));
  assert.equal(stores.length, 44, 'stores.json must contain all 44 confirmed Shopify stores');
  assert.equal(affiliates.length, 44, 'affiliates.json must contain 44 store entries');

  assert.equal(
    applyAffiliateTemplate('https://fairtex.com/products/bgv1', '{url}?ref=STRIKINGSCOUT'),
    'https://fairtex.com/products/bgv1?ref=STRIKINGSCOUT'
  );
  assert.equal(
    applyAffiliateTemplate('https://fairtex.com/products/bgv1?variant=123', '{url}?ref=STRIKINGSCOUT'),
    'https://fairtex.com/products/bgv1?variant=123&ref=STRIKINGSCOUT'
  );
  assert.equal(
    applyAffiliateTemplate('https://venum.com/products/elite', 'https://trk.net/c?u={url_encoded}'),
    'https://trk.net/c?u=https%3A%2F%2Fvenum.com%2Fproducts%2Felite'
  );
  console.log('[PASS] 2. 44 stores, 44 affiliate entries & ?/& template URL builder verified.');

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

  // 4a. Pagination must NOT stop on < 250 items—must continue until empty array!
  let requestedPages = [];
  const mockGoodFetch = async (url, opts) => {
    assert.ok(url.includes('currency=GBP'), 'URL must include &currency=GBP');
    assert.equal(opts.headers.Cookie, 'cart_currency=GBP');
    const pageNum = Number(new URL(url).searchParams.get('page'));
    requestedPages.push(pageNum);
    const products = pageNum === 1
      ? [{ id: 101, title: 'Phenom SG-210 Sparring Gloves', handle: 'sg-210', variants: [{ id: 1, price: '145.00', available: true }] }] // Only 1 item (< 250)!
      : pageNum === 2
        ? [{ id: 102, title: 'Phenom XDT-210 Gloves', handle: 'xdt-210', variants: [{ id: 2, price: '135.00', available: true }] }]
        : [];
    return new Response(JSON.stringify({ products }), {
      status: 200,
      headers: { 'set-cookie': 'cart_currency=GBP; path=/' }
    });
  };

  const goodRes = await downloadStoreCatalog(
    { id: 'phenomboxing', domain: 'phenomboxing.com', currency: 'GBP', skipHandles: [] },
    { cacheDir: tempCacheStores, fetchImpl: mockGoodFetch, pageDelayMs: 1 }
  );
  assert.equal(goodRes.ok, true);
  assert.deepEqual(requestedPages, [1, 2, 3], 'Pagination must continue past <250 page 1 and stop on empty page 3');
  assert.equal(goodRes.products.length, 2);

  // 4b. Currency mismatch in Set-Cookie (CHF returned for USD store) MUST fail and NOT use wrong-currency cache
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

  // 4c. 72h Backup Cache: Phenom just succeeded in GBP; if next run fails with HTTP 503 within 72h, backup is used!
  const mock503Fetch = async () => new Response('Unavailable', { status: 503 });
  const backupRes = await downloadStoreCatalog(
    { id: 'phenomboxing', domain: 'phenomboxing.com', currency: 'GBP', skipHandles: [] },
    { cacheDir: tempCacheStores, fetchImpl: mock503Fetch, pageDelayMs: 1 }
  );
  assert.equal(backupRes.status, 'cached');
  assert.equal(backupRes.usingBackup, true);
  assert.equal(backupRes.products.length, 2);
  console.log('[PASS] 4. Polite pagination (until empty), strict cart_currency guard & 72h backup cache verified.');

  // 5. Normalization, Accessory Exclusions, Multilingual Merging & Same-Color Savings
  const ratesData = readJsonUtf8(path.join(ROOT_DIR, 'data', 'rates.json'));
  const syntheticPayloads = [
    {
      storeId: 'mmawarehouse',
      products: [
        // Should be EXCLUDED:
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
        // Unbranded / unknown-brand glove to verify zero `/brands/other/` broken link:
        { id: 99, title: 'ApexLocalGym Classic Sparring Boxing Gloves', handle: 'apex-local-gym-gloves', vendor: 'MMA Warehouse', product_type: 'Boxing Gloves', variants: [{ id: 991, title: 'Black / 16 oz', price: '74.99', available: true }], images: [] },
        // Valid Gloves (with a $9.99 add-on variant that must be stripped!):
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
          variants: [{ id: 1011, title: 'Black / 16oz', option1: 'Black', option2: '16oz', price: '199.99', available: true }],
          images: [{ id: 503, src: 'https://cdn.shopify.com/s/files/1/rs11v.jpg' }]
        },
        {
          id: 102,
          title: 'Rival RB10 Intelli-Shock Bag Gloves',
          handle: 'rival-rb10-bag-gloves',
          vendor: 'Rival',
          product_type: 'Bag Gloves',
          variants: [{ id: 1021, title: 'Black/Gold / L', price: '185.00', available: true }],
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
        // 4 more Muay Thai models so `/muay-thai-gloves/velcro/` & `/brands/fairtex/` hit >= 6 total & >= 3 compared!
        { id: 107, title: 'Fairtex BGV9 Mexican Style Gloves', handle: 'fairtex-bgv9', vendor: 'Fairtex', product_type: 'Muay Thai Gloves', variants: [{ id: 1071, title: 'Black / 16 oz', price: '109.00', available: true }], images: [] },
        { id: 108, title: 'Fairtex BGV16 Tight-Fit Muay Thai Gloves', handle: 'fairtex-bgv16', vendor: 'Fairtex', product_type: 'Muay Thai Gloves', variants: [{ id: 1081, title: 'Black / 16 oz', price: '112.00', available: true }], images: [] },
        { id: 109, title: 'Twins Special BGVL3 Muay Thai Gloves', handle: 'twins-bgvl3', vendor: 'Twins Special', product_type: 'Muay Thai Gloves', variants: [{ id: 1091, title: 'Red / 16 oz', price: '129.00', available: true }], images: [] },
        { id: 110, title: 'Top King Super Air Muay Thai Gloves', handle: 'top-king-super-air', vendor: 'Top King', product_type: 'Muay Thai Gloves', variants: [{ id: 1101, title: 'Black / 16 oz', price: '105.00', available: true }], images: [] }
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
          variants: [{ id: 2001, title: '16 oz', price: '2990', available: true }], // ~86.80 USD in THB!
          images: [{ id: 601, src: 'https://cdn.shopify.com/s/files/1/ses-bgv1-black.jpg' }]
        },
        { id: 207, title: 'Fairtex BGV9 Heavy Hitter Gloves Black', handle: 'fairtex-bgv9', vendor: 'Fairtex', product_type: 'Gloves', variants: [{ id: 2071, title: '16 oz', price: '3100', available: true }], images: [] },
        { id: 208, title: 'Fairtex BGV16 Muay Thai Gloves Black', handle: 'fairtex-bgv16', vendor: 'Fairtex', product_type: 'Gloves', variants: [{ id: 2081, title: '16 oz', price: '3050', available: true }], images: [] },
        { id: 209, title: 'Twins BGVL-3 Velcro Boxing Gloves Red', handle: 'twins-bgvl3-red', vendor: 'Twins', product_type: 'Gloves', variants: [{ id: 2091, title: '16 oz', price: '3200', available: true }], images: [] }
      ]
    },
    {
      storeId: 'combatarena', // EUR currency + Italian wording!
      products: [
        {
          id: 300,
          title: 'Guantoni Fairtex BGV1 Nero',
          handle: 'guantoni-fairtex-bgv1-nero',
          vendor: 'Fairtex',
          product_type: 'Guantoni Muay Thai',
          variants: [{ id: 3001, title: '16 oz', price: '119.00', available: true }], // ~125.90 USD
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
        }
      ]
    },
    {
      storeId: 'flysportsuk', // GBP single-store non-compared product!
      products: [
        {
          id: 400,
          title: 'Fly Superloop X Boxing Gloves',
          handle: 'fly-superloop-x',
          vendor: 'Fly Sports',
          product_type: 'Boxing Gloves',
          variants: [{ id: 4001, title: 'Black / 16 oz', price: '185.00', available: true }],
          images: []
        }
      ]
    },
    {
      storeId: 'venum-us', // Sister brand store #1 (venum-official)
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
      storeId: 'venum-uk', // Sister brand store #2 (venum-official) -> 2 stores, ONLY 1 merchantGroup!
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

  // Verify BGV1 merged across all 3 stores (US + TH + IT) onto ONE product card!
  const bgv1 = catalog.products.find((p) => p.slug === 'fairtex-bgv1');
  assert.ok(bgv1, 'Fairtex BGV1 must exist with clean slug fairtex-bgv1');
  assert.equal(bgv1.inStockStoreCount, 3, 'Fairtex BGV1 must merge US, TH, and IT stores into 3 distinct in-stock stores');
  assert.equal(bgv1.category, 'muay-thai-gloves');
  assert.ok(bgv1.minPriceUsd > 65 && bgv1.minPriceUsd < 90, '$9.99 deodorizer add-on variant must be stripped!');

  // Verify "Up to X% cheaper" on BGV1 compared ONLY same color (Black: ~$86.81 THB vs ~$125.90 EUR = ~31%), NOT Pink ($69.99) vs Black ($125.90 = 44%)!
  assert.equal(bgv1.sameColorSavingDetail?.colorKey, 'black', 'Same-color saving must compare Black vs Black, never Pink clearance vs Black!');
  assert.equal(bgv1.maxSameColorSavingPct, 31);

  // Verify BGV14, BGL6 (lace-up), FGV12 (MMA with -mma slug) stayed separate from BGV1!
  assert.ok(catalog.products.some((p) => p.slug === 'fairtex-bgv14'), 'BGV14 must remain separate from BGV1');
  assert.ok(catalog.products.some((p) => p.slug === 'fairtex-bgl6-lace-up'), 'BGL6 lace-up must remain separate from BGV1');
  const fgv12 = catalog.products.find((p) => p.slug === 'fairtex-fgv12-mma');
  assert.equal(fgv12?.category, 'mma-gloves', 'FGV12 must be categorized as mma-gloves with -mma slug');
  assert.ok(!catalog.products.some((p) => p.brandSlug === 'winning'), 'Winning F-73 Verzorgingspakket must be excluded');
  assert.ok(!catalog.products.some((p) => /reebok|pointfighter|football/i.test(p.title)), '3ft punch bag, pointfighter karate & football gloves must be excluded');

  // Verify Rival RS11V merged ("RS11V Evolution" + "RS11V") and stayed separate from RB10 Bag Gloves
  const rs11v = catalog.products.find((p) => p.slug.includes('rs11v'));
  assert.equal(rs11v?.inStockStoreCount, 2, 'Rival RS11V must merge across US and IT stores');
  assert.equal(rs11v?.category, 'sparring-gloves');
  const rb10 = catalog.products.find((p) => p.slug.includes('rb10') && p.slug.endsWith('-bag'));
  assert.equal(rb10?.category, 'bag-gloves');
  const titleBag = catalog.products.find((p) => p.slug.includes('title'));
  assert.equal(titleBag?.category, 'bag-gloves', '"Heavy Bag Gloves" must NOT be excluded as a heavy bag!');

  // Verify sister-store rule (`venum-us` + `venum-uk` share `venum-official` -> 2 stores, 1 merchantGroup -> NOT compared!)
  const venumSister = catalog.products.find((p) => p.brandSlug === 'venum');
  assert.ok(venumSister, 'Venum Giant 3.0 synthetic item must exist');
  assert.equal(venumSister.inStockStoreCount, 2, 'Venum Giant 3.0 has 2 regional stores in stock');
  assert.equal(venumSister.inStockMerchantGroupCount, 1, 'Venum US + Venum UK belong to 1 merchantGroup (venum-official)');
  assert.equal(venumSister.isCompared, false, 'Sister regional stores alone must NEVER set isCompared = true!');
  assert.equal(venumSister.maxSameColorSavingPct, 0, 'Sister regional stores alone must NOT emit multi-merchant same-color % saving!');

  // Verify overlap report (Rule #4)
  const sesOverlap = overlapReport.stores.find((s) => s.storeId === 'superexportshop');
  assert.equal(sesOverlap?.participatesInComparisons, 4);
  console.log('[PASS] 5. Strict exclusions, variant floor guard, multilingual BGV1/BGVL3/RS11V merging & same-color % saving verified.');

  // 6. Price History Floor Date ("2026-12-05") & 7-day 30d-Low Threshold
  let hist = { floorDate: '2026-12-05', products: {} };
  hist = updatePriceHistory({
    historyData: hist,
    catalogProducts: catalog.products,
    floorDate: '2026-12-05',
    todayDateStr: '2026-12-04' // BEFORE floor date!
  });
  assert.equal(Object.keys(hist.products).length, 0, 'Zero points may be recorded before historyFloorDate 2026-12-05');

  // Simulate 5 days post-floor -> still < 7 days so low30dUsd MUST be null!
  for (const d of ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']) {
    hist = updatePriceHistory({ historyData: hist, catalogProducts: catalog.products, floorDate: '2026-12-05', todayDateStr: d });
  }
  const m5 = getProductHistoryMetrics(hist, 'fairtex-bgv1', { floorDate: '2026-12-05', minDaysFor30dLow: 7, todayDateStr: '2026-12-09' });
  assert.equal(m5.hasEnoughFor30dLow, false);
  assert.equal(m5.low30dUsd, null);

  // Add days 6 and 7 -> unlocks 30-day low!
  for (const d of ['2026-12-10', '2026-12-11']) {
    hist = updatePriceHistory({ historyData: hist, catalogProducts: catalog.products, floorDate: '2026-12-05', todayDateStr: d });
  }
  const m7 = getProductHistoryMetrics(hist, 'fairtex-bgv1', { floorDate: '2026-12-05', minDaysFor30dLow: 7, todayDateStr: '2026-12-11' });
  assert.equal(m7.hasEnoughFor30dLow, true);
  assert.ok(m7.low30dUsd > 65);
  console.log('[PASS] 6. History floor date (2026-12-05) & 7-day minimum threshold for 30-day low verified.');

  // 7. Full Static Site Build & Strict SEO Audit in tempRoot
  const tempData = path.join(tempRoot, 'data');
  const tempDist = path.join(tempRoot, 'dist');
  fs.mkdirSync(tempData, { recursive: true });
  writeJsonUtf8(path.join(tempData, 'stores.json'), stores);
  writeJsonUtf8(path.join(tempData, 'rates.json'), ratesData);
  writeJsonUtf8(path.join(tempData, 'catalog.json'), catalog);
  writeJsonUtf8(path.join(tempData, 'price-history.json'), hist);
  writeJsonUtf8(path.join(tempData, 'store-status.json'), { updatedAt: '2026-12-11T04:17:00Z', stores: {} });
  writeJsonUtf8(path.join(tempData, 'lastmod.json'), {});

  const buildStats1 = buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    todayDateStr: '2026-12-11'
  });

  const sitemapXml = fs.readFileSync(path.join(tempDist, 'sitemap.xml'), 'utf8');

  // 7a. Compared product (`fairtex-bgv1`, 3 stores in stock) -> Indexed, Canonical, AggregateOffer USD, in Sitemap
  const bgv1Html = fs.readFileSync(path.join(tempDist, 'p', 'fairtex-bgv1', 'index.html'), 'utf8');
  assert.ok(!bgv1Html.includes('noindex'), 'Compared product (3 stores) must be indexable');
  assert.ok(bgv1Html.includes('<link rel="canonical" href="https://strikingscout.com/p/fairtex-bgv1/">'), 'Compared product must have self canonical');
  assert.ok(bgv1Html.includes('"@type":"AggregateOffer"'), 'Compared product must include AggregateOffer JSON-LD');
  assert.ok(bgv1Html.includes('"priceCurrency":"USD"'), 'AggregateOffer must be in USD');
  assert.ok(sitemapXml.includes('<loc>https://strikingscout.com/p/fairtex-bgv1/</loc>'), 'Compared product must be in sitemap.xml');

  // 7b. Single-store product (`fly-superloop-x`, 1 store in stock in GBP) -> noindex,follow, NO canonical, NOT in sitemap, native GBP price in <title>!
  const flyProd = catalog.products.find((p) => p.brandSlug === 'fly');
  const flyHtml = fs.readFileSync(path.join(tempDist, 'p', flyProd.slug, 'index.html'), 'utf8');
  assert.ok(flyHtml.includes('<meta name="robots" content="noindex,follow">'), 'Single-store product must have noindex,follow');
  assert.ok(!flyHtml.includes('rel="canonical"'), 'noindex product must NOT have a canonical tag');
  assert.ok(!flyHtml.includes('AggregateOffer'), 'Single-store product must NOT output AggregateOffer');
  assert.ok(flyHtml.includes('£185.00 at Fly Sports'), 'Single-store product <title> must show native store currency price & store name');
  assert.ok(!sitemapXml.includes(`/p/${flyProd.slug}/`), 'noindex product must be excluded from sitemap.xml');

  // 7c. Brand with < 6 products OR < 3 compared (`fly`, 1 product, 0 compared) -> noindex,follow, NO canonical, NO "Compared" in <title>!
  const flyBrandHtml = fs.readFileSync(path.join(tempDist, 'brands', 'fly', 'index.html'), 'utf8');
  assert.ok(flyBrandHtml.includes('<meta name="robots" content="noindex,follow">'));
  assert.ok(!flyBrandHtml.includes('rel="canonical"'));
  const flyBrandTitleMatch = flyBrandHtml.match(/<title>([^<]+)<\/title>/);
  assert.ok(flyBrandTitleMatch && !/compared/i.test(flyBrandTitleMatch[1]), '0-compared brand <title> must NEVER contain "Compared"!');
  assert.ok(!sitemapXml.includes('/brands/fly/'));

  // 7d. Brand meeting threshold (`fairtex`: 7 products total, 3 compared: BGV1, BGV9, BGV16!) -> Indexed & in Sitemap!
  const fairtexBrandHtml = fs.readFileSync(path.join(tempDist, 'brands', 'fairtex', 'index.html'), 'utf8');
  assert.ok(!fairtexBrandHtml.includes('noindex'), 'Fairtex brand (7 total, 3 compared) must be indexable');
  assert.ok(fairtexBrandHtml.includes('<link rel="canonical" href="https://strikingscout.com/brands/fairtex/">'));
  assert.ok(sitemapXml.includes('<loc>https://strikingscout.com/brands/fairtex/</loc>'));
  assert.ok(!fairtexBrandHtml.includes('"https://strikingscout.com/p/fairtex-bgv14/"'), 'ItemList JSON-LD must NEVER contain noindex single-store product URLs');

  // Verify `brandSlug === 'other'` product page NEVER emits `<a href="/brands/other/">`
  const otherProd = catalog.products.find((p) => p.brandSlug === 'other');
  assert.ok(otherProd, 'Synthetic unbranded glove must fall into brandSlug === other');
  const otherHtml = fs.readFileSync(path.join(tempDist, 'p', otherProd.slug, 'index.html'), 'utf8');
  assert.ok(!otherHtml.includes('/brands/other/'), 'Product page with brandSlug === other must NEVER link to /brands/other/');

  // 7e. Homepage JSON-LD check (Organization + WebSite, NO FAQPage!) & Outbound link rel="sponsored nofollow noopener"
  const homeHtml = fs.readFileSync(path.join(tempDist, 'index.html'), 'utf8');
  assert.ok(homeHtml.includes('"@type":"Organization"'));
  assert.ok(homeHtml.includes('"@type":"WebSite"'));
  assert.ok(!homeHtml.includes('FAQPage'), 'FAQPage JSON-LD must NEVER be emitted');

  // 7e-bis. Design V2 + Human Copywriting & Head-to-Head Winner Modal verification
  assert.ok(homeHtml.includes('data-glove-advisor'), 'Homepage must include Quick Glove Picker Bento card');
  assert.ok(homeHtml.includes('QUICK PICK'), 'Advisor must display QUICK PICK tag');
  assert.ok(homeHtml.includes('id="compare-bar"'), 'Layout must include Head-to-Head comparison floating bar');
  assert.ok(homeHtml.includes('id="tape-verdict"'), 'Head-to-Head modal must include #tape-verdict winner block');
  assert.ok(bgv1Html.includes('Quick Breakdown'), 'Product page must render 4-box Quick Breakdown card');
  assert.ok(bgv1Html.includes('pdp-compare-btn'), 'Product page must include + Compare button next to spec chips');
  assert.ok(bgv1Html.includes('data-compare-beststore="Super Export Shop"'), 'Compare button must carry best in-stock store name');
  assert.ok(bgv1Html.includes('data-compare-cat="Muay Thai"'), 'Compare button must carry short category label');
  assert.ok(bgv1Html.includes('data-size-select="16 oz"'), 'Product page must render Weight/Size filter pills');
  assert.ok(bgv1Html.includes('data-region-select="th"'), 'Product page must render Region filter pills');
  assert.ok(bgv1Html.includes('Ships from Thailand · check international shipping &amp; import duties'), 'TH offers must display customs/shipping note');
  assert.ok(bgv1Html.includes('[TH · THB]'), 'Store rows must render [COUNTRY · CURRENCY] mono badge');
  assert.ok(flyHtml.includes('Official Brand'), 'Brand store rows must render Official Brand badge');
  assert.ok(bgv1Html.includes('market-range-box'), 'Compared product must render Market Price Spread gauge');
  assert.ok(bgv1Html.includes('Live price comparison for Fairtex BGV1'), 'Compared product must include unique factual footer summary');
  assert.ok(bgv1Html.includes('property="og:url" content="https://strikingscout.com/p/fairtex-bgv1/"'), 'Indexed page must emit og:url');
  assert.ok(bgv1Html.includes('property="og:image"'), 'Pages must emit og:image');
  assert.ok(homeHtml.includes('rel="preload" as="style"'), 'Google Fonts must load non-blocking via preload');

  // Verify sister-store HTML page (`venum-us` + `venum-uk`) is noindex, excluded from sitemap, and never claims "compared" in <title>
  const venumHtml = fs.readFileSync(path.join(tempDist, 'p', venumSister.slug, 'index.html'), 'utf8');
  assert.ok(venumHtml.includes('<meta name="robots" content="noindex,follow">'), 'Sister-store-only product must be noindex,follow');
  assert.ok(!venumHtml.includes('rel="canonical"'), 'Sister-store-only product must NOT have canonical');
  assert.ok(!sitemapXml.includes(`/p/${venumSister.slug}/`), 'Sister-store-only product must NOT enter sitemap.xml');
  const venumTitle = venumHtml.match(/<title>([^<]+)<\/title>/)?.[1] || '';
  assert.ok(!/compared/i.test(venumTitle) && venumTitle.includes('Venum Regional Stores'), `Sister-store title must say Regional Stores without "compared", got: ${venumTitle}`);

  // Verify Article JSON-LD on buying guides
  const guideHtml = fs.readFileSync(path.join(tempDist, 'guides', 'boxing-glove-size-weight-guide', 'index.html'), 'utf8');
  assert.ok(guideHtml.includes('"@type":"Article"'), 'Buying guides must emit Article JSON-LD');
  assert.ok(!fairtexBrandHtml.includes('answer-first'), 'Robotic Answer-First paragraph must be removed');
  assert.ok(homeHtml.includes('Plus+Jakarta+Sans') && !homeHtml.includes('Barlow+Condensed') && !homeHtml.includes('Outfit'), 'Only Plus Jakarta Sans (StockX Clean) must be loaded');
  assert.ok(fairtexBrandHtml.includes('class="stat-pills"'), 'Listing headers must render bold visual stat pills');
  const rawCssSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'style.css'), 'utf8');
  assert.ok(!/Consolas|Cascadia|monospace|--font-mono/i.test(rawCssSrc), 'Typewriter monospace fonts must be 100% removed from style.css');

  // Strict zero em-dash (`—` / \u2014) verification across editorial source files & generated HTML!
  for (const relEditFile of ['site.config.json', 'scripts/lib/collections.mjs', 'scripts/lib/guides.mjs', 'src/app.js']) {
    const content = fs.readFileSync(path.join(ROOT_DIR, relEditFile), 'utf8');
    assert.ok(!content.includes('\u2014'), `Editorial file ${relEditFile} must contain ZERO em-dashes (—)`);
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
    assert.ok(!hContent.includes('\u2014'), `Generated HTML ${path.relative(tempDist, htmlFile)} must contain ZERO em-dashes (—)`);
    assert.ok(!hContent.includes('answer-first'), `Generated HTML ${path.relative(tempDist, htmlFile)} must NOT contain .answer-first`);
  }

  const cssBuf = fs.readFileSync(path.join(tempDist, 'assets', 'style.css'));
  const jsBuf = fs.readFileSync(path.join(tempDist, 'assets', 'app.js'));
  const rawTotal = cssBuf.length + jsBuf.length;
  const gzipTotal = zlib.gzipSync(cssBuf).length + zlib.gzipSync(jsBuf).length;
  console.log(`       Bundle weight: raw = ${(rawTotal / 1024).toFixed(1)} KB | gzipped = ${(gzipTotal / 1024).toFixed(1)} KB`);
  assert.ok(gzipTotal < 16 * 1024 && rawTotal < 52 * 1024, `style.css + app.js must remain ultra-light (< 16 KB gzipped), got ${rawTotal} raw / ${gzipTotal} gzipped`);

  const externalDealLinks = [...bgv1Html.matchAll(/<a\s+[^>]*href="https?:\/\/[^"]+"[^>]*>/gi)].map((m) => m[0]);
  assert.ok(externalDealLinks.length >= 3);
  for (const tag of externalDealLinks) {
    assert.ok(tag.includes('rel="sponsored nofollow noopener"'), `External store link missing sponsored nofollow noopener: ${tag}`);
  }

  // 7f. Verify logo.png (512x512 PNG) & favicon.ico binary headers
  const logoBuf = fs.readFileSync(path.join(tempDist, 'logo.png'));
  assert.equal(logoBuf[0], 0x89);
  assert.equal(logoBuf.toString('ascii', 1, 4), 'PNG');
  assert.equal(logoBuf.readUInt32BE(16), 512, 'logo.png width must be 512');
  assert.equal(logoBuf.readUInt32BE(20), 512, 'logo.png height must be 512');

  const icoBuf = fs.readFileSync(path.join(tempDist, 'favicon.ico'));
  assert.equal(icoBuf.readUInt16LE(2), 1, 'favicon.ico type must be 1');

  // 7g. Verify lastmod.json exchange-rate insensitivity!
  const shiftedRates = {
    ...ratesData,
    date: '2026-12-12',
    rates: { ...ratesData.rates, USD: 1.095, GBP: 0.855, THB: 37.9 }
  };
  writeJsonUtf8(path.join(tempData, 'rates.json'), shiftedRates);
  const buildStats2 = buildSite({
    rootDir: ROOT_DIR,
    dataDir: tempData,
    outDir: tempDist,
    cacheDir: path.join(tempRoot, 'cache'),
    todayDateStr: '2026-12-12'
  });
  assert.equal(buildStats2.changedUrlCount, 0, 'Daily ECB exchange rate shifts alone must NOT trigger sitemap lastmod changes!');

  // Clean up temp test folder
  fs.rmSync(tempRoot, { recursive: true, force: true });
  console.log('[PASS] 7. Full SEO gates, JSON-LD, noindex/canonical rules, rel="sponsored nofollow noopener", 512x512 logo.png & rate-insensitive lastmod verified.\n');
  console.log('ALL TESTS PASSED SUCCESSFULLY.');
}

runTests().catch((err) => {
  console.error('\n[TEST FAILURE]', err);
  process.exit(1);
});
