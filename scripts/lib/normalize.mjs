import { convertCurrency, roundUsd } from './rates.mjs';
import { buildStoreVariantUrl } from './affiliates.mjs';
import { cleanInlineTitle, compileSkipMatcher } from './download.mjs';

export const CATEGORY_FLOORS_USD = {
  'boxing-gloves': 28,
  'muay-thai-gloves': 28,
  'sparring-gloves': 28,
  'bag-gloves': 22,
  'mma-gloves': 22
};

// Multi-brand retailer names (when vendor equals one of these, inspect title first for real brand)
const RETAILER_VENDORS = new Set([
  'mma warehouse', 'mmawarehouse', 'proboxing', 'pro boxing', 'pro boxing supplies', 'proboxing supplies', 'pro boxing equipment', 'proboxing equipment',
  'box-up nation', 'boxup nation', 'boxupnation',
  'fighters boutique', 'fight trade', 'fight-trade', 'striking supply', 'superare', 'superare fight shop',
  'title boxing', 'title', 'classic fight shop', 'super export shop', 'superexportshop',
  'fightstorepro', 'fightstore pro', 'made4fighters', 'made 4 fighters', 'boxfit uk', 'boxfit',
  'fight equipment uk', 'muay thai boxing', 'muay thai boxing uk', 'muay thailand', 'muaythailand',
  'the fight factory', 'fight factory', 'mma fight store', 'fight gear direct', 'muay thai fight gear',
  'fight2win', 'fight 2 win', 'combat arena', 'combatarena'
]);

// Canonical Brand Definitions (ordered from most specific aliases first; Di Nardo before Leone so "Pelle di Leone" doesn't hijack Di Nardo)
const BRAND_DEFINITIONS = [
  { name: 'Twins Special', slug: 'twins-special', muayThaiCore: true, aliases: ['twins special', 'twins muay thai', 'twins boxing', 'twins'] },
  { name: 'Cleto Reyes', slug: 'cleto-reyes', muayThaiCore: false, aliases: ['deportes cleto reyes', 'cleto reyes', 'reyes'] },
  { name: 'Top King', slug: 'top-king', muayThaiCore: true, aliases: ['top king boxing', 'top king', 'topking'] },
  { name: 'Hit N Move', slug: 'hit-n-move', muayThaiCore: false, aliases: ['hit n move', "hit 'n move", 'hit & move', 'hit and move', 'hitnmove'] },
  { name: 'Fortress Boxing', slug: 'fortress-boxing', muayThaiCore: false, aliases: ['fortress boxing', 'fortress'] },
  { name: 'Punch Equipment', slug: 'punch-equipment', muayThaiCore: false, aliases: ['punch equipment', 'punch boxing', 'punch urban', 'punch trophy', 'punch mexican', 'punch armadillo', 'punch fuerte', 'bag busters'], vendorOnlyAliases: ['punch'] },
  { name: 'Combat Corner', slug: 'combat-corner', muayThaiCore: false, aliases: ['combat corner professional', 'combat corner'] },
  { name: 'Wicked One', slug: 'wicked-one', muayThaiCore: false, aliases: ['wicked one', 'wicked1'] },
  { name: 'Phantom Athletics', slug: 'phantom-athletics', muayThaiCore: false, aliases: ['phantom athletics', 'phantom mma'], vendorOnlyAliases: ['phantom'] },
  { name: '8 Weapons', slug: '8-weapons', muayThaiCore: true, aliases: ['8 weapons', '8weapons', 'eight weapons'] },
  { name: 'Di Nardo', slug: 'di-nardo', muayThaiCore: false, aliases: ['di nardo worldwide', 'di nardo', 'dinardo'] },
  { name: 'Leone 1947', slug: 'leone-1947', muayThaiCore: false, aliases: ['leone 1947', 'leone1947', 'leone sport', 'leone'] },
  { name: 'Box-Up Nation', slug: 'box-up-nation', muayThaiCore: false, aliases: ['box-up nation', 'boxup nation', 'boxupnation'] },
  { name: 'King Pro Boxing', slug: 'king-pro-boxing', muayThaiCore: true, aliases: ['king pro boxing', 'king pro', 'kpb'] },
  { name: 'No Boxing No Life', slug: 'no-boxing-no-life', muayThaiCore: false, aliases: ['no boxing no life', 'nbnl'] },
  { name: 'Paffen Sport', slug: 'paffen-sport', muayThaiCore: false, aliases: ['paffen sport', 'paffen'] },
  { name: 'Green Hill', slug: 'green-hill', muayThaiCore: false, aliases: ['green hill', 'greenhill'] },
  { name: 'SKS Empire', slug: 'sks-empire', muayThaiCore: true, aliases: ['sks empire', 'sksempire', 'sks'] },
  { name: 'Pro-Box', slug: 'pro-box', muayThaiCore: false, aliases: ['pro-box boxing', 'pro box boxing', 'pro-box', 'pro box'] },
  { name: 'Top Ten', slug: 'top-ten', muayThaiCore: false, aliases: ['top ten boxing', 'top ten'] },
  { name: 'Danger Equipment', slug: 'danger-equipment', muayThaiCore: true, aliases: ['danger equipment'] },
  { name: 'Fairtex', slug: 'fairtex', muayThaiCore: true, aliases: ['fairtex europe', 'fairtex fightwear', 'fairtex'] },
  { name: 'Rival', slug: 'rival', muayThaiCore: false, aliases: ['rival boxing gear', 'rival boxing usa', 'rival boxing canada', 'rival boxing europe', 'rival boxing australia', 'rival boxing', 'rival'] },
  { name: 'Venum', slug: 'venum', muayThaiCore: false, aliases: ['venum fight', 'venum boxing', 'ringhorns by venum', 'venum'] },
  { name: 'Yokkao', slug: 'yokkao', muayThaiCore: true, aliases: ['yokkao boxing', 'yokkao'] },
  { name: 'Primo', slug: 'primo', muayThaiCore: true, aliases: ['primo fightwear', 'primo'] },
  { name: 'Hayabusa', slug: 'hayabusa', muayThaiCore: false, aliases: ['hayabusa fightwear', 'hayabusa fight', 'hayabusa'] },
  { name: 'Phenom', slug: 'phenom', muayThaiCore: false, aliases: ['phenom boxing', 'phenom'] },
  { name: 'Fly', slug: 'fly', muayThaiCore: false, aliases: ['fly sports uk', 'fly sports', 'fly boxing', 'fly'] },
  { name: 'Winning', slug: 'winning', muayThaiCore: false, aliases: ['winning japan', 'winning usa', 'winning boxing', 'winning'] },
  { name: 'Superare', slug: 'superare', muayThaiCore: false, aliases: ['superare fightgoods', 'superare fight shop', 'superare'] },
  { name: 'Ringside', slug: 'ringside', muayThaiCore: false, aliases: ['ringside boxing', 'ringside uk', 'ringside'] },
  { name: 'Everlast', slug: 'everlast', muayThaiCore: false, aliases: ['everlast boxing', 'everlast'] },
  { name: 'Boon', slug: 'boon', muayThaiCore: true, aliases: ['boon sport', 'boon muay thai', 'boon'] },
  { name: 'Windy', slug: 'windy', muayThaiCore: true, aliases: ['windy boxing', 'windy muay thai', 'windy thailand', 'windy fight gear', 'windy'] },
  { name: 'Sting', slug: 'sting', muayThaiCore: false, aliases: ['sting sports', 'sting boxing', 'sting international', 'sting'] },
  { name: 'Engage', slug: 'engage', muayThaiCore: false, aliases: ['engage ind', 'engage industries', 'engage'] },
  { name: 'Sanabul', slug: 'sanabul', muayThaiCore: false, aliases: ['sanabul sports', 'sanabul'] },
  { name: 'Revgear', slug: 'revgear', muayThaiCore: false, aliases: ['revgear', 'rev gear'] },
  { name: 'Adidas', slug: 'adidas', muayThaiCore: false, aliases: ['adidas combat sports', 'adidas boxing', 'adidas combat', 'adidas'] },
  { name: 'Nike', slug: 'nike', muayThaiCore: false, aliases: ['nike boxing', 'nike'] },
  { name: 'Casanova', slug: 'casanova', muayThaiCore: false, aliases: ['deportes casanova', 'casanova boxing', 'casanova'] },
  { name: 'Campeon', slug: 'campeon', muayThaiCore: false, aliases: ['campeon boxing', 'campeon'] },
  { name: 'Glez', slug: 'glez', muayThaiCore: false, aliases: ['glez boxing', 'glez'] },
  { name: 'Fumetsu', slug: 'fumetsu', muayThaiCore: false, aliases: ['fumetsu'] },
  { name: 'Tuff', slug: 'tuff', muayThaiCore: true, aliases: ['tuff sport', 'tuff muay thai', 'tuff'] },
  { name: 'Raja', slug: 'raja', muayThaiCore: true, aliases: ['raja boxing', 'raja'] },
  { name: 'Arwut', slug: 'arwut', muayThaiCore: true, aliases: ['arwut fight gear', 'arwut'] },
  { name: 'Thaismai', slug: 'thaismai', muayThaiCore: true, aliases: ['thaismai', 'thai smai'] },
  { name: 'Blegend', slug: 'blegend', muayThaiCore: true, aliases: ['blegend', 'b-legend', 'b legend'] },
  { name: 'RDX', slug: 'rdx', muayThaiCore: false, aliases: ['rdx sports', 'rdx'] },
  { name: 'Playerz', slug: 'playerz', muayThaiCore: false, aliases: ['playerz boxing', 'playerz'] },
  { name: 'Morgan', slug: 'morgan', muayThaiCore: false, aliases: ['morgan sports', 'morgan'] },
  { name: 'Fighting', slug: 'fighting', muayThaiCore: false, aliases: ['fighting sports', 'fighting fury'], vendorOnlyAliases: ['fighting'] },
  { name: 'ProBoxing', slug: 'proboxing', muayThaiCore: false, aliases: ['proboxing supplies', 'pro boxing supplies', 'proboxing equipment', 'pro boxing equipment', 'proboxing'] },
  { name: 'Spartacus', slug: 'spartacus', muayThaiCore: false, aliases: ['spartacus fighting', 'spartacus'] },
  { name: 'Title', slug: 'title', muayThaiCore: false, aliases: ['title boxing', 'title mma', 'title gel', 'title classic', 'title black', 'title pro'], vendorOnlyAliases: ['title'] },
  { name: 'Booster', slug: 'booster', muayThaiCore: true, aliases: ['booster fight gear', 'booster'] },
  { name: 'Yuth', slug: 'yuth', muayThaiCore: true, aliases: ['yuth sport', 'yuth'] },
  { name: 'MK1', slug: 'mk1', muayThaiCore: false, aliases: ['mk1 boxing', 'mk1'] },
  { name: 'Sabas', slug: 'sabas', muayThaiCore: false, aliases: ['sabas fight gear', 'sabas'] },
  { name: 'Benlee', slug: 'benlee', muayThaiCore: false, aliases: ['benlee'] },
  { name: 'Sandee', slug: 'sandee', muayThaiCore: true, aliases: ['sandee thailand', 'sandee boxing', 'sandee'] },
  { name: 'Bytomic', slug: 'bytomic', muayThaiCore: false, aliases: ['bytomic'] },
  { name: 'NYT', slug: 'nyt', muayThaiCore: false, aliases: ['nyt collection', 'nyt'] },
  { name: 'Cimac', slug: 'cimac', muayThaiCore: false, aliases: ['cimac boxing', 'cimac'] },
  { name: 'Kronk', slug: 'kronk', muayThaiCore: false, aliases: ['kronk boxing', 'kronk detroit', 'kronk'] }
];

const BRAND_BY_NAME = new Map(BRAND_DEFINITIONS.map((b) => [b.name.toLowerCase(), b]));

