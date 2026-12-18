/**
 * brandClickout.js
 *
 * Fires the `brand_clickout` dataLayer event used for the cross-shop /
 * entry-vs-exit mutualization analysis (see
 * mela-docs/product/prds/crossshop-tracking-prd.md and
 * mela-docs/technical/analytics/crossshop-tracking.md for the schema).
 *
 * All three "Shop from Brand" CTA surfaces (OrderPanel, ProductOrderForm,
 * InquiryWithoutPaymentForm) and RedirectTrustSheet's onContinue call
 * openBrandStorefront() instead of window.open() directly, so the event fires
 * exactly once, at the moment of actual redirect — not on button press, which
 * would double-count on trust-sheet dismissal.
 */

import { getEntrySource } from './entrySource';
import { getOrCreateSessionId } from '../sentimentCapture';

/**
 * @param {object} params
 * @param {string} [params.brandName]  - publicData.brand
 * @param {string} [params.brandId]    - listing author (brand user) UUID — see PRD §5b
 * @param {string} [params.category]   - publicData.categoryLevel3 || categoryLevel2 || categoryLevel1
 * @param {string} [params.productId]  - listing.id.uuid
 * @param {string} [params.destination] - the outbound Shopify URL
 * @param {string} [params.savedSurface] - 'saved_brand_group' | 'saved_item_card' — only
 *   set for clicks from /saved, distinguishing the group-level CTA from a per-card CTA
 *   (insights/crossshop-tracking-prd.md §14). null for every other surface.
 * @param {'ddp'|'ddu'|'unknown'|'none'|null} [params.dutiesType] - the brand's duty terms
 *   (util/brandShipping getDutiesTypeForAnalytics). null when no brand profile is available.
 */
export const pushBrandClickout = (params = {}) => {
  const { brandName, brandId, category, productId, destination, savedSurface, dutiesType } =
    params || {};
  if (typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'brand_clickout',
    brand_name: brandName || null,
    brand_id: brandId || null,
    category: category || null,
    product_id: productId || null,
    entry_source: getEntrySource(),
    destination: destination || null,
    saved_surface: savedSurface || null,
    duties_type: dutiesType || null,
    // GA4 silently drops both its auto-collected `ga_session_id` AND a plain
    // `session_id` parameter (reserved names — the former blocks custom
    // dimension registration outright with an error, the latter is dropped
    // from incoming events with no error at all). `mela_session_id` reuses
    // the app's own session ID (already used for sentiment capture) under an
    // unambiguously non-reserved key so the multi-brand-clickout/entry-vs-exit
    // reports can group by session in GA4. See crossshop-tracking-prd.md §13.0.
    mela_session_id: getOrCreateSessionId(),
  });
};

// Campaign tags added to every link to a brand's store. The links open with `noreferrer`, so
// without them the brand's analytics count Mela's shoppers (and AI agents following Mela's links)
// as direct traffic.
export const MELA_REFERRAL_PARAMS = {
  utm_source: 'mela',
  utm_medium: 'referral',
  utm_campaign: 'shopatmela',
};

/**
 * Adds Mela's campaign tags to a brand store URL. Tags already on the URL are kept, and a URL
 * that can't be parsed (or isn't http/https) is returned unchanged.
 *
 * @param {string} url
 * @returns {string}
 */
export const withMelaReferral = url => {
  if (typeof url !== 'string' || !url) return url;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) return url;
    Object.entries(MELA_REFERRAL_PARAMS).forEach(([key, value]) => {
      if (!parsed.searchParams.has(key)) parsed.searchParams.set(key, value);
    });
    return parsed.toString();
  } catch {
    return url;
  }
};

/**
 * Fires brand_clickout, then opens the brand's Shopify store in a new tab.
 * Note: window.open(url, '_blank', ...) does not unload the Mela tab, so the
 * dataLayer push is not at risk of being killed mid-flight the way a same-tab
 * navigation would be — see PRD §5c. Still pushed before window.open as
 * defensive ordering.
 *
 * @param {string} url - destination Shopify URL, untagged; the event's `destination` keeps it
 *   untagged so reports stay comparable, and the opened link gets withMelaReferral's tags
 * @param {object} trackingParams - see pushBrandClickout params (destination is set from `url`)
 */
export const openBrandStorefront = (url, trackingParams = {}) => {
  pushBrandClickout({ ...trackingParams, destination: url });
  if (typeof window !== 'undefined') {
    window.open(withMelaReferral(url), '_blank', 'noopener,noreferrer');
  }
};
