import { escapeLike, slugify, uniqueSlug } from './slug.util.js';

describe('slugify', () => {
  it('lower-cases and hyphenates', () => {
    expect(slugify("Men's Cotton Panjabi")).toBe('men-s-cotton-panjabi');
  });
  it('replaces & with "and" and trims hyphens', () => {
    expect(slugify('  Home & Living!! ')).toBe('home-and-living');
  });
  it('returns an empty string when nothing usable remains', () => {
    expect(slugify('বাংলা')).toBe('');
  });
});

describe('uniqueSlug', () => {
  it('returns the base when free', async () => {
    expect(await uniqueSlug('shoes', async () => false)).toBe('shoes');
  });
  it('appends a counter until free', async () => {
    const taken = new Set(['shoes', 'shoes-2']);
    expect(await uniqueSlug('shoes', async (s) => taken.has(s))).toBe('shoes-3');
  });
  it('generates a fallback slug for an empty base', async () => {
    expect(await uniqueSlug('', async () => false)).toMatch(/^item-[a-z0-9]+$/);
  });
});

describe('escapeLike', () => {
  it('escapes %, _ and backslash', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
  it('leaves normal text alone', () => {
    expect(escapeLike('yoga mat')).toBe('yoga mat');
  });
});