// Multilingual Color & Shade Dictionary (EN, FR, ES, DE, IT, NL, PT)
const COLOR_DEFS = [
  { key: 'black', label: 'Black', hex: '#18181b', terms: ['matte black', 'matt black', 'all black', 'triple black', 'jet black', 'carbon black', 'deep black', 'pitch black', 'blackout', 'black', 'noir', 'noire', 'negro', 'negra', 'schwarz', 'nero', 'nera', 'zwart', 'preto', 'preta', 'stealth', 'onyx', 'obsidian', 'obsidiaan', 'orca', 'dark'] },
  { key: 'white', label: 'White', hex: '#f8fafc', terms: ['pearl white', 'pearly', 'optical white', 'arctic white', 'off white', 'off-white', 'whiteout', 'white', 'blanc', 'blanche', 'blanco', 'blanca', 'weiss', 'bianco', 'bianca', 'wit', 'branco', 'branca', 'ivory', 'cream', 'creme', 'optical', 'arctic', 'chalk', 'snow'] },
  { key: 'red', label: 'Red', hex: '#dc2626', terms: ['blood red', 'cherry red', 'dark red', 'red', 'rouge', 'rojo', 'roja', 'rot', 'rosso', 'rossa', 'rood', 'vermelho', 'vermelha', 'crimson', 'scarlet', 'oxblood'] },
  { key: 'navy', label: 'Navy', hex: '#1e3a8a', terms: ['navy blue', 'nevy blue', 'bleu marine', 'azul marino', 'marineblau', 'blu navy', 'donkerblauw', 'midnight blue', 'navy', 'nevy', 'marine', 'midnight'] },
  { key: 'blue', label: 'Blue', hex: '#2563eb', terms: ['royal blue', 'sky blue', 'baby blue', 'light blue', 'dark blue', 'ice blue', 'electric blue', 'tiffany blue', 'tiffany', 'hellblau', 'blue', 'bleu', 'bleue', 'azul', 'blau', 'blu', 'azzurro', 'blauw', 'cobalt', 'cyan', 'teal', 'turquoise', 'turchese', 'aqua', 'indigo', 'petrol'] },
  { key: 'gold', label: 'Gold', hex: '#eab308', terms: ['metallic gold', 'old gold', 'gold', 'golden', 'dore', 'dorado', 'dorada', 'oro', 'goud', 'dourado', 'champagne'] },
  { key: 'silver', label: 'Silver', hex: '#94a3b8', terms: ['metallic silver', 'silver grey', 'silver gray', 'dark silver', 'silver', 'argent', 'argente', 'plata', 'plateado', 'silber', 'argento', 'zilver', 'prata', 'chrome', 'platinum'] },
  { key: 'grey', label: 'Grey', hex: '#64748b', terms: ['dark grey', 'dark gray', 'light grey', 'light gray', 'ice grey', 'ice gray', 'space grey', 'space gray', 'grey', 'gray', 'gris', 'grise', 'grau', 'sandgrau', 'grigio', 'grijs', 'cinza', 'charcoal', 'gunmetal', 'anthracite', 'slate', 'graphite', 'cement', 'icy', 'neutral'] },
  { key: 'green', label: 'Green', hex: '#16a34a', terms: ['olive green', 'army green', 'military green', 'forest green', 'hunter green', 'dark green', 'light green', 'neon green', 'lime green', 'mint green', 'od green', 'green', 'vert', 'verte', 'verde', 'grun', 'groen', 'olive', 'khaki', 'kaki', 'military', 'emerald', 'lime', 'mint', 'sage', 'jade', 'forest', 'hunter', 'chartreuse', 'volt', 'od'] },
  { key: 'pink', label: 'Pink', hex: '#ec4899', terms: ['hot pink', 'light pink', 'soft pink', 'pastel pink', 'rose gold', 'knockout pink', 'pink', 'rose', 'rosa', 'roze', 'fuchsia', 'magenta', 'coral', 'blush', 'peach', 'candy', 'knockout', 'raspberry', 'rasberry'] },
  { key: 'purple', label: 'Purple', hex: '#9333ea', terms: ['purple', 'purper', 'violet', 'violette', 'morado', 'purpura', 'lila', 'viola', 'paars', 'roxo', 'lavender', 'plum', 'lilac'] },
  { key: 'yellow', label: 'Yellow', hex: '#facc15', terms: ['neon yellow', 'yellow', 'jaune', 'amarillo', 'amarilla', 'gelb', 'giallo', 'geel', 'amarelo', 'mustard', 'lemon', 'maize', 'ochre'] },
  { key: 'orange', label: 'Orange', hex: '#f97316', terms: ['orange', 'naranja', 'arancione', 'oranje', 'laranja', 'tangerine', 'rust', 'copper', 'cooper', 'bronze'] },
  { key: 'burgundy', label: 'Burgundy', hex: '#7f1d1d', terms: ['burgundy', 'bergundy', 'bordeaux', 'maroon', 'wine', 'vino', 'granate', 'garnet', 'weinrot', 'borgogna'] },
  { key: 'brown', label: 'Brown', hex: '#78350f', terms: ['vintage brown', 'dark brown', 'brown', 'marron', 'brun', 'braun', 'marrone', 'bruin', 'marrom', 'tan', 'camel', 'cognac', 'chestnut', 'chocolate', 'cocoa', 'havana', 'latte', 'beige', 'sand', 'taupe'] },
  { key: 'camo', label: 'Camo', hex: '#4d7c0f', terms: ['woodland camo', 'urban camo', 'desert camo', 'dark camo', 'light camo', 'darkcamo', 'lightcamo', 'camo', 'camouflage', 'camuflaje', 'tarn', 'mimetico'] },
  { key: 'multi', label: 'Multi', hex: '#6366f1', terms: ['multicolor', 'multicolour', 'multi-color', 'rainbow', 'tie dye', 'tie-dye', 'iridescent', 'chameleon', 'rwb'] }
];

// Protected compound model names containing color/material words
const PROTECTED_MODEL_PHRASES = [
  ['black diamond', 'blackdiamond'],
  ['title black', 'titleblack'],
  ['gold strike', 'goldstrike'],
  ['gold label', 'goldlabel'],
  ['red label', 'redlabel'],
  ['pink ribbon', 'pinkribbon'],
  ['red line', 'redline'],
  ['blue line', 'blueline'],
  ['white collar', 'whitecollar'],
  ['black mamba', 'blackmamba'],
  ['green hill', 'greenhill'],
  ['dark side', 'darkside'],
  ['dark cloud', 'darkcloud'],
  ['thai camo', 'thaicamo']
];

const VALID_OZ = [4, 6, 7, 8, 10, 12, 14, 16, 18, 20, 22, 24];

// Generic words & multilingual stopwords stripped from model grouping tokens
const GENERIC_MODEL_STOPWORDS = new Set([
  // English sport & product generics
  'boxing', 'muay', 'thai', 'muaythai', 'thaiboxing', 'kickboxing', 'kick', 'k1',
  'mma', 'martial', 'arts', 'combat', 'fight', 'fighting', 'fighter', 'striking',
  'glove', 'gloves', 'mitt', 'mitts', 'sparring', 'spar', 'training', 'bag', 'heavy',
  'workout', 'fitness', 'gym', 'pair', 'adult', 'adults', 'unisex', 'men', 'mens', 'man',
  'new', 'original', 'authentic', 'official', 'series', 'style', 'model', 'gear',
  'colours', 'colors', 'colour', 'color', 'multiple', 'matte', 'matt', 'glossy',
  // Multilingual glove & sport words (FR, ES, DE, IT, NL, PT)
  'boxe', 'boxeo', 'boxen', 'box', 'pugilato', 'boksen',
  'gant', 'gants', 'guante', 'guantes', 'guantilla', 'guantillas',
  'boxhandschuh', 'boxhandschuhe', 'handschuh', 'handschuhe', 'sandsackhandschuhe', 'mmahandschuhe',
  'guantone', 'guantoni', 'guanto', 'guanti', 'guantini',
  'bokshandschoen', 'bokshandschoenen', 'handschoen', 'handschoenen', 'zakhandschoenen',
  'luva', 'luvas', 'saco', 'sac', 'allenamento', 'entrenamiento', 'entrainement',
  'homme', 'hombre', 'herren', 'uomo', 'heren', 'homem', 'paire', 'paar', 'paio',
  // Closure & material descriptors (handled in separate structured attributes)
  'velcro', 'hook', 'loop', 'hookandloop', 'strap', 'lace', 'laced', 'laces', 'laceup', 'lace-up', 'up',
  'lacets', 'lacet', 'cordones', 'cordon', 'schnurung', 'schnur', 'klett', 'klettverschluss', 'lacci', 'strappo', 'klittenband', 'veters', 'veter',
  'leather', 'cowhide', 'cuir', 'cuero', 'piel', 'leder', 'echtleder', 'pelle', 'leer', 'couro',
  'synthetic', 'skintex', 'pu', 'artificial',
  // Prepositions & articles across EN, FR, ES, DE, IT, NL, PT
  'the', 'and', 'for', 'with', 'in', 'of', 'by', 'to', 'on', 'at', 'from',
  'de', 'du', 'des', 'le', 'la', 'les', 'un', 'une', 'et', 'pour', 'avec', 'en', 'au', 'aux',
  'el', 'los', 'las', 'del', 'y', 'para', 'con', 'por',
  'der', 'die', 'das', 'und', 'fur', 'mit', 'aus', 'von',
  'il', 'lo', 'gli', 'di', 'da', 'per',
  'het', 'een', 'van', 'voor', 'met',
  'o', 'os', 'as', 'do', 'da', 'dos', 'das', 'com'
]);

/**
 * Removes accents / diacritics and normalizes special Latin characters.
 */
export function foldAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .replace(/ß/g, 'ss')
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .replace(/ø/gi, 'o');
}

