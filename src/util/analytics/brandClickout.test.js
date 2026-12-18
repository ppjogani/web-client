import { pushBrandClickout, openBrandStorefront, withMelaReferral } from './brandClickout';

describe('pushBrandClickout(params)', () => {
  beforeEach(() => {
    window.dataLayer = [];
    window.sessionStorage.clear();
  });

  it('pushes a brand_clickout event with all provided params', () => {
    window.sessionStorage.setItem('mela_entry_source', 'pinterest');

    pushBrandClickout({
      brandName: 'SuperBottoms',
      brandId: 'author-uuid-123',
      category: 'Baby-Kids',
      productId: 'listing-uuid-456',
      destination: 'https://superbottoms.com/products/foo',
    });

    expect(window.dataLayer).toHaveLength(1);
    expect(window.dataLayer[0]).toMatchObject({
      event: 'brand_clickout',
      brand_name: 'SuperBottoms',
      brand_id: 'author-uuid-123',
      category: 'Baby-Kids',
      product_id: 'listing-uuid-456',
      entry_source: 'pinterest',
      destination: 'https://superbottoms.com/products/foo',
    });
    // mela_session_id is generated (not caller-supplied) — assert it's present and
    // non-empty rather than exact-matching an unpredictable UUID. See PRD §13.0 for
    // why this field exists and why it's prefixed (GA4 silently drops both its own
    // ga_session_id AND a plain session_id — both are reserved/protected names).
    expect(typeof window.dataLayer[0].mela_session_id).toBe('string');
    expect(window.dataLayer[0].mela_session_id.length).toBeGreaterThan(0);
  });

  it('reuses the same mela_session_id across multiple pushes in the same session', () => {
    pushBrandClickout({ brandName: 'Nicobar' });
    pushBrandClickout({ brandName: 'SuperBottoms' });

    expect(window.dataLayer[0].mela_session_id).toEqual(window.dataLayer[1].mela_session_id);
  });

  it('fills missing params with null rather than omitting the key', () => {
    pushBrandClickout({});

    expect(window.dataLayer[0]).toMatchObject({
      event: 'brand_clickout',
      brand_name: null,
      brand_id: null,
      category: null,
      product_id: null,
      destination: null,
      saved_surface: null,
    });
  });

  it('maps savedSurface to saved_surface (§14 — /saved group vs. per-card CTA disambiguation)', () => {
    pushBrandClickout({ brandName: 'Nicobar', savedSurface: 'saved_brand_group' });

    expect(window.dataLayer[0]).toMatchObject({
      brand_name: 'Nicobar',
      saved_surface: 'saved_brand_group',
    });
  });

  it.each(['ddp', 'ddu', 'unknown', 'none'])('maps dutiesType %s to duties_type', dutiesType => {
    pushBrandClickout({ brandName: 'Nicobar', dutiesType });
    expect(window.dataLayer[0].duties_type).toBe(dutiesType);
  });

  it('pushes duties_type null (not "unknown") when there is no brand profile', () => {
    pushBrandClickout({ brandName: 'Nicobar' });
    expect(window.dataLayer[0]).toHaveProperty('duties_type', null);
  });

  it('does not throw when called with no arguments', () => {
    expect(() => pushBrandClickout()).not.toThrow();
    expect(window.dataLayer).toHaveLength(1);
  });
});

describe('openBrandStorefront(url, trackingParams)', () => {
  beforeEach(() => {
    window.dataLayer = [];
    window.open = jest.fn();
  });

  it('pushes brand_clickout with the untagged destination, then opens the tagged url in a new tab', () => {
    openBrandStorefront('https://brand.example.com/product', { brandName: 'Nicobar' });

    expect(window.dataLayer[0]).toMatchObject({
      event: 'brand_clickout',
      brand_name: 'Nicobar',
      destination: 'https://brand.example.com/product',
    });
    expect(window.open).toHaveBeenCalledWith(
      'https://brand.example.com/product?utm_source=mela&utm_medium=referral&utm_campaign=shopatmela',
      '_blank',
      'noopener,noreferrer'
    );
  });

  it('does not throw when trackingParams is null (e.g. RedirectTrustSheet state not yet set)', () => {
    expect(() => openBrandStorefront('https://brand.example.com/product', null)).not.toThrow();
    expect(window.open).toHaveBeenCalled();
  });
});

describe('withMelaReferral(url)', () => {
  it('adds the tags and keeps existing query params and the hash', () => {
    expect(withMelaReferral('https://brand.example.com/products/saree?variant=42#reviews')).toBe(
      'https://brand.example.com/products/saree?variant=42&utm_source=mela&utm_medium=referral&utm_campaign=shopatmela#reviews'
    );
  });

  it("keeps a brand's own tags", () => {
    const tagged = new URL(withMelaReferral('https://brand.example.com/p?utm_source=insta'));
    expect(tagged.searchParams.get('utm_source')).toBe('insta');
    expect(tagged.searchParams.get('utm_medium')).toBe('referral');
  });

  it('does not tag twice', () => {
    const once = withMelaReferral('https://brand.example.com/p');
    expect(withMelaReferral(once)).toBe(once);
  });

  it('returns anything it cannot tag unchanged', () => {
    ['', null, undefined, 'not a url', '/relative/path', 'mailto:hi@brand.example.com'].forEach(
      url => expect(withMelaReferral(url)).toBe(url)
    );
  });
});
