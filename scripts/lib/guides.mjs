import { formatMoney } from './rates.mjs';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function computeStatsForSubset(products) {
  const inStock = products.filter((p) => p.inStock && Number.isFinite(p.minPriceUsd));
  if (inStock.length === 0) {
    return { count: products.length, compared: 0, minUsd: null, medianUsd: null };
  }
  const sortedPrices = inStock.map((p) => p.minPriceUsd).sort((a, b) => a - b);
  const mid = Math.floor(sortedPrices.length / 2);
  const medianUsd = sortedPrices.length % 2 === 0
    ? (sortedPrices[mid - 1] + sortedPrices[mid]) / 2
    : sortedPrices[mid];

  return {
    count: products.length,
    compared: products.filter((p) => p.isCompared).length,
    minUsd: sortedPrices[0],
    medianUsd: Math.round(medianUsd)
  };
}

function renderTopComparedLinks(products, limit = 4) {
  const compared = products.filter((p) => p.isCompared).slice(0, limit);
  if (compared.length === 0) return '';
  const items = compared.map((p) => (
    `<li><a href="/p/${escapeHtml(p.slug)}/"><strong>${escapeHtml(p.title)}</strong></a> · from <span data-price-amount="${p.minPriceUsd}" data-price-currency="USD">${formatMoney(p.minPriceUsd, 'USD')}</span> (${p.inStockStoreCount} shops in stock)</li>`
  )).join('');
  return `<div class="guide-live-box"><h4>Popular Pairs to Compare Right Now</h4><ul>${items}</ul></div>`;
}

/**
 * Returns 3 straight-talking buying guides backed by live catalog stats. Zero AI fluff, zero em-dashes.
 */