export function slugify(str) {
  return foldAccents(str)
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, '-')
    .replace(/\.+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-');
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Strict Exclusion Check on title, handle, and product_type (multilingual EN, NL, IT, DE, ES, FR, PT).
 */
export function checkGloveExclusion(raw) {
  const cleanTitle = cleanInlineTitle(raw.title);
  const titleNorm = foldAccents(cleanTitle).toLowerCase();
  const rawHandleLower = String(raw.handle || '').trim().toLowerCase();
  const handleNorm = foldAccents(rawHandleLower).replace(/-/g, ' ');
  const typeNorm = foldAccents(raw.product_type || '').toLowerCase().replace(/^product-type_/, '');
  const vendorNorm = foldAccents(raw.vendor || '').toLowerCase();
  const combined = `${titleNorm} | ${handleNorm} | ${typeNorm}`;
  const titleAndType = `${titleNorm} | ${typeNorm}`;

  // 1. Hand wraps, quick wraps, fast wraps, inner gloves, knuckle guards, tape
  if (
    /\b(hand\s*wraps?|handwraps?|quick\s*wraps?|gel\s*wraps?|fast\s*wraps?|mexican\s*wraps?|inner\s*gloves?|under\s*gloves?|undergloves?|binnen\s*handschoen(?:en)?|sotto\s*guanti|innen\s*handschuhe?|unterzieh\s*handschuhe?|knuckle\s*guards?|knuckle\s*pads?|bandages?|bandagen|wickel\s*bandagen|fuss\s*bandagen|zwachtels?|vendas?|vendajes?|fasce|bendaggi|sous\s*gants?|gauze|tapes?)\b/.test(combined) ||
    /\bwraps\b/.test(combined) ||
    /\bwrap\b/.test(typeNorm)
  ) {
    return { excluded: true, reason: 'wraps_tape_or_inner_gloves' };
  }

  // 2. Shin guards, headgear, mouthguards, groin & body protection (EN, NL, IT, DE, ES, FR)
  if (
    /\b(shin\s*guards?|shinguards?|shin\s*insteps?|shin\s*pads?|protege\s*tibias?|espinilleras?|schienbeinschoner|paratibi[ae]|scheenbeschermers?)\b/.test(combined) ||
    /\b(headgear|head\s*gear|head\s*guards?|headguards?|face\s*saver|cheek\s*protector|casques?|kopfschutz|casco|caschett[oi]|hoofdbeschermers?)\b/.test(combined) ||
    /\b(mouthguards?|mouth\s*guards?|mouthpieces?|gum\s*shields?|gumshields?|bitjes?|gebitsbeschermers?|paradenti|mundschutz|zahnschutz|groin|kruisbeschermers?|conchigli[ae]|paraseno|tiefschutz|no\s*foul|abdominal\s*guards?|elbow\s*pads?|elbow\s*guards?|knee\s*pads?|knee\s*guards?|anklets?|ankle\s*guards?|ankle\s*supports?|enkelkousen|cavigliere|ear\s*guards?|chest\s*guards?|chest\s*protectors?|body\s*protectors?)\b/.test(combined)
  ) {
    return { excluded: true, reason: 'protective_gear' };
  }

  // 3. Focus mitts, punch mitts, Thai pads, kick shields, paddles
  if (
    /\b(focus\s*mitts?|focus\s*mits?|micro\s*mits?|punch\s*mitts?|punching\s*mitts?|coaching\s*mitts?|micro\s*mitts?|micromitts?|air\s*mitts?|precision\s*mitts?|catch\s*mitts?|target\s*mitts?|speed\s*mitts?|curved\s*mitts?|hook\s*(?:and|&)\s*jab|thai\s*pads?|kick\s*pads?|kicking\s*pads?|kick\s*shields?|strike\s*shields?|belly\s*pads?|paddles?|paos?|pattes?\s*d\s*ours|pratzen|handpratzen|schlagpolster|colpitori|stootkussens?|trapkussens?|handpads?)\b/.test(combined)
  ) {
    return { excluded: true, reason: 'pads_or_focus_mitts' };
  }
  if (/\bmitts?\b/.test(combined) && !/\bbag\s+mitts?\b/.test(combined) && !/\bbusters?\s+boxing\s+mitts?\b/.test(combined) && !/\bgloves?\b/.test(combined)) {
    return { excluded: true, reason: 'non_bag_mitts' };
  }

  // 4. Apparel, base layers, BJJ Gis, Shorts, Rashguards, Footwear
  if (
    /\b(t\s*shirts?|tshirts?|tees?|tank\s*tops?|singlets?|base\s*layers?|rash\s*vests?|compression\s*tops?|compression\s*shirts?|track\s*tops?|vests?|gilets?|hoodies?|hoody|sweatshirts?|sweaters?|jackets?|windbreakers?|tracksuits?|tut[ae]|magli[ae]|joggers?|sweatpants?|pants|trousers|broek(?:en)?|hosen?|pantaloncini|shorts?|trunks?|rashguards?|rash\s*guards?|spats|leggings|tights|sports?\s*bra|crop\s*tops?|robes?|gi|kimonos?|belts?|hats?|caps?|beanies?|snapbacks?|headbands?|socks?|shoes?|boots?|boxschuhe?|boxstiefel|slides|sandals|flip\s*flops?|towels?)\b/.test(combined)
  ) {
    return { excluded: true, reason: 'apparel_or_footwear' };
  }

  // 5. Punching bags (EXCEPT when followed by gloves/mitts!) & Gym bags
  if (
    /\b(heavy\s+bags?|punching\s+bags?|punch\s+bags?|speed\s+bags?|double\s+end\s+bags?|maize\s+bags?|aqua\s+bags?|wrecking\s+balls?|uppercut\s+bags?|wall\s+bags?|teardrop\s+bags?|banana\s+bags?|freestanding\s+bags?|free\s+standing\s+bags?|reflex\s+bags?|reflex\s+balls?|slip\s+bags?|mini\s+bags?|bokszak(?:ken)?|boxsack)(?!\s+(?:boxing\s+|muay\s+thai\s+|training\s+|super\s+|pro\s+)?(?:gloves?|mitts?)\b)/.test(combined) ||
    /\b\d+\s*ft\b/.test(combined) ||
    /\b(gym\s+bags?|gear\s+bags?|duffels?|duffles?|backpacks?|rucksacks?|holdalls?|tote\s+bags?|kit\s+bags?|mesh\s+bags?|carry\s+bags?|sporttas(?:sen)?|rugzak(?:ken)?|borson[ei]|zain[oi]|sporttaschen?|skipping\s+ropes?|jump\s+ropes?|speed\s+ropes?|grappling\s+dumm(?:y|ies))\b/.test(combined)
  ) {
    return { excluded: true, reason: 'bags_or_equipment' };
  }

  // 6. Deodorizers, cleaners, keychains, mini/jumbo gloves, wallets, clocks, converters, gift cards, medical/nitrile gloves
  if (
    /\b(deodorizers?|deodorisers?|fresheners?|glove\s*dogs?|dryers?|sprays?|disinfectants?|sanitizers?|cleaners?|verzorging|verzorgingspakket(?:ten)?|pflegesets?|balms?|liniments?|thai\s*oil|namman|ointments?|keychains?|key\s*chains?|key\s*rings?|keyrings?|sleutelhangers?|portachiavi|schlusselanhanger|wallets?|portefeuilles?|clocks?|mini\s*gloves?|mini\s*boxing|miniatures?|autographs?|signed|displays?|ornaments?|souvenirs?|troph(?:y|ies)|pendants?|necklaces?|mugs?|bottles?|shakers?|stickers?|decals?|patches|posters?|banners?|flags?|gift\s*cards?|vouchers?|e\s*gifts?|converters?|lace\s*n\s*loop|attachments?|replacement\s*laces?|mystery\s*box|nitrile|latex|surgical|cutman)\b/.test(combined)
  ) {
    return { excluded: true, reason: 'accessory_or_novelty' };
  }
  // Decorative jumbo / giant gloves (keep Venum Giant, which is a genuine pro boxing glove line!)
  if (/\b(jumbo|giant)\b/.test(combined) && !/\bvenum\b/.test(`${combined} | ${vendorNorm}`)) {
    return { excluded: true, reason: 'jumbo_or_giant_novelty' };
  }

  // 7. Wholesale cartons, custom gym bulk orders/configurators & multi-equipment kits/sets/bundles
  if (
    /\b(carton\s+of|cartons?|\d+\s*ctn|\d+\s*pairs|pack\s+of\s+(?:[2-9]|\d{2,})|box\s+of\s+\d+|wholesale|club\s+pack|gym\s+pack|custom\s+logo|configurators?|25\s+custom|bundles?|bundels?|pakket(?:ten)?|set\s+with|kit\s+with|starter\s+kit|starter\s+set|starter\s+pack|combo\s+set|combo\s+pack|sparring\s+set|gear\s+set|with\s+shin|and\s+shin|with\s+head|with\s+wraps?|with\s+handwraps?)\b/.test(combined) ||
    /\b(kits?|sets?)\b/.test(titleAndType) ||
    /(?:\+|\&)\s*(?:shin|head|wrap|handwrap|mouth)/.test(combined)
  ) {
    return { excluded: true, reason: 'bundle_or_wholesale' };
  }

  // 8. Non-combat / semi-contact karate, TKD pointfighter, moto/MX, lifting & receiver football gloves
  if (/\b(weightlifting|lifting\s+gloves?|hyperlift|cycling\s+gloves?|motorbike|motorcycle|mx|motocross|winter\s+gloves?|golf\s+gloves?|work\s+gloves?|baseball\s+gloves?|goalie\s+gloves?|goalkeeper\s+gloves?|football\s+gloves?|karate\s+(?:mitts?|gloves?)|taekwon[\s-]*do|wtf\s+approved|point[\s-]*fighters?|point\s+gloves?|semi[\s-]*contact)\b/.test(combined)) {
    return { excluded: true, reason: 'non_combat_gloves' };
  }

  // 8b. Custom glove configurators without any real ounce or S-XL variant size (`custom-hmit-boxing-gloves`)
  if (/\bcustom\b/.test(titleNorm)) {
    const titleSz = extractSizesFromVariant(cleanTitle, false);
    const anyVarSz = Array.isArray(raw.variants) && raw.variants.some((v) => {
      const txt = [v?.title, v?.option1, v?.option2, v?.option3].filter(Boolean).join(' / ');
      return extractSizesFromVariant(txt, true).length > 0;
    });
    if (titleSz.length === 0 && !anyVarSz) {
      return { excluded: true, reason: 'custom_configurator_without_sizes' };
    }
  }

  // 8c. Cloned contradictory handles (`-copy` / `copy-of-` where handle code != title code, e.g. rs100-...-copy on RB10)
  if (/(?:^|-)copy(?:-of-|-|$)/.test(rawHandleLower)) {
    const codeRe = /\b(rs\d+v?|rb\d+|rmx\d*|bgv\d+|bgl\d+|fgv\d+|bgvl\d+)\b/g;
    const handleCodes = [...handleNorm.matchAll(codeRe)].map((m) => m[1]);
    const titleCodes = [...titleNorm.replace(/-/g, ' ').matchAll(codeRe)].map((m) => m[1]);
    if (handleCodes.length > 0 && titleCodes.length > 0 && !handleCodes.some((hc) => titleCodes.includes(hc))) {
      return { excluded: true, reason: 'cloned_contradictory_handle' };
    }
  }

  // 9. Positive Combat Glove Verification
  const hasGloveWord = /\b(gloves?|bag\s+mitts?|busters?\s+boxing\s+mitts?|gants?|guantes?|guantillas?|boxhandschuhe?|sandsackhandschuhe?|mmahandschuhe?|handschuhe?|guantoni|guanti|guantini|bokshandschoenen|zakhandschoenen|handschoenen|luvas?)\b/.test(combined);
  if (!hasGloveWord) {
    const variantText = Array.isArray(raw.variants) ? raw.variants.map((v) => v.title || '').join(' ') : '';
    const hasOz = /\b(4|6|7|8|10|12|14|16|18|20|22|24)\s*oz\b/i.test(`${raw.title} ${variantText}`);
    const hasKnownCode = /\b(bgv\d+|bgl\d+|fgv\d+|bgvl\d+|rs\d+v?|rb\d+|sg-\d+|xdt-\d+|ss[123]\.0|ms-[2-7]00b?)\b/i.test(titleNorm);
    if (!(hasOz && hasKnownCode)) {
      return { excluded: true, reason: 'not_a_glove' };
    }
  }

  return { excluded: false, reason: null };
}

/**
 * Detects canonical brand using non-consuming right boundary lookahead `(?=[^a-z0-9]|$)`.
 */
export function detectBrand(raw, store) {
  const titleNorm = foldAccents(raw.title || '').toLowerCase();
  const vendorNorm = foldAccents(raw.vendor || '').toLowerCase().replace(/^brand_/, '').trim();
  const vendorIsRetailer = !vendorNorm || RETAILER_VENDORS.has(vendorNorm);

  const matchInText = (text, allowVendorOnly = false) => {
    if (!text) return null;
    for (const b of BRAND_DEFINITIONS) {
      const aliases = allowVendorOnly && b.vendorOnlyAliases
        ? [...b.aliases, ...b.vendorOnlyAliases]
        : b.aliases;
      for (const alias of aliases) {
        const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(alias)}(?=[^a-z0-9]|$)`, 'i');
        if (re.test(text)) return b;
      }
    }
    return null;
  };

  let titleBrand = matchInText(titleNorm, false);
  if (!titleBrand && /^title\s+[a-z0-9]/i.test(titleNorm)) {
    titleBrand = BRAND_BY_NAME.get('title');
  }

  if (store?.type === 'brand' && store.brand) {
    const storeBrandDef = BRAND_BY_NAME.get(store.brand.toLowerCase()) || {
      name: store.brand,
      slug: slugify(store.brand),
      muayThaiCore: false,
      aliases: [store.brand.toLowerCase()]
    };
    // Some brand stores (e.g. phantom-athletics.com) also stock Fairtex or Twins Special - honor explicit guest brand if vendor/title clearly names it
    const vendorGuest = vendorNorm && vendorNorm !== storeBrandDef.name.toLowerCase() ? matchInText(vendorNorm, false) : null;
    if (vendorGuest && vendorGuest.slug !== storeBrandDef.slug) return vendorGuest;
    if (titleBrand && titleBrand.slug !== storeBrandDef.slug && /\b(twins|fairtex|cleto\s+reyes|winning|rival)\b/i.test(titleNorm)) {
      return titleBrand;
    }
    return storeBrandDef;
  }

  if (vendorIsRetailer && titleBrand) {
    return titleBrand;
  }

  const vendorBrand = matchInText(vendorNorm, true);
  if (vendorBrand) {
    if (titleBrand && titleBrand.slug !== vendorBrand.slug && (RETAILER_VENDORS.has(vendorNorm) || vendorBrand.slug === 'leone-1947')) {
      return titleBrand;
    }
    return vendorBrand;
  }

  if (titleBrand) return titleBrand;

  if (vendorNorm && !vendorIsRetailer && vendorNorm.length >= 2 && vendorNorm.length <= 32) {
    const cleanName = String(raw.vendor).replace(/^brand_/i, '').trim();
    return { name: cleanName, slug: slugify(cleanName), muayThaiCore: false, aliases: [vendorNorm] };
  }

  if (store?.id === 'combatarena' && /\barena\b/i.test(titleNorm)) {
    return { name: 'Combat Arena', slug: 'combat-arena', muayThaiCore: false, aliases: ['combat arena', 'arena'] };
  }
  if (store?.id === 'proboxing') {
    return BRAND_BY_NAME.get('proboxing');
  }

  return { name: 'Other', slug: 'other', muayThaiCore: false, aliases: [] };
}

/**
 * Extracts canonical color hits from text using non-consuming lookahead `(?=[^a-z0-9]|$)`.
 */
export function extractColorsFromText(text) {
  if (!text) return [];
  let norm = foldAccents(text).toLowerCase();
  for (const [phrase] of PROTECTED_MODEL_PHRASES) {
    norm = norm.replaceAll(phrase, ' ');
  }

  const hits = [];
  for (const c of COLOR_DEFS) {
    for (const term of c.terms) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(term)}(?=[^a-z0-9]|$)`, 'i');
      const m = re.exec(norm);
      if (m) {
        hits.push({ key: c.key, label: c.label, hex: c.hex, index: m.index });
        break;
      }
    }
  }

  hits.sort((a, b) => a.index - b.index);
  const unique = [];
  const seen = new Set();
  for (const h of hits) {
    if (!seen.has(h.key)) {
      seen.add(h.key);
      unique.push(h);
    }
  }
  return unique;
}

export function buildColorIdentity(colorHits) {
  if (!colorHits || colorHits.length === 0) {
    return { key: 'unknown', label: 'Standard', primaryHex: '#475569', baseColors: [] };
  }
  if (colorHits.length === 1) {
    const c = colorHits[0];
    return { key: c.key, label: c.label, primaryHex: c.hex, baseColors: [c.key] };
  }
  const top2 = colorHits.slice(0, 2);
  return {
    key: `${top2[0].key}-${top2[1].key}`,
    label: `${top2[0].label} / ${top2[1].label}`,
    primaryHex: top2[0].hex,
    baseColors: top2.map((c) => c.key)
  };
}

/**
 * Extracts ounce weight ("4 oz" .. "24 oz") or glove size ("S" .. "XXL") from variant/title text.
 */
