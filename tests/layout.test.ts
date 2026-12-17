import { describe, expect, it } from 'vitest';
import { demoHistory } from '../src/data/demo';
import { excavate } from '../src/lib/geology/layers';
import { computeLayout, View } from '../src/scene/layout';

describe('where things are buried', () => {
  const site = excavate(demoHistory());
  for (const [w, h] of [[390, 844], [768, 1024], [1000, 472], [1440, 900], [2560, 1080]]) {
    it(`never hides a rare find under something else at ${w}x${h}`, () => {
      const view = new View(w, h);
      const { bands, floor } = computeLayout(site, view);
      // The cavern comes first, and the rock starts exactly on its floor.
      expect(bands[0].top).toBe(floor);
      expect(-floor).toBeGreaterThan(view.viewH);
      expect(bands.flatMap((b) => b.relics)).toHaveLength(site.relics.length);
      for (const b of bands) for (const r of b.relics) {
        expect(Math.abs(r.x) + r.radius).toBeLessThan(view.viewW / 2);
        expect(r.y).toBeLessThan(b.top - 0.8);
        expect(r.y).toBeGreaterThan(b.top - b.height);
        for (const f of b.fossils) expect(Math.hypot(f.x - r.x, f.y - r.y)).toBeGreaterThan(f.radius * 1.15 + r.radius - 0.15);
        for (const g of b.gems) expect(Math.hypot(g.x - r.x, g.y - r.y)).toBeGreaterThan(1);
      }
    });
  }
});