export function buildGuides(catalog, config) {
  const products = catalog?.products || [];
  const totalModels = catalog?.stats?.totalProducts || 0;
  const totalCompared = catalog?.stats?.comparedProducts || 0;
  const storeCount = catalog?.stats?.totalStores || 42;

  const stats10oz = computeStatsForSubset(products.filter((p) => p.allSizes.includes('10 oz') && p.category !== 'mma-gloves'));
  const stats12oz = computeStatsForSubset(products.filter((p) => p.allSizes.includes('12 oz')));
  const stats14oz = computeStatsForSubset(products.filter((p) => p.allSizes.includes('14 oz')));
  const stats16oz = computeStatsForSubset(products.filter((p) => p.allSizes.includes('16 oz')));
  const stats4ozMma = computeStatsForSubset(products.filter((p) => p.category === 'mma-gloves' && p.allSizes.includes('4 oz')));
  const stats7ozMma = computeStatsForSubset(products.filter((p) => p.category === 'mma-gloves' && p.allSizes.includes('7 oz')));

  const boxingProds = products.filter((p) => p.category === 'boxing-gloves');
  const muayThaiProds = products.filter((p) => p.category === 'muay-thai-gloves');
  const sparringProds = products.filter((p) => p.category === 'sparring-gloves');
  const leatherProds = products.filter((p) => p.material === 'leather');
  const microProds = products.filter((p) => p.material === 'microfiber' || p.material === 'synthetic');
  const velcroProds = products.filter((p) => p.closure === 'velcro');
  const laceProds = products.filter((p) => p.closure === 'lace-up');

  const boxStats = computeStatsForSubset(boxingProds);
  const thaiStats = computeStatsForSubset(muayThaiProds);
  const sparStats = computeStatsForSubset(sparringProds);
  const leatherStats = computeStatsForSubset(leatherProds);
  const microStats = computeStatsForSubset(microProds);

  const fmtStat = (s, fallback = 'checked daily') =>
    s.minUsd != null ? `from ${formatMoney(s.minUsd, 'USD')} (median ~${formatMoney(s.medianUsd, 'USD', { wholeIfClean: true })}, ${s.count} models)` : fallback;

  return [
    {
      slug: 'boxing-glove-size-weight-guide',
      path: '/guides/boxing-glove-size-weight-guide/',
      title: 'What Oz Gloves Should You Buy? (8 oz to 18 oz Chart)',
      metaTitle: `Boxing & Muay Thai Glove Size Guide (8 oz to 18 oz Chart) | ${config.siteName}`,
      metaDescription: `Pick the right glove weight (10 oz, 12 oz, 14 oz, 16 oz, or 4 oz and 7 oz MMA) for bags, pads, and sparring, with live prices across ${storeCount} shops.`,
      readingMinutes: 4,
      shortSummary: '8 oz to 18 oz weight chart',
      summary: 'Pick the right ounce weight for bags, pads, or sparring without guessing, and see why one pair cannot do everything forever.',
      faqs: [
        ['What ounce boxing gloves should I buy for sparring?', 'Almost every boxing and Muay Thai gym requires 16 oz gloves for adult sparring (or 18 oz over 95 kg / 210 lbs) so the knuckle foam stays soft enough to protect training partners.'],
        ['Can I use my sparring gloves on the heavy bag?', 'Avoid it once you spar regularly. Heavy bag rounds pack down foam quickly, making even 16 oz gloves feel rock-hard in sparring. Run a dedicated 10-12 oz pair for bags and pads.'],
        ['Should I measure glove fit with hand wraps on?', 'Yes. Always try gloves on over standard 180-inch (4.5 m) hand wraps, as bare-hand sizing runs misleadingly loose.']
      ],
      bodyHtml: `
        <p class="guide-lead">
          Boxing and Muay Thai gloves are sized by <strong>weight in ounces (oz)</strong>, not S, M, or L. More ounces simply means thicker padding over your knuckles. Dial in your body weight and gym session in our 3D oz calculator below.
        </p>
        <div data-guide-lab="striking-oz-calc"></div>
        ${totalModels > 0 ? `<p class="guide-stat-callout">Live catalog check: we currently track <strong>${totalModels} glove models</strong> (${totalCompared} in stock at 2+ shops) across <strong>${storeCount} fight shops</strong>.</p>` : ''}

        <h2>Quick Weight Chart by Gym Use</h2>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>Weight</th>
                <th>What It's For</th>
                <th>Your Body Weight</th>
                <th>Live Prices</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>8 oz - 10 oz</strong></td>
                <td>Fight night, Thai pads, focus mitts, speed work</td>
                <td>Any weight (pads &amp; fights)</td>
                <td>${escapeHtml(fmtStat(stats10oz))}</td>
              </tr>
              <tr>
                <td><strong>12 oz</strong></td>
                <td>Daily pad work, heavy bag rounds, smaller beginners</td>
                <td>Under 65 kg (145 lbs)</td>
                <td>${escapeHtml(fmtStat(stats12oz))}</td>
              </tr>
              <tr>
                <td><strong>14 oz</strong></td>
                <td>All-around class work and light technical sparring</td>
                <td>65 - 78 kg (145 - 172 lbs)</td>
                <td>${escapeHtml(fmtStat(stats14oz))}</td>
              </tr>
              <tr>
                <td><strong>16 oz</strong></td>
                <td><strong>Standard sparring size</strong> at almost every gym</td>
                <td>70 - 92 kg (155 - 205 lbs)</td>
                <td>${escapeHtml(fmtStat(stats16oz))}</td>
              </tr>
              <tr>
                <td><strong>18 oz</strong></td>
                <td>Heavyweight sparring or extra protection for sore hands</td>
                <td>Over 92 kg (205+ lbs)</td>
                <td>In stock across pro brands</td>
              </tr>
              <tr>
                <td><strong>4 oz / 7 oz MMA</strong></td>
                <td>4 oz for fights &amp; mitts, 7 oz puffy style for MMA sparring</td>
                <td>Sized S / M / L / XL by palm width</td>
                <td>4 oz: ${escapeHtml(fmtStat(stats4ozMma))} · 7 oz: ${escapeHtml(fmtStat(stats7ozMma))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on ${config.siteName}.</p>

        <h2>Don't Spar in Your Heavy Bag Gloves</h2>
        <p>
          Hitting hard leather or sand-filled bags week after week packs down the foam inside any glove. Even if the tag still says 16 oz, flat bag foam hits way harder and cuts sparring partners. Once you start sparring regularly, run two pairs:
        </p>
        <ul>
          <li><strong>Bag &amp; Pad Pair (10 oz or 12 oz <a href="/bag-gloves/">Bag Gloves</a>):</strong> Stiffer foam that lasts way longer on the bag and lets you feel if your wrist is straight.</li>
          <li><strong>Sparring Pair (16 oz <a href="/sparring-gloves/">Sparring Gloves</a>):</strong> Kept strictly for partner drills and live rounds so the knuckle padding stays soft.</li>
        </ul>

        <h2>Always Fit Gloves With 180-Inch Wraps On</h2>
        <p>
          Never judge how a glove fits bare-handed. Put on standard <strong>180-inch (4.5 m) wraps</strong> first. Models like the Fairtex BGV16 and Rival RS11V fit snug around the fingers, while the Fairtex BGV1 and Twins BGVL3 leave extra room if you wear gel knuckle guards.
        </p>
        ${renderTopComparedLinks(sparringProds)}
      `
    },
    {
      slug: 'boxing-vs-muay-thai-gloves',
      path: '/guides/boxing-vs-muay-thai-gloves/',
      title: 'Boxing Gloves vs. Muay Thai Gloves: What Actually Changes?',
      metaTitle: `Boxing Gloves vs Muay Thai Gloves: Real Differences | ${config.siteName}`,
      metaDescription: `See how wrist cuffs, palm flex for the clinch, and kick-blocking foam differ between pure boxing gloves and Thai-cut Muay Thai gloves.`,
      readingMinutes: 4,
      shortSummary: 'Cuff flex, clinch & padding cuts',
      summary: 'Why boxing cuffs lock your wrist stiff, why Thai cuffs bend for the clinch, and which hybrid gloves work well for both classes.',
      faqs: [
        ['Can I use boxing gloves in a Muay Thai class?', 'Yes for beginner drills and bag work. Once you clinch and catch body kicks regularly, a shorter Thai cuff and flatter palm make grabbing necks and trapping legs noticeably easier.'],
        ['Why do Muay Thai gloves have padding on the outer edge?', 'Thai gloves distribute extra foam across the back of the hand and outer cuff so blocking roundhouse kicks and knees does not bruise your hands.'],
        ['What is a Mexican-Thai hybrid glove?', 'Hybrids like the Fairtex BGV9, Primo Emblem, or Boon Compact combine longer wrist support with flexible Thai palm articulation for fighters training both boxing and Muay Thai.']
      ],
      bodyHtml: `
        <p class="guide-lead">
          For your first couple of months in beginner classes, either <a href="/boxing-gloves/">boxing gloves</a> or <a href="/muay-thai-gloves/">Muay Thai gloves</a> will get the job done. Inspect the cuff length, palm hinge, and kick-blocking foam in our interactive 3D anatomy viewer below.
        </p>
        <div data-guide-lab="striking-cut-3d"></div>

        <h2>1. Wrist Cuff: Locked Stiff vs. Built to Clinch</h2>
        <p>
          Pure boxing gloves (Cleto Reyes, Rival, Phenom, Fly) have a <strong>longer, stiffer cuff</strong> that runs down your forearm. You never grab necks in boxing, so locking the wrist straight is everything on heavy hooks and overhands.
        </p>
        <p>
          Thai-cut gloves (Twins Special, Fairtex, Top King, Boon, Primo) use a <strong>shorter cuff with more flex at the wrist</strong>. That hinge lets you bend your hand back to lock up the plum clinch and scoop body kicks without fighting your own glove.
        </p>

        <h2>2. Where the Padding Sits</h2>
        <ul>
          <li><strong>Boxing Cut:</strong> Stacks most of the foam right over the front knuckles with a slimmer back profile to sneak through tight guards. (${escapeHtml(fmtStat(boxStats))})</li>
          <li><strong>Muay Thai Cut:</strong> Spreads extra padding over the <strong>back of the hand and outer edge</strong> so blocking kicks and knees doesn't leave your hands bruised. (${escapeHtml(fmtStat(thaiStats))})</li>
          <li><strong>Dedicated Sparring Cut:</strong> Uses softer outer foam in either style so live rounds stay friendly. (${escapeHtml(fmtStat(sparStats))})</li>
        </ul>

        <h2>3. Palm Shape &amp; Thumb Angle</h2>
        <p>
          Muay Thai palms open flatter so you can trap a kicking leg. Boxing gloves curl your fingers tighter around a thick grip bar, which saves your forearms from cramping during 10 straight rounds of punching.
        </p>

        <h2>Training Both? Grab a Hybrid Pair</h2>
        <p>
          If you split your week between boxing and kickboxing or Muay Thai, look at Mexican-Thai hybrids like the Fairtex BGV9, Primo Emblem, or Boon Compact. You get solid wrist support without losing clinch control.
        </p>
        ${renderTopComparedLinks(muayThaiProds)}
      `
    },
    {
      slug: 'velcro-vs-lace-up-leather-vs-microfiber',
      path: '/guides/velcro-vs-lace-up-leather-vs-microfiber/',
      title: 'Velcro vs. Lace-Up & Leather vs. Microfiber: What Lasts?',
      metaTitle: `Velcro vs Lace-Up & Leather vs Microfiber Gloves | ${config.siteName}`,
      metaDescription: `Honest breakdown of Velcro straps vs laces and real cowhide leather vs modern microfiber shells across ${storeCount} fight shops.`,
      readingMinutes: 4,
      shortSummary: 'Straps vs. laces & shell durability',
      summary: 'When laces are worth the hassle, why modern microfiber rivals cowhide, and how to stop your gloves smelling awful.',
      faqs: [
        ['Is real leather better than pro microfiber for boxing gloves?', 'Full-grain cowhide lasts 2 to 4 years and molds to your fist, while pro microfiber (Fairtex BGV14, Rival, Primo) feels broken-in on day one, absorbs less sweat, and dries faster.'],
        ['Are lace-up gloves practical if I train alone?', 'Yes if you pair them with $15 elastic lace-to-velcro converters, giving you lace-up wrist security with 3-second solo on/off convenience.'],
        ['How do I stop boxing gloves from smelling?', 'Unzip your gym bag immediately after class, open the cuffs with cedar inserts or a fan, and wash your 180-inch hand wraps after every session.']
      ],
      bodyHtml: `
        <p class="guide-lead">
          Two things explain most of the price jump from a $60 starter glove to a $200 pro pair: <strong>how it closes at the wrist</strong> (Velcro vs. laces) and <strong>what the shell is made of</strong> (cheap PU, pro microfiber, or real leather). Estimate your glove lifespan below.
        </p>
        <div data-guide-lab="striking-durability-lab"></div>

        <h2>Velcro vs. Lace-Up</h2>
        <div class="table-wrap">
          <table class="guide-table">
            <thead>
              <tr>
                <th>What Matters</th>
                <th>Velcro Strap (${velcroProds.length} models)</th>
                <th>Lace-Up (${laceProds.length} models)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Training Solo</strong></td>
                <td>On and off in 3 seconds between bag rounds</td>
                <td>Need a coach to tie them, or $15 lace-converter straps</td>
              </tr>
              <tr>
                <td><strong>Wrist Support</strong></td>
                <td>Solid, especially dual-strap setups like Hayabusa T3 or Rival V-Strap</td>
                <td>Unbeatable snug fit from your palm halfway down your forearm</td>
              </tr>
              <tr>
                <td><strong>In Sparring</strong></td>
                <td>Keep the hook tab lined up so rough edges don't scratch partners</td>
                <td>Clean, smooth wrist once laces are taped or tucked into a sleeve</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="guide-caption">Live catalog check: prices and availability verified twice daily across ${storeCount} specialist shops on ${config.siteName}.</p>

        <h2>Real Leather vs. Microfiber vs. Cheap Synthetic</h2>
        <ul>
          <li><strong>Real Cowhide or Buffalo Leather (${escapeHtml(fmtStat(leatherStats))}):</strong> Takes a week or two to mold to your fist, then lasts 2 to 4 years of hard gym work. Thai leather (Fairtex, Twins, Boon) and Mexican leather (Cleto Reyes) are proven workhorses.</li>
          <li><strong>Pro Microfiber (${escapeHtml(fmtStat(microStats))}):</strong> High-end synthetics used on the Fairtex BGV14, Rival, and Primo feel soft out of the box, weigh a touch less than cowhide, soak up less sweat, and dry fast.</li>
          <li><strong>Budget PU Plastic (Under $60):</strong> Totally fine for 1 or 2 cardio classes a week, just expect the thumb crease to crack after heavy sweat and bag work.</li>
        </ul>

        <h2>3 Rules so Your Gloves Don't Smell</h2>
        <ol>
          <li><strong>Unzip your bag the minute you get home:</strong> Pull the cuffs wide open and drop in cedar deodorizer bags or set them near a fan. Never leave wet gear sealed overnight.</li>
          <li><strong>Wash your hand wraps every session:</strong> Wraps soak up most of the sweat before it rots the inside liner. Keep 3 or 4 pairs in rotation.</li>
          <li><strong>Wipe them down:</strong> A quick pass with a damp cloth after training keeps salt from drying out real leather seams.</li>
        </ol>
        ${renderTopComparedLinks(leatherProds)}
      `
    }
  ];
}