export function extractSizesFromVariant(variantText, allowLetterSizes = true) {
  const sizes = [];
  if (!variantText) return sizes;
  const norm = foldAccents(variantText).toLowerCase();

  const ozRegex = /\b(4|6|7|8|10|12|14|16|18|20|22|24)(?:\s*|-)?(?:oz\.?|onces?|onzas?|unzen)\b/gi;
  let m;
  while ((m = ozRegex.exec(norm)) !== null) {
    const n = Number(m[1]);
    if (VALID_OZ.includes(n)) {
      const label = `${n} oz`;
      if (!sizes.includes(label)) sizes.push(label);
    }
  }

  if (sizes.length === 0 && /^\s*(4|6|7|8|10|12|14|16|18|20|22|24)(?:\.0)?\s*$/.test(norm)) {
    const n = Number(norm.trim());
    if (VALID_OZ.includes(n)) sizes.push(`${n} oz`);
  }

  if (sizes.length === 0 && allowLetterSizes) {
    const comboMatch = norm.match(/\b(s\s*\/\s*m|l\s*\/\s*xl|m\s*\/\s*l|xs\s*\/\s*s)\b/i);
    if (comboMatch) {
      sizes.push(comboMatch[1].replace(/\s+/g, '').toUpperCase());
    } else {
      const tokens = norm.split(/[\/,|()-]+/).map((s) => s.trim());
      for (const tok of tokens) {
        if (/^(xxs|2xs|xxsmall|xx-small|xs|s|m|l|xl|xxl|2xl|xxxl|3xl|xlarge|xxlarge|xxxlarge|small|medium|large|x-large|xx-large|xxx-large|regular|youth)$/i.test(tok)) {
          const map = {
            '2xs': 'XXS', xxsmall: 'XXS', 'xx-small': 'XXS',
            small: 'S', medium: 'M', large: 'L',
            xlarge: 'XL', 'x-large': 'XL',
            xxlarge: 'XXL', 'xx-large': 'XXL', '2xl': 'XXL',
            xxxl: '3XL', xxxlarge: '3XL', 'xxx-large': '3XL',
            regular: 'Reg', youth: 'Youth'
          };
          const clean = map[tok.toLowerCase()] || tok.toUpperCase();
          if (!sizes.includes(clean)) sizes.push(clean);
        }
      }
    }
  }

  return sizes;
}

/**
 * Determines physical glove structure: 'mma' | 'bag' | 'closed'
 * Never lets cross-promotional tags ("MMA") override an explicit "Boxing Gloves" / "Muay Thai Gloves" title!
 */
export function detectPhysicalGroup(raw, brand) {
  const titleOnly = foldAccents(raw.title || '').toLowerCase();
  const typeOnly = foldAccents(raw.product_type || '').toLowerCase().replace(/^product-type_/, '');
  const tagsPipe = foldAccents((raw.tags || []).join(' | ')).toLowerCase();

  // 1. Dedicated Bag Gloves / Bag Mitts
  if (
    /\b(bag\s+gloves?|bag\s+mitts?|heavy\s+bag\s+gloves?|super\s+bag\s+gloves?|punching\s+bag\s+gloves?|bag\s+busters?|sandsackhandschuhe|zakhandschoenen|guanti\s+da\s+sacco|guantoni\s+da\s+sacco|gants?\s+de\s+sac)\b/.test(titleOnly) ||
    /\bbag\s+(?:gloves?|mitts?)\b/.test(typeOnly) ||
    (brand.slug === 'rival' && /\b(rb\d+|rb-ftr\d*|rbg\d+|rfx[\s-]*guerrero[\s-]*v\s+bag)\b/.test(titleOnly)) ||
    (brand.slug === 'phenom' && /\b(bg|bm|sb|xrt)[\s-]*\d+[a-z]*\b/.test(titleOnly)) ||
    (brand.slug === 'fairtex' && /\btbg\d*\b/.test(titleOnly)) ||
    (brand.slug === 'leone-1947' && /\bgs\d{3}\b/.test(titleOnly))
  ) {
    return 'bag';
  }

  // 2. MMA open-palm / hybrid 7oz sparring / 4oz fight (strictly from title or product_type!)
  if (
    /\b(mma|ufc|open[\s-]*palm|grappling\s+gloves?|shooto|vale\s+tudo|freefight|mmahandschuhe)\b/.test(titleOnly) ||
    /\bmma\b/.test(typeOnly) ||
    /\b(fgv\d+|rmx\d*)\b/.test(titleOnly) ||
    (brand.slug === 'leone-1947' && /\bgp\d{3}\b/.test(titleOnly))
  ) {
    return 'mma';
  }

  // Only consult explicit "mma gloves" tag if title does NOT explicitly say boxing/muay thai/sparring/kickboxing
  if (
    !/\b(boxing|muay\s*thai|sparring|kickboxing|boxhandschuhe|bokshandschoenen|guantoni)\b/.test(titleOnly) &&
    /(?:^|\|\s*)mma\s+gloves?(?:\s*\||$)/.test(tagsPipe)
  ) {
    return 'mma';
  }

  return 'closed';
}

/**
 * Detects target audience: 'kids' | 'women' | 'unisex'
 */
