/**
 * Long-tail search collections with direct, practical gym guidance.
 * Indexation threshold enforced in build.mjs:
 *   `totalCount >= collectionMinTotal (6) && comparedCount >= collectionMinCompared (3)`
 */

const WEIGHT_CONTEXT = {
  '4 oz': 'Open-finger fight weight for competition and fast pad work. Too thin for hard sparring.',
  '7 oz': 'Puffy knuckle foam with an open palm so you can shoot takedowns and spar safely.',
  '8 oz': 'Lightest adult fight weight, built for speed on focus mitts and Thai pads.',
  '10 oz': 'Standard pro fight weight with snappy feedback on pads and heavy bags.',
  '12 oz': 'Fast, light, and great for pad rounds or heavy bag combos.',
  '14 oz': 'Solid all-around gym weight if 16 oz feels too bulky on your frame.',
  '16 oz': 'The gym standard for sparring almost everywhere. Enough padding to protect both you and your partner.',
  '18 oz': 'Extra cushion for heavyweights over 200 lbs or anyone protecting sore knuckles.'
};

const COLOR_CONTEXT = {
  black: 'Hides ring canvas marks and old bag scuffs better than any other color.',
  white: 'Clean ring look that makes your shots easy for coaches to spot.',
  red: 'Classic red corner leather seen from Lumpinee Stadium to local boxing smokers.',
  blue: 'Traditional blue corner color that stands out during fast pad rounds.',
  gold: 'Sharp metallic trim, best kept off rough canvas bags so the finish stays clean.',
  pink: 'Same pro foam and wrist support as black or red, easy to spot on a crowded gym rack.',
  green: 'Olive, forest, and emerald finishes that stand out without flashy metallic foil.',
  navy: 'Clean dark navy finish if you want a break from plain black.'
};

function hasOfferColorAndSizeInStock(offer, cKey, sz) {
  if (!offer?.inStock || !offer.variantMatrix) return false;
  return Object.entries(offer.variantMatrix).some(
    ([ck, szMap]) => (ck === cKey || ck.split('-').includes(cKey)) && Boolean(szMap?.[sz])
  );
}

