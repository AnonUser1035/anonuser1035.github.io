import { describe, expect, it } from 'vitest';

import { minifyCss, minifyJs } from '../assets.ts';

/** Runs a snippet and returns what it assigns to `out`. */
const run = (js: string) => new Function(`let out;${js};return out`)();

describe('minifyJs', () => {
  const sources = [
    '// note\nlet a = 1 /* x */ + 2\nout = [a, \'a  b\', "c // d", `x ${a + 1} /* y */`]',
    'let n = 10; let d = 4;\nout = [n / d / 2, "a/b".split(/\\/|b/).length, /[/]x/.test("/x")]',
    'let i = 1;\nlet j = i++ + ++i - -i + +i;\nout = [i, j, typeof i, 1 .toFixed(1), 1.5.toFixed(0)]',
    'let f = (x) => x\n  ? 1\n  : 2;\nconst o = { k: f(0) };\nout = [o.k, f(null) in { 2: 1 }]',
    'let k = 4, n = 2, m = 9;\nlet a = k++ / n, b = m-- / 3 / 1;\nout = [a, b, k, m, "x / y"]',
  ];

  it.each(sources)('behaves the same: %s', (source) => {
    expect(run(minifyJs(source))).toEqual(run(source));
  });

  it('reads a slash after x++ or x-- as a division, and keeps minifying', () => {
    // Once mistaken for a regex, the rest of the file was copied unminified.
    expect(minifyJs('a = k++ / n\nb = m-- / 2\n  // gone')).toBe(
      'a=k++/n\nb=m--/2',
    );
  });

  it('drops comments and indentation but keeps strings whole', () => {
    expect(minifyJs("  const a = 'x  y';  // gone\n  /* gone */ a(1, 2)")).toBe(
      "const a='x  y';\na(1,2)",
    );
  });
});

describe('minifyCss', () => {
  it('drops spaces after colons and leading zeros', () => {
    expect(minifyCss('a :hover { opacity: 0.5 !important; margin: 0 }')).toBe(
      'a :hover{opacity:.5!important;margin:0}',
    );
  });
});