export function detectAudience(raw) {
  const titleNorm = foldAccents(`${raw.title} ${raw.product_type}`).toLowerCase();
  if (/\b(kids?|junior|jr\b|youth|child|children|childrens|boys?|meisjes|jongens|enfant|enfants|filles?|garcons?|ninos?|ninas?|kinder|ragazz[oi]|bambin[oi]|jeugd|infantil|\d+-\d+\s*yo)\b/.test(titleNorm)) {
    return 'kids';
  }
  if (
    /\b(women'?s?|ladies|female|femme|femmes|mujer|damen|donna|dames|feminino|fit\s+for\s+her)\b/.test(titleNorm) &&
    !/\b(men\s*(?:&|and|\/)\s*women|unisex)\b/.test(titleNorm)
  ) {
    return 'women';
  }
  return 'unisex';
}

/**
 * Detects closure type: 'lace-up' | 'velcro' | 'unspecified'
 * Includes singular `lace` so "Traditional Boxing Gloves - Lace" never merges with Velcro!
 */
export function detectClosure(raw) {
  const titleNorm = foldAccents(raw.title || '').toLowerCase();
  const typeNorm = foldAccents(raw.product_type || '').toLowerCase();
  const tagsPipe = foldAccents((raw.tags || []).join(' | ')).toLowerCase();
  const fullNorm = `${titleNorm} | ${typeNorm} | ${tagsPipe}`;

  // Explicit lace-up in title or known lace-up model code
  if (
    /\b(lace[\s-]*up|laced|laces?|superlace|laces\d*|lacets?|cordones|schnurung|schnur|lacci|veters?)\b/.test(titleNorm) ||
    /\b(bgl\d*|bgll\d+|bgvl6|rs1\b|rs100\b|sg[\s-]*202\b(?!\s*s)|sg[\s-]*210\b(?!\s*s)|hsf[\s-]*\d+|ms[\s-]*[2-7]00\b(?!\s*b)|gn\d{3}l\b|tkbgpl|tkbgsc)\b/.test(titleNorm)
  ) {
    if (!/\b(velcro|hook\s*(?:&|and)\s*loop|superloop|superstrap)\b/.test(titleNorm)) {
      return 'lace-up';
    }
  }

  // Explicit velcro in title or known velcro model code
  if (
    /\b(velcro|hook\s*(?:&|and|n|-)\s*loop|superloop|superstrap|wristlock|ergo\s*strap|scratch|auto[\s-]*agrippant|klettverschluss|klett|strappo|klittenband)\b/.test(fullNorm) ||
    /\b(bgv\d+|bgvh\b|bgvl[348]|bgvl1\d|fbgvl\d+|rs\d+v\b|rb\d+|sg[\s-]*\d+s\b|msg[\s-]*\d+s\b|xdt[\s-]*\d+s\b|ms[\s-]*[2-7]00b)\b/.test(titleNorm)
  ) {
    return 'velcro';
  }

  if (/\b(lace[\s-]*up|laced|with\s+laces?|veters?)\b/.test(fullNorm)) {
    return 'lace-up';
  }

  return 'unspecified';
}

/**
 * Detects outer shell material: 'leather' | 'microfiber' | 'synthetic' | null
 */
export function detectMaterial(raw) {
  const combined = foldAccents(`${raw.title} ${(raw.tags || []).join(' | ')} ${raw.body_text || ''}`).toLowerCase();
  const titleNorm = foldAccents(raw.title || '').toLowerCase();

  if (/\b(microfiber|microfibre|vylar|kalix\s+skin|msg-\d+)\b/.test(combined) || /\bbgv14\b/.test(titleNorm)) {
    return 'microfiber';
  }

  if (
    /\b(synthetic\s+leather|faux\s+leather|pu\s+leather|vegan\s+leather|artificial\s+leather|semi[\s-]*leather|engineered\s+leather|matte\s+synthetic|maya\s+hide|skintex|rexion|rexene|cactus\s+leather|similicuir|simili\s+cuir|cuero\s+sintetico|kunstleder|ecopelle|pelle\s+sintetica|kunstleer|100%\s*pu)\b/.test(combined)
  ) {
    if (/\b(italian\s+leather|genuine\s+leather|cowhide\s+leather|nappa\s+leather|t3\s+lx|kanpeki)\b/.test(titleNorm)) {
      return 'leather';
    }
    return 'synthetic';
  }

  if (
    /\b(genuine\s+leather|cowhide|buffalo\s+leather|full[\s-]*grain\s+leather|nappa\s+leather|steerhide|goatskin|horse\s*hair|100%\s*(?:thai\s+)?leather|italian\s+leather|leather|cuir|cuero|piel|echtleder|rindleder|leder|vera\s+pelle|pelle|leer|couro)\b/.test(combined) ||
    /\b(bgv1\b|bgv6\b|bgv9\b|bgv16\b|bgv19\b|bgv21\b|bgl6\b|bgl7\b|bgvl3\b|bgvl6\b|sg[\s-]*210|ms[\s-]*[2-7]00|t3\s+lx|kanpeki)\b/.test(titleNorm)
  ) {
    return 'leather';
  }

  return null;
}

/**
 * Extracts canonical sorted model tokens using non-consuming lookaheads so multi-color suffixes
 * like "Black/Black" or "Midnight Blue/White" strip 100% cleanly.
 */
export function extractModelSignature(rawTitle, brand, physicalGroup, audience) {
  let text = foldAccents(rawTitle || '').toLowerCase();

  // Protect compound model phrases containing color words
  for (const [phrase, token] of PROTECTED_MODEL_PHRASES) {
    if (text.includes(phrase)) {
      text = text.replaceAll(phrase, ` ${token} `);
    }
  }

  // Strip multi-word closure & fit phrases BEFORE tokenizing so residual "up" / "lace-up" never remain
  text = text
    .replace(/\b(?:dark|light)[\s/&-]*camo\b/gi, ' camo ')
    .replace(/\blight[\s/&-]+(khaki|kaki|sand|brown|olive|gold|silver|yellow|orange|red|purple)\b/gi, ' $1 ')
    .replace(/\blace[\s-]*up\b/gi, ' ')
    .replace(/\bhook[\s-]*(?:&|and|n)[\s-]*loop\b/gi, ' ')
    .replace(/\bsmall[\s-]*fit\b/gi, ' ')
    .replace(/\b1\.5\s*lbs?\b/gi, '24oz');

  // Normalize hyphenated / spaced model codes consistently across stores
  text = text
    .replace(/\brfx[\s-]+guerrero(?:[\s-]+v\b)?/g, 'rfx guerrero')
    .replace(/\b(fbgvl)[\s-]*(\d+)[\s-]+(\d+)\b/g, '$1$2-$3')
    .replace(/\b(bgv|bgl|fgv|bgvl|bgll|tw|tbg)[\s-]+(\d+[a-z]?)\b/g, '$1$2')
    .replace(/\btkbg[\s-]*([a-z]{2})[\s-]*(\d*[a-z0-9]*)\b/g, 'tkbg$1$2')
    .replace(/\b(rs|rb|rbg|rmx)[\s-]+(\d+[a-z]*)\b/g, '$1$2')
    .replace(/\b(rs\d+v?|rb\d+)-(?=[a-z])/g, '$1 ')
    .replace(/\b(sg|msg|xdt|xrt|rsf|hsf|bg|bm|sb|ms)[\s-]*(\d{2,3}[a-z]*)\b/g, '$1-$2')
    .replace(/\bss[\s-]*([123])\.0\b/g, 'ss$1.0')
    .replace(/\bbgl[\s-]*v(\d+)\b/g, 'bglv$1')
    .replace(/\bv[\s-]+(\d+)\b/g, 'v$1');

  // Remove brand aliases AND vendorOnlyAliases once brand is known
  const allBrandAliases = [...(brand.aliases || []), ...(brand.vendorOnlyAliases || [])];
  for (const alias of allBrandAliases) {
    const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(alias)}(?=[^a-z0-9]|$)`, 'gi');
    text = text.replace(re, ' ');
  }

  // Remove ounce weights (KEEP 24oz when part of "24oz Conditioning" model name!)
  text = text.replace(/\b(4|6|7|8|10|12|14|16|18|20|22)(?:\s*|-)?(?:oz\.?|onces?|onzas?|unzen)\b/gi, ' ');
  if (!/\bconditioning\b/i.test(text)) {
    text = text.replace(/\b24(?:\s*|-)?(?:oz\.?|onces?|onzas?|unzen)\b/gi, ' ');
  } else {
    text = text.replace(/\b24(?:\s*|-)?(?:oz\.?)\b/gi, '24oz');
  }
  text = text.replace(/\bsize\s+(?:xs|s|m|l|xl|xxl|s\/m|l\/xl|one\s+size)\b/gi, ' ');

  // Remove audience words
  if (audience === 'kids') {
    text = text.replace(/\b(kids?|junior|jr|youth|child|children|childrens|boys?|meisjes|jongens|enfant|enfants|filles?|garcons?|ninos?|ninas?|kinder|ragazz[oi]|bambin[oi]|jeugd|infantil|\d+-\d+\s*yo)\b/gi, ' ');
  } else if (audience === 'women') {
    text = text.replace(/\b(women'?s?|ladies|female|femme|femmes|mujer|damen|donna|dames|feminino|fit\s+for\s+her)\b/gi, ' ');
  }

  // Remove color terms using non-consuming right lookahead (fixes "Black/Black", "Red/White", etc.!)
  for (const c of COLOR_DEFS) {
    for (const term of c.terms) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(term)}(?=[^a-z0-9]|$)`, 'gi');
      text = text.replace(re, ' ');
    }
  }

  // Strip 2-letter color SKU suffixes used by Thai export stores (e.g. "BK SL", "BK/GY")
  text = text.replace(/\b(?:bk|wh|rd|bl|sl|gy|gd|pk|gr|yl)\b(?:\s*[/&-]\s*\b(?:bk|wh|rd|bl|sl|gy|gd|pk|gr|yl|mil)\b)*/gi, ' ');

  // Tokenize preserving version dots (1.5, 2.0, 3.0, 4.0, ss3.0) and code hyphens (sg-210, fbgvl4-52)
  const rawTokens = text
    .replace(/[^a-z0-9.-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter(Boolean);

  const filtered = [];
  for (const tok of rawTokens) {
    if (GENERIC_MODEL_STOPWORDS.has(tok)) continue;
    if (tok.length === 1 && !/[0-9x]/.test(tok)) continue;
    filtered.push(tok);
  }

  let uniqueSorted = Array.from(new Set(filtered)).sort();
  uniqueSorted = applyBrandModelCanonicalization(brand.slug, uniqueSorted, physicalGroup);

  if (uniqueSorted.length === 0) {
    uniqueSorted = [physicalGroup === 'mma' ? 'mma-core' : physicalGroup === 'bag' ? 'bag-core' : 'classic'];
  }

  return uniqueSorted;
}

function applyBrandModelCanonicalization(brandSlug, tokens, physicalGroup) {
  const set = new Set(tokens);

  if (brandSlug === 'fairtex') {
    const specialModifiers = ['breathable', 'bgv1b', 'nation', 'bgv1n', 'falcon', 'art', 'glory', 'one', 'championship', 'clear', 'transparent', 'limited', 'painter'];
    const hasSpecial = tokens.some((t) => specialModifiers.includes(t));
    for (const code of ['bgv1', 'bgv6', 'bgv9', 'bgv11', 'bgv16', 'bgv18', 'bgv19', 'bgv20', 'bgv21', 'bgv22', 'bgv25', 'bgl6', 'bgl7', 'fgv12', 'fgv15', 'fgv17', 'fgv18']) {
      if (set.has(code) && !hasSpecial) return [code];
    }
    if (set.has('bgv14') && !hasSpecial && tokens.every((t) => ['bgv14', 'microfiber', 'microfibre', 'solid'].includes(t))) {
      return ['bgv14'];
    }
  }

  if (brandSlug === 'twins-special') {
    // Graphic numbered FBGVL models (e.g. fbgvl4-52, fbgvl3-49): canonicalize to exact graphic model code!
    const fbgvlCode = tokens.find((t) => /^fbgvl\d+-\d+$/.test(t));
    if (fbgvlCode) return [fbgvlCode];

    if (set.has('bgvl3') && !set.has('fbgvl3') && !set.has('fancy') && !set.has('retro') && tokens.every((t) => ['bgvl3', 'classic', 'special', 'pro'].includes(t))) {
      return ['bgvl3'];
    }
    if (set.has('bgvl4') && !set.has('bgvl4p') && tokens.every((t) => ['bgvl4', 'classic', 'special', 'pro'].includes(t))) {
      return ['bgvl4'];
    }
    if (set.has('bgvl4p')) return ['bgvl4p', 'pastel'];
    if (set.has('bgvl6') && tokens.every((t) => ['bgvl6', 'classic', 'special', 'pro'].includes(t))) {
      return ['bgvl6'];
    }
    if (set.has('bgll1')) return ['bgll1'];
  }

  if (brandSlug === 'boon') {
    // Strip Boon color-coded internal SKUs (BGCBK -> compact, BGVGR -> classic, BGLLP -> classic lace-up, BGBU -> bag-core, MMABK -> mma-core)
    const stripped = tokens.filter((t) => !/^(bgca?[a-z]{1,3}|bgv4?[a-z]{1,3}|bgl[a-z]{1,3}|bgp[a-z]{1,3}|bg4[a-z]{1,2}|bg[a-z]{1,3}|mma[a-z]{1,3})$/.test(t));
    if (stripped.length > 0) return stripped;
    if (tokens.some((t) => /^bgc/.test(t))) return ['compact'];
    if (physicalGroup === 'bag') return ['bag-core'];
    if (physicalGroup === 'mma') return ['mma-core'];
    return ['classic'];
  }

  if (brandSlug === 'top-king') {
    if (set.has('tkbgsa') || (set.has('super') && set.has('air'))) return ['super-air', 'tkbgsa'];
    if (set.has('tkbgss01') || (set.has('super') && set.has('star'))) return ['super-star', 'tkbgss01'];
    const tkCode = tokens.find((t) => /^tkbg[a-z]{2}\d+$/.test(t));
    if (tkCode) return [tkCode];
  }

  if (brandSlug === 'windy') {
    if (set.has('bgl') && !set.has('metallic')) return ['bgl'];
    if (set.has('bgvh') && !set.has('light')) return ['bgvh'];
    if (set.has('bgp') || set.has('proline')) return ['bgp', 'proline'];
  }

  if (brandSlug === 'rival') {
    const rivalCodeMap = {
      rs11v: ['evolution', 'rs11v'],
      rs2v: ['rs2v', 'super'],
      rs80v: ['impulse', 'rs80v'],
      rs100v: ['professional', 'rs100v'],
      rs100: ['professional', 'rs100'],
      rs1: ['rs1', 'ultra'],
      rb1: ['rb1', 'ultra'],
      rb5: ['rb5'],
      rb10: ['intelli-shock', 'rb10'],
      rb11: ['evolution', 'rb11'],
      rb50: ['intelli-shock', 'rb50'],
      rb80: ['impulse', 'rb80'],
      rb100: ['rb100']
    };
    for (const [code, canonTokens] of Object.entries(rivalCodeMap)) {
      if (set.has(code) && !set.has('2.0')) {
        return canonTokens;
      }
    }
  }

  if (brandSlug === 'yokkao' || brandSlug === 'thaismai') {
    if (set.has('flame') || set.has('flames')) {
      const mapped = Array.from(new Set(tokens.map((t) => (t === 'flame' ? 'flames' : t)))).sort();
      if (brandSlug === 'yokkao' && mapped.length === 1 && mapped[0] === 'flames') {
        return ['flames'];
      }
      return mapped;
    }
  }

  if (brandSlug === 'phenom') {
    for (const code of ['sg-210', 'sg-210s', 'sg-202', 'sg-202s', 'sg-222d', 'sg-300s', 'msg-205s', 'xdt-200s', 'xdt-210', 'xrt-220s', 'rsf-210', 'hsf-300', 'bg-220', 'sb-150', 'bm-15', 'bm-50', 'bm-100', 'bm-110']) {
      if (set.has(code)) return [code];
    }
  }

  if (brandSlug === 'hit-n-move') {
    if (set.has('conditioning') || set.has('24oz')) return ['24oz', 'conditioning'];
    if (set.has('suvari')) return ['suvari'];
    const cleaned = tokens.filter((t) => !/^(a3x|a4x|all|day|metallic)$/.test(t));
    if (set.has('balance') && !set.has('turtle')) return ['all-day', 'balance'];
    if (set.has('agility') && !set.has('turtle')) return ['agility', 'all-day'];
    if (cleaned.length > 0) return cleaned;
  }

  if (brandSlug === 'revgear') {
    const cleaned = tokens.filter((t) => !['collection', 'mid-range', 'revgear', 'pro', 'professional', 'competition'].includes(t));
    if (set.has('ms1')) return ['ms1', 'pro'];
    if (set.has('f1') && set.has('competitor')) return ['competitor', 'f1'];
    if (cleaned.length > 0) return cleaned;
  }

  if (brandSlug === 'leone-1947') {
    if (set.has('orlando') && set.has('classico')) return ['classico', 'orlando'];
    if (set.has('orlando') && set.has('tricolore')) return ['orlando', 'tricolore'];
    // Strip optional Italian catalog code (e.g. gn102l, gn116l, gs090) when descriptive model words are already present
    const withoutCode = tokens.filter((t) => !/^g[nspk]\d{3}[a-z]?$/.test(t));
    if (withoutCode.length > 0) return withoutCode;
  }

  if (brandSlug === 'booster') {
    if ((set.has('bglv3') || set.has('v3')) && !set.has('darkside') && !set.has('shield')) {
      return ['bglv3'];
    }
  }

  if (brandSlug === 'cleto-reyes' && physicalGroup === 'closed') {
    if (tokens.every((t) => ['classic', 'traditional', 'pro', 'professional'].includes(t))) {
      return ['classic'];
    }
  }

  return tokens;
}

/**
 * Deterministically assigns one of the 5 StrikingScout categories to a merged product.
 */
export function assignCategory(mergedItem) {
  const { physicalGroup, brandDef, rawTitles, rawTypes, modelTokens } = mergedItem;
  if (physicalGroup === 'mma') return 'mma-gloves';
  if (physicalGroup === 'bag') return 'bag-gloves';

  const combinedText = foldAccents([...rawTitles, ...rawTypes].join(' ')).toLowerCase();
  const tokenSet = new Set(modelTokens);

  const isDedicatedSparringCode =
    (brandDef.slug === 'rival' && [...tokenSet].some((t) => /^rs\d+/.test(t) || (t === 'guerrero' && /sparring/.test(combinedText)))) ||
    (brandDef.slug === 'phenom' && [...tokenSet].some((t) => /^(sg|msg)-\d+/.test(t))) ||
    (brandDef.slug === 'fortress-boxing' && [...tokenSet].some((t) => /^ss[123]\.0$/.test(t)));

  const sparringTitleHits = rawTitles.filter((t) => /\bsparring\b/i.test(t)).length;
  if (isDedicatedSparringCode || (rawTitles.length > 0 && sparringTitleHits / rawTitles.length >= 0.5)) {
    return 'sparring-gloves';
  }

  const muayThaiHits = rawTitles.filter((t) => /\b(muay\s*thai|thai\s*boxing)\b/i.test(t)).length;
  if (brandDef.muayThaiCore || (rawTitles.length > 0 && muayThaiHits / rawTitles.length >= 0.5)) {
    return 'muay-thai-gloves';
  }

  return 'boxing-gloves';
}

function buildDisplayModelName(brand, modelTokens, closure, audience, category, rawTitles) {
  const tokenKey = modelTokens.join(' ');
  const brandPrefix = brand.name;

  const friendlyMap = {
    'fairtex|bgv1': 'BGV1 Muay Thai Gloves',
    'fairtex|bgv6': 'BGV6 Angular Sparring Muay Thai Gloves',
    'fairtex|bgv9': 'BGV9 Mexican Style Gloves',
    'fairtex|bgv14': 'BGV14 Microfiber Muay Thai Gloves',
    'fairtex|bgv16': 'BGV16 Tight-Fit Muay Thai Gloves',
    'fairtex|bgv19': 'BGV19 Deluxe Tight-Fit Muay Thai Gloves',
    'fairtex|bgv21': 'BGV21 Legacy Muay Thai Gloves',
    'fairtex|bgv22': 'BGV22 Metallic Muay Thai Gloves',
    'fairtex|bgl6': 'BGL6 Pro Lace-Up Boxing Gloves',
    'fairtex|bgl7': 'BGL7 Mexican Style Lace-Up Gloves',
    'fairtex|fgv12': 'FGV12 Combat MMA Gloves',
    'fairtex|fgv18': 'FGV18 Super Sparring MMA Gloves',
    'twins-special|bgvl3': 'BGVL3 Velcro Muay Thai Gloves',
    'twins-special|bgvl4': 'BGVL4 Muay Thai Gloves',
    'twins-special|bgvl4p pastel': 'BGVL4P Pastel Muay Thai Gloves',
    'twins-special|bgvl6': 'BGVL6 Lace-Up Muay Thai Gloves',
    'twins-special|bgll1': 'BGLL1 Lace-Up Muay Thai Gloves',
    'boon|compact': 'Compact Velcro Muay Thai Gloves',
    'boon|classic': closure === 'lace-up' ? 'Classic Lace-Up Muay Thai Gloves' : 'Classic Velcro Muay Thai Gloves',
    'boon|bag-core': 'Muay Thai Bag Gloves',
    'boon|mma-core': 'Leather MMA Gloves',
    'top-king|super-air tkbgsa': 'TKBGSA Super Air Muay Thai Gloves',
    'top-king|super-star tkbgss01': 'TKBGSS-01 Super Star Muay Thai Gloves',
    'windy|bgl': 'BGL Classic Lace-Up Muay Thai Gloves',
    'windy|bgvh': 'BGVH Classic Velcro Muay Thai Gloves',
    'windy|bgp proline': 'BGP Proline Muay Thai Gloves',
    'rival|evolution rs11v': 'RS11V Evolution Sparring Gloves',
    'rival|rs2v super': 'RS2V Super Sparring Gloves',
    'rival|impulse rs80v': 'RS80V Impulse Sparring Gloves',
    'rival|professional rs100v': 'RS100V Professional Sparring Gloves',
    'rival|professional rs100': 'RS100 Professional Sparring Gloves',
    'yokkao|flames': 'Flames Muay Thai Gloves',
    'rival|rs1 ultra': 'RS1 Ultra Sparring Gloves',
    'rival|rb1 ultra': 'RB1 Ultra Bag Gloves',
    'rival|rb5': 'RB5 Bag Mitts',
    'rival|intelli-shock rb10': 'RB10 Intelli-Shock Bag Gloves',
    'rival|evolution rb11': 'RB11 Evolution Bag Gloves',
    'rival|intelli-shock rb50': 'RB50 Intelli-Shock Compact Bag Gloves',
    'rival|impulse rb80': 'RB80 Impulse Bag Gloves',
    'rival|rb100': 'RB100 Bag Gloves',
    'phenom|sg-210': 'SG-210 Pro Lace-Up Sparring Gloves',
    'phenom|sg-210s': 'SG-210S Pro Strap Sparring Gloves',
    'phenom|sg-202': 'SG-202 Pro Lace-Up Sparring Gloves',
    'phenom|sg-202s': 'SG-202S Pro Strap Sparring Gloves',
    'phenom|xdt-210': 'XDT-210 Pro Training Gloves',
    'hit-n-move|24oz conditioning': closure === 'lace-up' ? '24 oz Conditioning Lace-Up Gloves' : '24 oz Conditioning Gloves',
    'hit-n-move|all-day balance': closure === 'lace-up' ? 'All Day Pro Balance Lace-Up Gloves' : 'All Day Pro Balance Gloves',
    'hit-n-move|agility all-day': closure === 'lace-up' ? 'All Day Pro Agility Lace-Up Gloves' : 'All Day Pro Agility Gloves',
    'hit-n-move|suvari': closure === 'lace-up' ? 'Suvari Horse Hair Lace-Up Gloves' : 'Suvari Horse Hair Gloves',
    'booster|bglv3': 'BGL V3 Pro Muay Thai Gloves',
    'cleto-reyes|classic': closure === 'lace-up' ? 'Traditional Lace-Up Training Gloves' : 'Hook & Loop Training Gloves'
  };

  const lookupKey = `${brand.slug}|${tokenKey}`;
  if (friendlyMap[lookupKey]) {
    const audPrefix = audience === 'kids' ? 'Kids ' : audience === 'women' ? "Women's " : '';
    return `${brandPrefix} ${audPrefix}${friendlyMap[lookupKey]}`.replace(/\s+/g, ' ').trim();
  }

  // Prefer English titles over Dutch/Italian/German when multiple raw titles exist
  const englishFirst = [...rawTitles].sort((a, b) => {
    const aForeign = /\b(bokshandschoenen|zakhandschoenen|guantoni|boxhandschuhe)\b/i.test(a) ? 1 : 0;
    const bForeign = /\b(bokshandschoenen|zakhandschoenen|guantoni|boxhandschuhe)\b/i.test(b) ? 1 : 0;
    if (aForeign !== bForeign) return aForeign - bForeign;
    return a.length - b.length;
  });

  const sample = englishFirst[0] || '';
  if (sample) {
    let cleaned = sample
      .replace(/\s*\([^)]*\)\s*$/g, '')
      .replace(/\b(4|6|7|8|10|12|14|16|18|20|22)\s*oz\.?\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    // Iteratively strip trailing punctuation/separators and trailing color suffixes (e.g. "- Khaki/", "Red-silver", "White/Gold")
    let prev = '';
    while (cleaned && cleaned !== prev) {
      prev = cleaned;
      cleaned = cleaned.replace(/[\s/\u2013\u2014|:,.-]+$/g, '').trim();
      const lowerCheck = foldAccents(cleaned).toLowerCase();
      const endsWithProtected = PROTECTED_MODEL_PHRASES.some(([p]) => lowerCheck.endsWith(p));
      if (!endsWithProtected && lowerCheck !== foldAccents(brandPrefix).toLowerCase()) {
        for (const c of COLOR_DEFS) {
          for (const term of c.terms) {
            const trailRe = new RegExp(`(?:[\\s/\\u2013\\u2014|&:-]+)${escapeRegex(term)}$`, 'i');
            if (trailRe.test(cleaned)) {
              const candidate = cleaned.replace(trailRe, '').replace(/[\s/\u2013\u2014|:,.-]+$/g, '').trim();
              if (candidate.length >= 2) {
                cleaned = candidate;
              }
            }
          }
        }
      }
    }

    // Strip leading generic glove/category prefix when followed by brand name (e.g. "Boxing gloves Venum Challenger 4.0" -> "Venum Challenger 4.0")
    if (brand.slug !== 'other') {
      const escapedBrand = escapeRegex(brandPrefix);
      const leadingGenericBeforeBrandRe = new RegExp(
        `^(?:(?:kids?|youth|junior|kinder|meisjes|jongens|women'?s?|men'?s?)\\s+)?(?:(?:boxing|muay\\s*thai|thai\\s*boxing|mma|sparring|bag|training|pro|master)\\s+)*(?:gloves?|mitts?|bokshandschoenen|zakhandschoenen|handschoenen|guantoni|guanti|boxhandschuhe|handschuhe|gants|guantes)(?:\\s+(?:mma|boxing|muay\\s*thai|sparring|antishock|de\\s+boxe))?\\s+(?=${escapedBrand}\\b)`,
        'i'
      );
      cleaned = cleaned.replace(leadingGenericBeforeBrandRe, '').trim();

      // Collapse duplicate brand mentions separated by generic glove words (e.g. "Venum Boxing gloves Venum ..." -> "Venum ...")
      const dupBrandMidRe = new RegExp(
        `^${escapedBrand}\\s+(?:(?:kids?|youth|junior|kinder|meisjes|jongens)\\s+)?(?:(?:boxing|muay\\s*thai|mma|sparring|bag|pro|master)\\s+)*(?:gloves?|mitts?|bokshandschoenen|zakhandschoenen|handschoenen|guantoni|guanti|boxhandschuhe|handschuhe|gants|guantes)(?:\\s+(?:mma|boxing|muay\\s*thai|sparring|antishock))?\\s+${escapedBrand}\\b`,
        'i'
      );
      cleaned = cleaned.replace(dupBrandMidRe, brandPrefix).trim();
    }

    if (!cleaned.toLowerCase().startsWith(brandPrefix.toLowerCase()) && brand.slug !== 'other') {
      cleaned = `${brandPrefix} ${cleaned}`.trim();
    }

    // Strip trailing duplicate brand suffix (e.g. "Venum Amazonia Reborn MMA Gloves Venum" -> "Venum Amazonia Reborn MMA Gloves")
    if (brand.slug !== 'other') {
      const escapedBrand = escapeRegex(brandPrefix);
      const trailBrandRe = new RegExp(`^(${escapedBrand}\\s+.+)\\s+${escapedBrand}$`, 'i');
      cleaned = cleaned.replace(trailBrandRe, '$1').trim();
    }

    cleaned = cleaned.replace(/[\s/\u2013\u2014|:,.-]+$/g, '').trim();

    if (!/\b(gloves?|mitts?)\b/i.test(cleaned)) {
      const catSuffix = category === 'mma-gloves' ? 'MMA Gloves'
        : category === 'bag-gloves' ? 'Bag Gloves'
          : category === 'sparring-gloves' ? 'Sparring Gloves'
            : category === 'muay-thai-gloves' ? 'Muay Thai Gloves'
              : 'Boxing Gloves';
      cleaned = `${cleaned} ${catSuffix}`;
    }
    if (audience === 'kids' && !/\b(kids?|youth|junior|child)\b/i.test(cleaned)) {
      cleaned = `${cleaned} (Kids)`;
    }
    if (closure === 'lace-up' && !/\blace/i.test(cleaned)) {
      cleaned = `${cleaned} (Lace-Up)`;
    }
    return cleaned.replace(/[\s/\u2013\u2014|:,.-]+$/g, '').replace(/\u2014/g, '-').replace(/\s+/g, ' ').trim();
  }

  return `${brandPrefix} ${modelTokens.map((t) => t.toUpperCase()).join(' ')} Gloves`;
}

function isExcludedVariantTitle(variantTitle) {
  if (!variantTitle) return false;
  const v = foldAccents(variantTitle).toLowerCase();
  return /\b(deodorizer|wraps?\s+only|hand\s*wraps?|keychain|cleaner|spray|bag\s+only|no\s+gloves|converter|tape)\b/.test(v);
}

function detectExplicitTitleShell(cleanTitle) {
  const t = foldAccents(cleanTitle || '').toLowerCase();
  if (/\b(pu|synthetic|faux[\s-]*leather|artificial[\s-]*leather|vegan[\s-]*leather|semi[\s-]*leather|maya[\s-]*hide|vinyl|kunstleder|kunstleer|ecopelle|pelle\s+sintetica|similicuir|cuero\s+sintetico|rexion|rexene)\b/.test(t)) {
    return 'pu';
  }
  if (/\b(genuine\s+leather|cowhide|buffalo\s+leather|real\s+leather|full[\s-]*grain|nappa|steerhide|goatskin|italian\s+leather|thai\s+leather|leather|echtleder|rindleder|vera\s+pelle|cuir|leer)\b/.test(t)) {
    return 'leather';
  }
  return '';
}

/**
 * Extracts normalized offers from all stores, merges identical models, applies USD price floors,
 * computes strict same-color % savings, Rule #4 overlap stats, and merge audit data.
 */
export function normalizeCatalog({ storePayloads, stores, ratesData }) {
  const storeMap = new Map(stores.map((s) => [s.id, s]));

  const normalizedListings = [];
  const storeGloveCounts = new Map();

  for (const payload of storePayloads) {
    const store = storeMap.get(payload.storeId);
    if (!store || store.enabled === false) continue;
    const isSkippedHandle = compileSkipMatcher(store.skipHandles);

    let storeGloveTotal = 0;
    let storeInStockTotal = 0;

    for (const rawInput of payload.products || []) {
      if (!rawInput || isSkippedHandle(rawInput.handle)) continue;
      const cleanedTitle = cleanInlineTitle(rawInput.title);
      const raw = cleanedTitle !== rawInput.title ? { ...rawInput, title: cleanedTitle } : rawInput;

      const excl = checkGloveExclusion(raw);
      if (excl.excluded) continue;

      const brand = detectBrand(raw, store);
      const physicalGroup = detectPhysicalGroup(raw, brand);
      const preliminaryFloorUsd = physicalGroup === 'mma' || physicalGroup === 'bag' ? 22 : 28;
      const audience = detectAudience(raw);
      const closure = detectClosure(raw);
      const material = detectMaterial(raw);
      const titleShell = detectExplicitTitleShell(raw.title);
      const modelTokens = extractModelSignature(raw.title, brand, physicalGroup, audience);

      let colorOptIdx = -1;
      let sizeOptIdx = -1;
      for (const opt of raw.options || []) {
        const optName = foldAccents(opt.name || '').toLowerCase();
        const idx = Number(opt.position || 1) - 1;
        if (/\b(colou?r|couleur|farbe|colore|kleur|cor|design|style)\b/.test(optName)) {
          colorOptIdx = idx;
        } else if (/\b(size|weight|oz|taille|talla|grosse|taglia|maat|tamanho|ounces?)\b/.test(optName)) {
          sizeOptIdx = idx;
        }
      }

      const titleColorHits = extractColorsFromText(raw.title);
      const titleSizes = extractSizesFromVariant(raw.title, false);
      const primaryImage = raw.images?.[0]?.src || null;

      const imageByVariantId = new Map();
      for (const img of raw.images || []) {
        for (const vid of img.variant_ids || []) {
          if (img.src) imageByVariantId.set(vid, img.src);
        }
      }

      const hasMultiVariants = Array.isArray(raw.variants) && raw.variants.length > 1;
      const productUrl = buildStoreVariantUrl(store, raw.handle, null);
      const validVariants = [];
      for (const v of raw.variants || []) {
        if (isExcludedVariantTitle(v.title)) continue;
        const priceNative = Number(v.price);
        if (!Number.isFinite(priceNative) || priceNative <= 0) continue;

        let priceUsd;
        try {
          priceUsd = convertCurrency(priceNative, store.currency, 'USD', ratesData);
        } catch {
          continue;
        }
        if (!Number.isFinite(priceUsd) || priceUsd < preliminaryFloorUsd) continue;

        const compareNativeRaw = v.compare_at_price != null ? Number(v.compare_at_price) : null;
        const compareNative = Number.isFinite(compareNativeRaw) && compareNativeRaw > priceNative ? compareNativeRaw : null;

        const opts = [v.option1, v.option2, v.option3];
        const colorSource = colorOptIdx >= 0 && opts[colorOptIdx] ? opts[colorOptIdx] : v.title;
        let vColorHits = extractColorsFromText(colorSource);
        if (vColorHits.length === 0) vColorHits = titleColorHits;
        const colorIdentity = buildColorIdentity(vColorHits);

        const sizeSource = sizeOptIdx >= 0 && opts[sizeOptIdx] ? opts[sizeOptIdx] : v.title;
        let vSizes = extractSizesFromVariant(sizeSource, true);
        if (vSizes.length === 0) vSizes = titleSizes;

        const varImage = v.image_src || (v.id ? imageByVariantId.get(v.id) : null) || primaryImage;
        const varUrl = buildStoreVariantUrl(store, raw.handle, hasMultiVariants && v.id != null ? v.id : null);

        validVariants.push({
          id: v.id ?? null,
          handle: raw.handle,
          url: varUrl,
          available: Boolean(v.available),
          priceNative: Math.round(priceNative * 100) / 100,
          priceUsd: roundUsd(priceUsd),
          compareNative: compareNative ? Math.round(compareNative * 100) / 100 : null,
          colorKey: colorIdentity.key,
          colorLabel: colorIdentity.label,
          colorHex: colorIdentity.primaryHex,
          baseColors: colorIdentity.baseColors,
          sizes: vSizes,
          image: varImage
        });
      }

      if (validVariants.length === 0) continue;

      const anyInStock = validVariants.some((v) => v.available);
      storeGloveTotal++;
      if (anyInStock) storeInStockTotal++;

      normalizedListings.push({
        store,
        rawTitle: raw.title,
        handle: raw.handle,
        rawType: raw.product_type || '',
        bodyText: raw.body_text || '',
        brand,
        physicalGroup,
        audience,
        closure,
        material,
        titleShell,
        modelTokens,
        primaryImage,
        allImages: (raw.images || []).map((i) => i.src).filter(Boolean),
        variants: validVariants,
        productUrl
      });
    }

    storeGloveCounts.set(store.id, {
      gloveProductCount: storeGloveTotal,
      inStockGloveCount: storeInStockTotal
    });
  }

  // Sibling Closure Resolution (§ 7.7)
  const closureBuckets = new Map();
  for (const item of normalizedListings) {
    const baseKey = `${item.brand.slug}|${item.physicalGroup}|${item.audience}|${item.modelTokens.join('-')}`;
    if (!closureBuckets.has(baseKey)) {
      closureBuckets.set(baseKey, new Set());
    }
    closureBuckets.get(baseKey).add(item.closure);
  }

  for (const item of normalizedListings) {
    if (item.closure === 'unspecified') {
      const baseKey = `${item.brand.slug}|${item.physicalGroup}|${item.audience}|${item.modelTokens.join('-')}`;
      const siblings = closureBuckets.get(baseKey);
      if (siblings.has('velcro') && !siblings.has('lace-up')) {
        item.effectiveClosure = 'velcro';
      } else if (siblings.has('lace-up') && !siblings.has('velcro')) {
        item.effectiveClosure = /\blace[\s-]*up\b/i.test(item.bodyText) ? 'lace-up' : 'velcro';
      } else {
        item.effectiveClosure = /\blace[\s-]*up\b/i.test(item.bodyText) ? 'lace-up' : 'velcro';
      }
    } else {
      item.effectiveClosure = item.closure;
    }
  }

  // Sibling PU vs Genuine Leather Guard: never merge an explicit PU/synthetic listing into a genuine leather listing!
  const shellBuckets = new Map();
  for (const item of normalizedListings) {
    const sKey = `${item.brand.slug}|${item.physicalGroup}|${item.audience}|${item.effectiveClosure}|${item.modelTokens.join('-')}`;
    if (!shellBuckets.has(sKey)) shellBuckets.set(sKey, []);
    shellBuckets.get(sKey).push(item);
  }

  const groups = new Map();
  for (const item of normalizedListings) {
    const sKey = `${item.brand.slug}|${item.physicalGroup}|${item.audience}|${item.effectiveClosure}|${item.modelTokens.join('-')}`;
    const peers = shellBuckets.get(sKey) || [];
    const hasPu = peers.some((x) => x.titleShell === 'pu');
    const hasLeather = peers.some((x) => x.titleShell === 'leather' || (x.titleShell !== 'pu' && x.material === 'leather'));
    const isPuSplit = hasPu && hasLeather && (item.titleShell === 'pu' || (item.titleShell !== 'leather' && item.material === 'synthetic'));
    const groupKey = isPuSplit ? `${sKey}|pu` : sKey;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        groupKey,
        brandDef: item.brand,
        physicalGroup: item.physicalGroup,
        audience: item.audience,
        closure: item.effectiveClosure,
        shellSplit: isPuSplit ? 'pu' : '',
        modelTokens: item.modelTokens,
        listings: [],
        rawTitles: [],
        rawTypes: []
      });
    }
    const g = groups.get(groupKey);
    g.listings.push(item);
    g.rawTitles.push(item.rawTitle);
    if (item.rawType) g.rawTypes.push(item.rawType);
  }

  const catalogProducts = [];
  const usedSlugs = new Set();

  for (const group of groups.values()) {
    const category = assignCategory(group);
    const categoryFloorUsd = CATEGORY_FLOORS_USD[category] || 28;

    const byStore = new Map();
    const colorSummaryMap = new Map();
    const baseColorSet = new Set();
    const inStockBaseColorSet = new Set();
    const allSizesSet = new Set();
    const inStockSizesSet = new Set();
    const materialsVotes = new Map();
    let fallbackImage = null;

    for (const listing of group.listings) {
      if (!fallbackImage && listing.primaryImage) fallbackImage = listing.primaryImage;
      if (listing.material) {
        materialsVotes.set(listing.material, (materialsVotes.get(listing.material) || 0) + 1);
      }

      const catVariants = listing.variants.filter((v) => v.priceUsd >= categoryFloorUsd);
      if (catVariants.length === 0) continue;

      const storeId = listing.store.id;
      const merchantGroup = listing.store.merchantGroup
        || (listing.store.type === 'brand' && listing.store.brand ? `${slugify(listing.store.brand)}-official` : storeId);
      if (!byStore.has(storeId)) {
        byStore.set(storeId, {
          storeId,
          merchantGroup,
          storeName: listing.store.name,
          storeType: listing.store.type || 'retailer',
          domain: listing.store.domain,
          country: listing.store.country,
          currency: listing.store.currency,
          variants: []
        });
      }
      const storeAcc = byStore.get(storeId);

      for (const v of catVariants) {
        storeAcc.variants.push({
          ...v,
          handle: v.handle || listing.handle,
          url: v.url || listing.productUrl
        });

        for (const bc of v.baseColors) {
          baseColorSet.add(bc);
          if (v.available) inStockBaseColorSet.add(bc);
        }
        for (const sz of v.sizes) {
          allSizesSet.add(sz);
          if (v.available) inStockSizesSet.add(sz);
        }

        if (v.colorKey !== 'unknown') {
          const existingColor = colorSummaryMap.get(v.colorKey);
          if (!existingColor) {
            colorSummaryMap.set(v.colorKey, {
              key: v.colorKey,
              label: v.colorLabel,
              hex: v.colorHex,
              image: v.image || listing.primaryImage || null
            });
          } else if (!existingColor.image && (v.image || listing.primaryImage)) {
            existingColor.image = v.image || listing.primaryImage;
          }
        }
      }
    }

    if (byStore.size === 0) continue;

    const offers = [];
    for (const storeAcc of byStore.values()) {
      const inStockVars = storeAcc.variants.filter((v) => v.available);
      const activePool = inStockVars.length > 0 ? [...inStockVars] : [...storeAcc.variants];

      // At equal priceUsd (±$0.02), prefer the handle with the most in-stock sizes at that price (and core 12/14/16 oz)
      const handleScoreCache = new Map();
      const scoreHandleAtPrice = (v) => {
        const k = `${v.handle}|${v.priceNative}`;
        if (handleScoreCache.has(k)) return handleScoreCache.get(k);
        const peers = inStockVars.filter((x) => x.handle === v.handle && Math.abs(x.priceNative - v.priceNative) <= 0.02);
        const szSet = new Set(peers.flatMap((x) => x.sizes));
        const coreHits = ['12 oz', '14 oz', '16 oz'].filter((w) => szSet.has(w)).length;
        const val = { sizeCount: szSet.size, coreHits };
        handleScoreCache.set(k, val);
        return val;
      };

      activePool.sort((a, b) => {
        if (Math.abs(a.priceUsd - b.priceUsd) > 0.02) return a.priceUsd - b.priceUsd;
        const sa = scoreHandleAtPrice(a);
        const sb = scoreHandleAtPrice(b);
        if (sb.coreHits !== sa.coreHits) return sb.coreHits - sa.coreHits;
        if (sb.sizeCount !== sa.sizeCount) return sb.sizeCount - sa.sizeCount;
        return a.priceUsd - b.priceUsd;
      });
      const bestVar = activePool[0];
      const maxPriceNative = Math.max(...activePool.map((v) => v.priceNative));
      const maxOfferPriceUsd = Math.max(...activePool.map((v) => v.priceUsd));

      // Sizes guaranteed in stock on `bestVar.handle` at `bestVar.priceNative` (±0.02)
      const bestPriceSizes = inStockVars.length > 0
        ? sortSizes(Array.from(new Set(
            inStockVars
              .filter((v) => v.handle === bestVar.handle && Math.abs(v.priceNative - bestVar.priceNative) <= 0.02)
              .flatMap((v) => v.sizes)
          )))
        : [];
      const bestPriceColorKey = bestVar.colorKey || 'unknown';
      const bestPriceColorLabel = bestVar.colorLabel && bestVar.colorLabel !== 'Standard' ? bestVar.colorLabel : '';

      let maxRetailSalePct = 0;
      let bestCompareNative = null;
      if (bestVar.compareNative && bestVar.compareNative > bestVar.priceNative) {
        bestCompareNative = bestVar.compareNative;
        maxRetailSalePct = Math.round(((bestVar.compareNative - bestVar.priceNative) / bestVar.compareNative) * 100);
      }

      const storeInStockSizes = sortSizes(Array.from(new Set(inStockVars.flatMap((v) => v.sizes))));
      const storeAllSizes = sortSizes(Array.from(new Set(storeAcc.variants.flatMap((v) => v.sizes))));

      // Compact in-stock `(colorKey, size)` matrix -> `[priceNative, priceUsd, url, colorLabel]`
      const variantMatrix = {};
      for (const v of inStockVars) {
        const ck = v.colorKey || 'unknown';
        if (!variantMatrix[ck]) variantMatrix[ck] = {};
        for (const sz of v.sizes) {
          const prev = variantMatrix[ck][sz];
          if (!prev || v.priceUsd < prev[1]) {
            variantMatrix[ck][sz] = [v.priceNative, v.priceUsd, v.url, v.colorLabel || ''];
          }
        }
      }

      const byColor = new Map();
      for (const v of storeAcc.variants) {
        if (!byColor.has(v.colorKey)) {
          byColor.set(v.colorKey, []);
        }
        byColor.get(v.colorKey).push(v);
      }

      const colorOffers = [];
      for (const [cKey, cVars] of byColor.entries()) {
        const cInStock = cVars.filter((v) => v.available);
        const cPool = cInStock.length > 0 ? [...cInStock] : [...cVars];
        cPool.sort((a, b) => a.priceUsd - b.priceUsd);
        const cBest = cPool[0];
        const cMaxNative = Math.max(...cPool.map((v) => v.priceNative));
        const cBestPriceSizes = cInStock.length > 0
          ? sortSizes(Array.from(new Set(
              cInStock
                .filter((v) => v.handle === cBest.handle && Math.abs(v.priceNative - cBest.priceNative) <= 0.02)
                .flatMap((v) => v.sizes)
            )))
          : [];
        colorOffers.push({
          colorKey: cKey,
          colorLabel: cBest.colorLabel,
          inStock: cInStock.length > 0,
          minPriceNative: cBest.priceNative,
          maxPriceNative: cMaxNative,
          minPriceUsd: cBest.priceUsd,
          compareNative: cBest.compareNative,
          sizes: sortSizes(Array.from(new Set(cInStock.flatMap((v) => v.sizes)))),
          bestPriceSizes: cBestPriceSizes,
          url: cBest.url,
          image: cBest.image || null
        });
      }

      // Per-size cheapest in-stock variant at this store (with exact ?variant=ID url)
      const sizeOffers = [];
      for (const sz of storeAllSizes) {
        const szInStock = inStockVars.filter((v) => v.sizes.includes(sz));
        if (szInStock.length > 0) {
          szInStock.sort((a, b) => a.priceUsd - b.priceUsd);
          sizeOffers.push({
            size: sz,
            minPriceNative: szInStock[0].priceNative,
            minPriceUsd: szInStock[0].priceUsd,
            colorLabel: szInStock[0].colorLabel && szInStock[0].colorLabel !== 'Standard' ? szInStock[0].colorLabel : '',
            url: szInStock[0].url
          });
        }
      }

      offers.push({
        storeId: storeAcc.storeId,
        merchantGroup: storeAcc.merchantGroup,
        storeName: storeAcc.storeName,
        storeType: storeAcc.storeType,
        domain: storeAcc.domain,
        country: storeAcc.country,
        currency: storeAcc.currency,
        inStock: inStockVars.length > 0,
        minPriceNative: bestVar.priceNative,
        maxPriceNative,
        minPriceUsd: bestVar.priceUsd,
        maxPriceUsd: maxOfferPriceUsd,
        compareNative: bestCompareNative,
        retailSalePct: maxRetailSalePct >= 5 && maxRetailSalePct <= 80 ? maxRetailSalePct : 0,
        bestPriceSizes,
        bestPriceColorKey,
        bestPriceColorLabel,
        inStockSizes: storeInStockSizes,
        allSizes: storeAllSizes,
        url: bestVar.url,
        colorOffers,
        sizeOffers,
        variantMatrix
      });
    }

    offers.sort((a, b) => {
      if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
      if (a.minPriceUsd !== b.minPriceUsd) return a.minPriceUsd - b.minPriceUsd;
      return a.storeName.localeCompare(b.storeName);
    });

    const inStockOffers = offers.filter((o) => o.inStock);
    const inStockStoreCount = inStockOffers.length;
    const inStockMerchantGroupCount = new Set(inStockOffers.map((o) => o.merchantGroup || o.storeId)).size;
    const totalStoreCount = offers.length;
    const isCompared = inStockMerchantGroupCount >= 2;

    const pricePool = inStockOffers.length > 0 ? inStockOffers : offers;
    const minPriceUsd = Math.min(...pricePool.map((o) => o.minPriceUsd));
    const maxPriceUsd = Math.max(...pricePool.map((o) => o.minPriceUsd));
    const bestOffer = pricePool[0];

    let maxSameColorSavingPct = 0;
    let sameColorSavingDetail = null;
    for (const cKey of colorSummaryMap.keys()) {
      if (cKey === 'unknown') continue;
      const inStockColorPrices = [];
      for (const offer of inStockOffers) {
        const co = offer.colorOffers.find((c) => c.colorKey === cKey && c.inStock);
        if (co) {
          inStockColorPrices.push({
            storeId: offer.storeId,
            merchantGroup: offer.merchantGroup || offer.storeId,
            usd: co.minPriceUsd
          });
        }
      }
      const distinctColorMerchants = new Set(inStockColorPrices.map((x) => x.merchantGroup)).size;
      if (distinctColorMerchants >= 2) {
        const low = Math.min(...inStockColorPrices.map((x) => x.usd));
        const high = Math.max(...inStockColorPrices.map((x) => x.usd));
        if (high > low && low > 0) {
          const pct = Math.round(((high - low) / high) * 100);
          if (pct >= 3 && pct <= 85 && pct > maxSameColorSavingPct) {
            maxSameColorSavingPct = pct;
            sameColorSavingDetail = {
              colorKey: cKey,
              colorLabel: colorSummaryMap.get(cKey)?.label || cKey,
              lowUsd: low,
              highUsd: high,
              storeCount: inStockColorPrices.length
            };
          }
        }
      }
    }

    const maxRetailSalePct = inStockOffers.reduce((acc, o) => Math.max(acc, o.retailSalePct || 0), 0);

    let material = null;
    let bestMatVotes = 0;
    for (const [mat, count] of materialsVotes.entries()) {
      if (count > bestMatVotes) {
        bestMatVotes = count;
        material = mat;
      }
    }

    let title = buildDisplayModelName(
      group.brandDef,
      group.modelTokens,
      group.closure,
      group.audience,
      category,
      group.rawTitles
    );
    if (group.shellSplit === 'pu' && !/\b(pu|synthetic|maya\s+hide|vinyl)\b/i.test(title)) {
      title = `${title} (PU)`;
    }

    let baseSlug = slugify(`${group.brandDef.name}-${group.modelTokens.join('-')}-${group.shellSplit || ''}-${group.audience !== 'unisex' ? group.audience : ''}-${group.closure === 'lace-up' ? 'lace-up' : ''}`);
    if (!baseSlug) baseSlug = slugify(title);
    if (group.physicalGroup === 'mma' && !/(?:^|-)mma(?:-|$)/.test(baseSlug)) {
      baseSlug = `${baseSlug}-mma`;
    } else if (group.physicalGroup === 'bag' && !/(?:^|-)bag(?:-|$)/.test(baseSlug)) {
      baseSlug = `${baseSlug}-bag`;
    }
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    usedSlugs.add(slug);

    const colors = Array.from(colorSummaryMap.values());
    const mainImage = colors.find((c) => c.image)?.image || fallbackImage || null;

    const bestDescription = (group.listings
      .map((l) => l.bodyText)
      .filter((t) => t && t.length > 40)
      .sort((a, b) => b.length - a.length)[0] || '')
      .replace(/\u2014/g, '-');

    const productInStockSizes = sortSizes(Array.from(inStockSizesSet));
    const productAllSizes = sortSizes(Array.from(allSizesSet));

    // Precompute product-level per-size best offers & merchant diversity across in-stock stores
    const productSizeOffers = {};
    for (const sz of productInStockSizes) {
      const matchingSz = [];
      for (const o of inStockOffers) {
        const so = o.sizeOffers.find((s) => s.size === sz);
        if (so) {
          matchingSz.push({
            storeId: o.storeId,
            storeName: o.storeName,
            merchantGroup: o.merchantGroup || o.storeId,
            currency: o.currency,
            minPriceNative: so.minPriceNative,
            minPriceUsd: so.minPriceUsd,
            url: so.url
          });
        }
      }
      if (matchingSz.length > 0) {
        matchingSz.sort((a, b) => a.minPriceUsd - b.minPriceUsd || a.storeName.localeCompare(b.storeName));
        const bestSz = matchingSz[0];
        productSizeOffers[sz] = {
          minPriceUsd: bestSz.minPriceUsd,
          minPriceNative: bestSz.minPriceNative,
          currency: bestSz.currency,
          storeId: bestSz.storeId,
          storeName: bestSz.storeName,
          url: bestSz.url,
          inStockStoreCount: matchingSz.length,
          inStockMerchantGroupCount: new Set(matchingSz.map((x) => x.merchantGroup)).size
        };
      }
    }

    const bestPriceSizes = inStockStoreCount > 0 ? (bestOffer.bestPriceSizes || []) : [];
    const bestPriceColorLabel = inStockStoreCount > 0 ? (bestOffer.bestPriceColorLabel || '') : '';
    const oneSizeDeal = inStockStoreCount > 0 && bestPriceSizes.length === 1;
    const fewSizes = inStockStoreCount > 0 && bestPriceSizes.length >= 1 && bestPriceSizes.length <= 2;

    catalogProducts.push({
      slug,
      groupKey: group.groupKey,
      title,
      brand: group.brandDef.name,
      brandSlug: group.brandDef.slug,
      category,
      audience: group.audience,
      closure: group.closure,
      material,
      image: mainImage,
      colors,
      filterColors: Array.from(inStockStoreCount > 0 ? inStockBaseColorSet : baseColorSet).sort(),
      inStockSizes: productInStockSizes,
      allSizes: productAllSizes,
      bestPriceSizes,
      bestPriceColorLabel,
      oneSizeDeal,
      fewSizes,
      sizeOffers: productSizeOffers,
      inStock: inStockStoreCount > 0,
      isCompared,
      inStockStoreCount,
      inStockMerchantGroupCount,
      totalStoreCount,
      minPriceUsd,
      maxPriceUsd: Math.max(...pricePool.map((o) => o.maxPriceUsd ?? o.minPriceUsd)),
      bestOffer: {
        storeId: bestOffer.storeId,
        storeName: bestOffer.storeName,
        currency: bestOffer.currency,
        priceNative: bestOffer.minPriceNative,
        maxPriceNative: bestOffer.maxPriceNative ?? bestOffer.minPriceNative,
        priceUsd: bestOffer.minPriceUsd,
        url: bestOffer.url
      },
      maxSameColorSavingPct,
      sameColorSavingDetail,
      maxRetailSalePct,
      descriptionSnippet: bestDescription.slice(0, 360),
      offers,
      distinctRawTitles: Array.from(new Set(group.rawTitles))
    });
  }

  catalogProducts.sort((a, b) => {
    if (a.isCompared !== b.isCompared) return a.isCompared ? -1 : 1;
    if (b.inStockMerchantGroupCount !== a.inStockMerchantGroupCount) return b.inStockMerchantGroupCount - a.inStockMerchantGroupCount;
    if (b.inStockStoreCount !== a.inStockStoreCount) return b.inStockStoreCount - a.inStockStoreCount;
    if (b.maxSameColorSavingPct !== a.maxSameColorSavingPct) return b.maxSameColorSavingPct - a.maxSameColorSavingPct;
    return a.title.localeCompare(b.title);
  });

  const overlapReport = buildStoreOverlapReport(stores, catalogProducts, storeGloveCounts);
  const mergeAudit = buildMergeAudit(catalogProducts);
  const cleanProducts = catalogProducts.map(({ distinctRawTitles, groupKey, ...rest }) => rest);

  const totalOffers = cleanProducts.reduce((sum, p) => sum + p.offers.length, 0);
  const comparedProducts = cleanProducts.filter((p) => p.isCompared).length;
  const inStockProducts = cleanProducts.filter((p) => p.inStock).length;
  const activeStores = overlapReport.stores.filter((s) => s.inStockGloves > 0).length;

  return {
    catalog: {
      generatedAt: new Date().toISOString(),
      ratesDate: ratesData?.date || null,
      stats: {
        totalProducts: cleanProducts.length,
        comparedProducts,
        inStockProducts,
        totalOffers,
        activeStores,
        totalStores: stores.filter((s) => s.enabled !== false).length
      },
      products: cleanProducts
    },
    overlapReport,
    mergeAudit,
    storeGloveCounts
  };
}