export function buildCollections(catalogProducts, config) {
  const categories = config.categories || [];
  const minTotal = config.collectionMinTotal ?? 6;
  const minCompared = config.collectionMinCompared ?? 3;

  const specs = [];

  for (const cat of categories) {
    const cid = cat.id;
    const cname = cat.name;

    // 1. Weight-based collections tailored to each category (strictly in-stock oz weights!)
    const weightsForCat = cid === 'mma-gloves'
      ? ['4 oz', '7 oz']
      : cid === 'bag-gloves'
        ? ['10 oz', '12 oz', '14 oz', '16 oz']
        : ['8 oz', '10 oz', '12 oz', '14 oz', '16 oz', '18 oz'];

    for (const w of weightsForCat) {
      const wSlug = w.replace(/\s+/g, '-').toLowerCase();
      specs.push({
        category: cid,
        slug: wSlug,
        path: `/${cid}/${wSlug}/`,
        shortLabel: w,
        h1Base: `${w} ${cname}`,
        contextNote: WEIGHT_CONTEXT[w],
        targetSize: w,
        predicate: (p) => p.category === cid && (p.inStockSizes || []).includes(w)
      });
    }

    // 2. Closure collections (for closed & bag gloves)
    if (cid !== 'mma-gloves') {
      specs.push({
        category: cid,
        slug: 'velcro',
        path: `/${cid}/velcro/`,
        shortLabel: 'Velcro / Hook & Loop',
        h1Base: `Velcro ${cname}`,
        contextNote: 'Strap on and off in seconds between rounds without waiting on a coach.',
        predicate: (p) => p.category === cid && p.closure === 'velcro'
      });

      if (cid !== 'bag-gloves') {
        specs.push({
          category: cid,
          slug: 'lace-up',
          path: `/${cid}/lace-up/`,
          shortLabel: 'Lace-Up',
          h1Base: `Lace-Up ${cname}`,
          contextNote: 'Tightest wrist lock you can buy. Grab lace converters if you train solo.',
          predicate: (p) => p.category === cid && p.closure === 'lace-up'
        });
      }
    }

    // 3. Material collections
    specs.push({
      category: cid,
      slug: 'leather',
      path: `/${cid}/leather/`,
      shortLabel: 'Genuine Leather',
      h1Base: `Genuine Leather ${cname}`,
      contextNote: 'Real cowhide takes a week to break in, then outlasts cheap synthetic gloves by years.',
      predicate: (p) => p.category === cid && p.material === 'leather'
    });

    specs.push({
      category: cid,
      slug: 'microfiber',
      path: `/${cid}/microfiber/`,
      shortLabel: 'Microfiber & Synthetic',
      h1Base: `Microfiber & Synthetic ${cname}`,
      contextNote: 'Lighter than leather, dries fast after sweaty rounds, and barely smells.',
      predicate: (p) => p.category === cid && (p.material === 'microfiber' || p.material === 'synthetic')
    });

    // 4. Audience collections
    if (cid === 'boxing-gloves' || cid === 'muay-thai-gloves') {
      specs.push({
        category: cid,
        slug: 'women',
        path: `/${cid}/women/`,
        shortLabel: "Women's Fit",
        h1Base: `Women's ${cname}`,
        contextNote: "Narrower hand pocket and slimmer cuff so smaller hands don't slide around inside.",
        predicate: (p) => p.category === cid && p.audience === 'women'
      });

      specs.push({
        category: cid,
        slug: 'kids',
        path: `/${cid}/kids/`,
        shortLabel: 'Kids & Youth',
        h1Base: `Kids & Youth ${cname}`,
        contextNote: 'Scaled-down grip bar and wrist strap built to protect young hands in 4 oz to 8 oz.',
        predicate: (p) => p.category === cid && p.audience === 'kids'
      });
    }

    // 5. Price tier collections in USD
    const priceTiers = cid === 'mma-gloves' || cid === 'bag-gloves'
      ? [
          { slug: 'under-75', max: 75, label: 'Under $75', note: 'Solid starter pairs under $75 for weekly bag and pad sessions.' },
          { slug: 'under-100', max: 100, label: 'Under $100', note: 'Sturdier wrist straps and denser foam that holds up to daily rounds.' }
        ]
      : [
          { slug: 'under-75', max: 75, label: 'Under $75', note: 'Good starter gloves under $75 for fitness classes and your first months in the gym.' },
          { slug: 'under-100', max: 100, label: 'Under $100', note: 'Strong value under $100, including on-sale Thai leather and tough microfiber shells.' },
          { slug: 'under-150', max: 150, label: 'Under $150', note: 'The sweet zone where real Thai leather from Fairtex, Twins, and Boon usually sits.' }
        ];

    for (const tier of priceTiers) {
      specs.push({
        category: cid,
        slug: tier.slug,
        path: `/${cid}/${tier.slug}/`,
        shortLabel: tier.label,
        h1Base: `${cname} ${tier.label}`,
        contextNote: tier.note,
        predicate: (p) => p.category === cid && p.inStock && p.minPriceUsd <= tier.max
      });
    }

    if (cid === 'boxing-gloves' || cid === 'sparring-gloves' || cid === 'muay-thai-gloves') {
      specs.push({
        category: cid,
        slug: 'pro-tier-200-plus',
        path: `/${cid}/pro-tier-200-plus/`,
        shortLabel: 'Pro Tier ($200+)',
        h1Base: `Pro-Tier ${cname} ($200+)`,
        contextNote: 'Top-shelf fight gear from Cleto Reyes, Winning, Fly, Phenom, Hit N Move, and Rival Guerrero.',
        predicate: (p) => p.category === cid && p.minPriceUsd >= 200
      });
    }

    // 6. Core color collections
    for (const colorKey of ['black', 'white', 'red', 'blue', 'gold', 'pink', 'green', 'navy']) {
      const capColor = colorKey.charAt(0).toUpperCase() + colorKey.slice(1);
      specs.push({
        category: cid,
        slug: colorKey,
        path: `/${cid}/${colorKey}/`,
        shortLabel: capColor,
        h1Base: `${capColor} ${cname}`,
        contextNote: COLOR_CONTEXT[colorKey],
        predicate: (p) => p.category === cid && (p.filterColors || []).includes(colorKey)
      });
    }

    // 7. High-intent 2-attribute long-tail combinations (verified in-stock on exact size / color+size!)
    if (cid === 'boxing-gloves' || cid === 'muay-thai-gloves' || cid === 'sparring-gloves') {
      for (const cKey of ['black', 'white', 'red']) {
        const capC = cKey.charAt(0).toUpperCase() + cKey.slice(1);
        specs.push({
          category: cid,
          slug: `${cKey}-16-oz`,
          path: `/${cid}/${cKey}-16-oz/`,
          shortLabel: `${capC} 16 oz`,
          h1Base: `${capC} 16 oz ${cname}`,
          contextNote: `Live stock and real prices on ${cKey} 16 oz ${cname.toLowerCase()}, the #1 gym sparring setup.`,
          targetSize: '16 oz',
          targetColor: cKey,
          predicate: (p) => p.category === cid && (p.offers || []).some((o) => hasOfferColorAndSizeInStock(o, cKey, '16 oz'))
        });
      }

      specs.push({
        category: cid,
        slug: '16-oz-leather',
        path: `/${cid}/16-oz-leather/`,
        shortLabel: '16 oz Leather',
        h1Base: `16 oz Genuine Leather ${cname}`,
        contextNote: `Real leather 16 oz ${cname.toLowerCase()} built to survive years of weekly sparring.`,
        targetSize: '16 oz',
        predicate: (p) => p.category === cid && p.material === 'leather' && (p.inStockSizes || []).includes('16 oz')
      });

      specs.push({
        category: cid,
        slug: '12-oz-leather',
        path: `/${cid}/12-oz-leather/`,
        shortLabel: '12 oz Leather',
        h1Base: `12 oz Genuine Leather ${cname}`,
        contextNote: `Compact 12 oz leather ${cname.toLowerCase()} for sharp pad rounds and heavy bag work.`,
        targetSize: '12 oz',
        predicate: (p) => p.category === cid && p.material === 'leather' && (p.inStockSizes || []).includes('12 oz')
      });

      specs.push({
        category: cid,
        slug: '16-oz-lace-up',
        path: `/${cid}/16-oz-lace-up/`,
        shortLabel: '16 oz Lace-Up',
        h1Base: `16 oz Lace-Up ${cname}`,
        contextNote: `Locked-in 16 oz lace-up ${cname.toLowerCase()} for hard sparring rounds.`,
        targetSize: '16 oz',
        predicate: (p) => p.category === cid && p.closure === 'lace-up' && (p.inStockSizes || []).includes('16 oz')
      });

      specs.push({
        category: cid,
        slug: '16-oz-velcro',
        path: `/${cid}/16-oz-velcro/`,
        shortLabel: '16 oz Velcro',
        h1Base: `16 oz Velcro ${cname}`,
        contextNote: `Easy-on 16 oz Velcro ${cname.toLowerCase()} for partner drills and live sparring.`,
        targetSize: '16 oz',
        predicate: (p) => p.category === cid && p.closure === 'velcro' && (p.inStockSizes || []).includes('16 oz')
      });
    }
  }

  // 8. Dynamic Brand x Category collections (e.g. /muay-thai-gloves/fairtex/)
  const brandTotals = new Map();
  const brandCatPairs = new Map();
  for (const p of catalogProducts) {
    if (!p.brandSlug || p.brandSlug === 'other') continue;
    brandTotals.set(p.brandSlug, (brandTotals.get(p.brandSlug) || 0) + 1);
    const key = `${p.category}|${p.brandSlug}`;
    if (!brandCatPairs.has(key)) {
      brandCatPairs.set(key, { category: p.category, brand: p.brand, brandSlug: p.brandSlug, count: 0 });
    }
    brandCatPairs.get(key).count++;
  }

  const catNameById = new Map(categories.map((c) => [c.id, c.name]));
  const usedPaths = new Set(specs.map((s) => s.path));

  for (const pair of brandCatPairs.values()) {
    if (pair.count < 2) continue;
    const colPath = `/${pair.category}/${pair.brandSlug}/`;
    if (usedPaths.has(colPath)) continue;
    usedPaths.add(colPath);
    const cname = catNameById.get(pair.category) || 'Gloves';
    specs.push({
      category: pair.category,
      slug: pair.brandSlug,
      path: colPath,
      shortLabel: `${pair.brand}`,
      h1Base: `${pair.brand} ${cname}`,
      contextNote: `Live prices and in-stock oz weights on ${pair.brand} ${cname.toLowerCase()} across trusted fight shops.`,
      isBrandCat: true,
      brandSlug: pair.brandSlug,
      predicate: (p) => p.category === pair.category && p.brandSlug === pair.brandSlug
    });
  }

  // Evaluate every collection against live catalogProducts
  const evaluated = [];
  const brandMinTotal = config.brandMinTotal ?? 6;
  for (const spec of specs) {
    const tSize = spec.targetSize || null;
    let matching = catalogProducts.filter((p) => spec.predicate(p) && (!tSize || Boolean(p.sizeOffers?.[tSize])));
    if (matching.length === 0) continue;

    const storeIds = new Set();
    const merchantGroups = new Set();
    let comparedCount = 0;
    let minPriceUsd = 0;

    if (tSize) {
      for (const p of matching) {
        for (const o of p.offers || []) {
          if (!o.inStock || !(o.inStockSizes || []).includes(tSize)) continue;
          if (spec.targetColor && !hasOfferColorAndSizeInStock(o, spec.targetColor, tSize)) continue;
          storeIds.add(o.storeId);
          merchantGroups.add(o.merchantGroup || o.storeId);
        }
      }
      comparedCount = matching.filter((p) => (p.sizeOffers?.[tSize]?.inStockMerchantGroupCount || 0) >= 2).length;
      minPriceUsd = Math.min(...matching.map((p) => p.sizeOffers[tSize].minPriceUsd));
      matching = [...matching].sort((a, b) => {
        const sa = a.sizeOffers[tSize];
        const sb = b.sizeOffers[tSize];
        const ca = Number((sa?.inStockMerchantGroupCount || 0) >= 2);
        const cb = Number((sb?.inStockMerchantGroupCount || 0) >= 2);
        return cb - ca
          || (sb?.inStockStoreCount || 0) - (sa?.inStockStoreCount || 0)
          || (sa?.minPriceUsd || 999999) - (sb?.minPriceUsd || 999999)
          || a.title.localeCompare(b.title);
      });
    } else {
      const compared = matching.filter((p) => p.isCompared);
      const inStock = matching.filter((p) => p.inStock);
      for (const p of matching) {
        for (const o of p.offers || []) {
          if (o.inStock) {
            storeIds.add(o.storeId);
            merchantGroups.add(o.merchantGroup || o.storeId);
          }
        }
      }
      if (storeIds.size === 0) {
        for (const p of matching) {
          for (const o of p.offers || []) storeIds.add(o.storeId);
        }
      }
      const priceSource = inStock.length > 0 ? inStock : matching;
      minPriceUsd = Math.min(...priceSource.map((p) => p.minPriceUsd));
      comparedCount = compared.length;
    }

    const totalCount = matching.length;
    let isIndexable = totalCount >= minTotal && comparedCount >= minCompared && merchantGroups.size >= 2;

    // Prevent Brand vs Category x Brand SEO cannibalization when >= 80% of the brand's catalog is in this single category
    if (isIndexable && spec.isBrandCat) {
      const bTotal = brandTotals.get(spec.brandSlug) || 0;
      if (bTotal >= brandMinTotal && totalCount / bTotal >= 0.8) {
        isIndexable = false;
      }
    }

    evaluated.push({
      category: spec.category,
      slug: spec.slug,
      path: spec.path,
      shortLabel: spec.shortLabel,
      h1Base: spec.h1Base,
      contextNote: spec.contextNote,
      targetSize: tSize,
      products: matching,
      totalCount,
      comparedCount,
      storeCount: storeIds.size,
      minPriceUsd,
      isIndexable
    });
  }

  const jaccard = (a, b) => {
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    const union = a.size + b.size - inter;
    return union === 0 ? 0 : inter / union;
  };
  const catInStockSets = new Map();
  for (const cat of categories) {
    catInStockSets.set(cat.id, new Set(catalogProducts.filter((p) => p.category === cat.id && p.inStock).map((p) => p.slug)));
  }
  const acceptedByCat = new Map();
  for (const col of evaluated) {
    if (!col.isIndexable) continue;
    const colSet = new Set(col.products.map((p) => p.slug));
    const catSet = catInStockSets.get(col.category) || new Set();
    const sibs = acceptedByCat.get(col.category) || [];
    if ((catSet.size >= 12 && jaccard(colSet, catSet) >= 0.9) || sibs.some((s) => jaccard(colSet, s) >= 0.9)) {
      col.isIndexable = false;
    } else {
      sibs.push(colSet);
      acceptedByCat.set(col.category, sibs);
    }
  }

  return evaluated;
}
