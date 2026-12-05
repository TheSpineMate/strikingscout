/**
 * Builds an outbound product URL for a given store domain & handle,
 * applying the store's exact affiliate linkTemplate when active.
 *
 * Rules (§ 14.6):
 * - Supports `{url}` and `{url_encoded}` placeholders.
 * - Smartly flips `?` to `&` if `{url}` already contains `?` and template appends `?param=...`
 *   (and flips `&` to `?` if template wrote `{url}&param=...` when `{url}` has no `?`).
 * - Strictly isolated by `storeId` so one store's code never leaks to another store.
 */
export function applyAffiliateTemplate(rawUrl, template) {
  const cleanUrl = String(rawUrl || '').trim();
  const tpl = String(template || '').trim();
  if (!tpl) return cleanUrl;

  let result = tpl;
  if (result.includes('{url_encoded}')) {
    result = result.replaceAll('{url_encoded}', encodeURIComponent(cleanUrl));
  }

  if (result.includes('{url}')) {
    const hasQuery = cleanUrl.includes('?');
    if (hasQuery && result.includes('{url}?')) {
      result = result.replaceAll('{url}?', `${cleanUrl}&`);
    } else if (!hasQuery && result.includes('{url}&')) {
      result = result.replaceAll('{url}&', `${cleanUrl}?`);
    } else {
      result = result.replaceAll('{url}', cleanUrl);
    }
  }

  return result;
}

/**
 * Indexes `data/affiliates.json` by `storeId`.
 */
export function indexAffiliates(affiliatesList) {
  const map = new Map();
  if (Array.isArray(affiliatesList)) {
    for (const entry of affiliatesList) {
      if (entry && entry.storeId) {
        map.set(entry.storeId, entry);
      }
    }
  }
  return map;
}

/**
 * Builds the final store product link (`https://DOMAIN/products/HANDLE` + affiliate tracking if active).
 */
export function buildStoreProductUrl(store, handle, affiliatesMap) {
  const cleanDomain = String(store.domain).replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const cleanHandle = String(handle).replace(/^\/+/, '');
  const rawUrl = `https://${cleanDomain}/products/${cleanHandle}`;

  const aff = affiliatesMap instanceof Map ? affiliatesMap.get(store.id) : null;
  if (aff && aff.status === 'active' && aff.linkTemplate) {
    return applyAffiliateTemplate(rawUrl, aff.linkTemplate);
  }
  return rawUrl;
}
