import { describe, expect, it } from 'vitest';
import { binary } from 'harper.js/binary';
import { HarperEngine } from '../src/background/harper-engine';

describe('HarperEngine (real WASM)', () => {
  it('detects spelling and grammar issues with accurate UTF-16 offsets even after emojis', async () => {
    const engine = new HarperEngine({ binaryModule: binary, dialect: 'American' });
    const text = '🚀 I has an mispelled word in this sentance.';
    const lints = await engine.lint(text);

    expect(lints.length).toBeGreaterThanOrEqual(3);

    const mispelled = lints.find((l) => l.problemText === 'mispelled');
    expect(mispelled).toBeDefined();
    expect(text.slice(mispelled!.start, mispelled!.end)).toBe('mispelled');
    expect(mispelled!.category).toBe('correctness');
    expect(mispelled!.suggestions.some((s) => s.replacementText === 'misspelled')).toBe(true);

    const agreement = lints.find((l) => l.problemText === 'has');
    expect(agreement).toBeDefined();
    expect(agreement!.category).toBe('correctness');
    expect(agreement!.suggestions.some((s) => s.replacementText === 'have')).toBe(true);
  });

  it('respects personal dictionary words added dynamically', async () => {
    const engine = new HarperEngine({ binaryModule: binary, dialect: 'American' });
    const text = 'We deployed Clearwritez yesterday.';

    const before = await engine.lint(text);
    expect(before.some((l) => l.problemText === 'Clearwritez')).toBe(true);

    await engine.addWord('Clearwritez');
    const after = await engine.lint(text);
    expect(after.some((l) => l.problemText === 'Clearwritez')).toBe(false);
  });

  it('persists ignored lint hashes and suppresses matching issues', async () => {
    const engine = new HarperEngine({ binaryModule: binary, dialect: 'American' });
    const text = 'This sentance has a typo.';

    const before = await engine.lint(text);
    const target = before.find((l) => l.problemText === 'sentance');
    expect(target).toBeDefined();

    const exported = await engine.ignoreLintByHash(target!.contextHash);
    expect(exported.length).toBeGreaterThan(2);

    const after = await engine.lint(text);
    expect(after.some((l) => l.problemText === 'sentance')).toBe(false);
  });

  it('switches dialect between American and British English', async () => {
    const engine = new HarperEngine({ binaryModule: binary, dialect: 'American' });
    const text = 'My favourite colour is green.';

    const usLints = await engine.lint(text);
    expect(usLints.some((l) => l.problemText === 'colour')).toBe(true);

    await engine.syncConfig({
      dialect: 'British',
      personalDictionary: [],
      ignoredLintsJson: '[]',
    });

    const ukLints = await engine.lint(text);
    expect(ukLints.some((l) => l.problemText === 'colour')).toBe(false);
  });
});