export function sortSizes(sizes) {
  const order = [
    '4 oz', '6 oz', '7 oz', '8 oz', '10 oz', '12 oz', '14 oz', '16 oz', '18 oz', '20 oz', '22 oz', '24 oz',
    'Youth', 'XXS', 'XS', 'XS/S', 'S', 'S/M', 'M', 'M/L', 'Reg', 'L', 'L/XL', 'XL', 'XXL', '3XL'
  ];
  return [...sizes].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

function buildStoreOverlapReport(stores, catalogProducts, storeGloveCounts) {
  const perStore = new Map();
  for (const s of stores) {
    if (s.enabled === false) continue;
    const counts = storeGloveCounts.get(s.id) || { gloveProductCount: 0, inStockGloveCount: 0 };
    perStore.set(s.id, {
      storeId: s.id,
      name: s.name,
      domain: s.domain,
      country: s.country,
      currency: s.currency,
      type: s.type,
      totalGloves: counts.gloveProductCount,
      inStockGloves: counts.inStockGloveCount,
      participatesInComparisons: 0,
      uniqueComparisonsEnabled: 0,
      bestPriceCount: 0
    });
  }

  let totalComparedProducts = 0;
  for (const p of catalogProducts) {
    if (!p.isCompared) continue;
    const inStockOffers = p.offers.filter((o) => o.inStock);
    totalComparedProducts++;

    const lowestUsd = inStockOffers[0].minPriceUsd;
    for (const offer of inStockOffers) {
      const entry = perStore.get(offer.storeId);
      if (!entry) continue;
      entry.participatesInComparisons++;
      if (p.inStockMerchantGroupCount === 2) {
        entry.uniqueComparisonsEnabled++;
      }
      if (Math.abs(offer.minPriceUsd - lowestUsd) < 0.015) {
        entry.bestPriceCount++;
      }
    }
  }

  const list = Array.from(perStore.values()).sort((a, b) => {
    if (b.participatesInComparisons !== a.participatesInComparisons) {
      return b.participatesInComparisons - a.participatesInComparisons;
    }
    return b.bestPriceCount - a.bestPriceCount;
  });

  return {
    generatedAt: new Date().toISOString(),
    totalComparedProducts,
    stores: list
  };
}

function buildMergeAudit(catalogProducts) {
  const multiTitleMerges = catalogProducts
    .filter((p) => p.distinctRawTitles && p.distinctRawTitles.length >= 2)
    .slice(0, 200)
    .map((p) => ({
      slug: p.slug,
      title: p.title,
      brand: p.brand,
      category: p.category,
      inStockStoreCount: p.inStockStoreCount,
      priceRangeUsd: [p.minPriceUsd, p.maxPriceUsd],
      distinctRawTitles: p.distinctRawTitles
    }));

  const byBrand = new Map();
  for (const p of catalogProducts) {
    const key = `${p.brandSlug}|${p.category}`;
    if (!byBrand.has(key)) byBrand.set(key, []);
    byBrand.get(key).push(p);
  }

  const nearDuplicates = [];
  for (const items of byBrand.values()) {
    if (items.length < 2 || items.length > 150) continue;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      const tokA = new Set(slugify(a.title).split('-').filter((t) => t.length > 1));
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        const tokB = new Set(slugify(b.title).split('-').filter((t) => t.length > 1));
        let inter = 0;
        for (const t of tokA) {
          if (tokB.has(t)) inter++;
        }
        const union = tokA.size + tokB.size - inter;
        const jaccard = union > 0 ? inter / union : 0;
        if (jaccard >= 0.65) {
          nearDuplicates.push({
            slugA: a.slug,
            titleA: a.title,
            closureA: a.closure,
            slugB: b.slug,
            titleB: b.title,
            closureB: b.closure,
            similarity: Math.round(jaccard * 100) / 100
          });
        }
      }
    }
  }

  nearDuplicates.sort((a, b) => b.similarity - a.similarity);

  return {
    generatedAt: new Date().toISOString(),
    multiTitleMerges,
    nearDuplicates: nearDuplicates.slice(0, 200)
  };
}
