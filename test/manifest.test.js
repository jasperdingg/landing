import { describe, it, expect } from 'vitest';
import { buildManifest } from '../scripts/manifest.js';

describe('buildManifest', () => {
  it('keeps only image files and sorts them', () => {
    const input = ['rose.png', 'flowers.json', '.gitkeep', 'b.webp', 'a.PNG', 'notes.txt'];
    expect(buildManifest(input)).toEqual(['a.PNG', 'b.webp', 'rose.png']);
  });

  it('returns an empty array when there are no images', () => {
    expect(buildManifest(['.gitkeep', 'flowers.json'])).toEqual([]);
  });
});
