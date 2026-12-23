import { describe, expect, it } from 'vitest';
import { camelize, escapeLike, slugify, snakeify } from './case';

describe('case helpers', () => {
  it('camelizes nested rows but leaves user JSON alone', () => {
    expect(
      camelize({ base_price: 1, vendor: { business_name: 'X' }, attributes: { seat_count: 4 } }),
    ).toEqual({ basePrice: 1, vendor: { businessName: 'X' }, attributes: { seat_count: 4 } });
  });

  it('snakeifies and drops undefined', () => {
    expect(snakeify({ businessName: 'X', phone: undefined, coverImageUrl: null })).toEqual({
      business_name: 'X',
      cover_image_url: null,
    });
  });

  it('escapes LIKE wildcards', () => {
    expect(escapeLike('100%_off\\')).toBe('100\\%\\_off\\\\');
  });

  it('slugifies business names', () => {
    expect(slugify('  Ruhunu  Kandyan Dancers & Drummers! ')).toBe('ruhunu-kandyan-dancers-drummers');
    expect(slugify('Café Matara')).toBe('cafe-matara');
    expect(slugify('සිංහල')).toBe('vendor');
  });
});
