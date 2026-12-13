import { describe, expect, it } from 'vitest';
import { resolveFoodTruckLink } from './foodTruckLinks';

describe('resolveFoodTruckLink', () => {
  it('resolves known Fort Collins food trucks to verified websites/menus with cuisine hints', () => {
    const piadina = resolveFoodTruckLink('La Piadina');
    expect(piadina).toEqual({
      url: 'https://www.lapiadinafoco.com/',
      cuisine: 'Italian flatbread sandwiches',
      isSearchFallback: false,
    });

    const burgers = resolveFoodTruckLink('Double Wide Burgers (Noon until they run out)');
    expect(burgers.url).toBe('https://www.facebook.com/doublewideburgers');
    expect(burgers.isSearchFallback).toBe(false);

    const pizza = resolveFoodTruckLink('Postcard Pizza Pop-Up');
    expect(pizza.url).toBe('https://postcard.pizza/');
  });

  it('uses an external feed URL when distinct from the venue website, otherwise falls back to a menu search', () => {
    const ext = resolveFoodTruckLink(
      'Mystery Tacos',
      'https://mysterytacosfoco.com/menu',
      'https://maxlinebrewing.com/'
    );
    expect(ext).toEqual({
      url: 'https://mysterytacosfoco.com/menu',
      isSearchFallback: false,
    });

    // When event.url only points back to the brewery itself, fall back to a Google menu search
    const sameHost = resolveFoodTruckLink(
      'Southern Soul',
      'https://www.newbelgium.com/visit/fort-collins/',
      'https://www.newbelgium.com/visit/fort-collins/'
    );
    expect(sameHost.isSearchFallback).toBe(true);
    expect(sameHost.url).toContain('google.com/search?q=Southern%20Soul');
  });
});
