import { findSyntaxTokens } from '@sveltia/ui';
import { describe, expect, it, vi } from 'vitest';

import { findTagMatches, isTagComponent, resolveTagComponent } from './tag-components.js';

vi.mock('@sveltia/ui', async (importOriginal) => {
  const module = /** @type {Record<string, any>} */ (await importOriginal());

  return { ...module, findSyntaxTokens: vi.fn(module.findSyntaxTokens) };
});

/** @type {any} */
const CARD = {
  id: 'card',
  jsx: { name: 'Card' },
  fields: [{ name: 'title' }, { name: 'children', widget: 'richtext' }],
};

/** @type {any} */
const BADGE = {
  id: 'badge',
  jsx: { name: 'Badge', inline: true },
  fields: [{ name: 'color' }, { name: 'children' }],
};

/** @type {any} */
const TWEET = { id: 'tweet', jsx: { name: 'Tweet' }, fields: [{ name: 'id' }] };

describe('isTagComponent()', () => {
  it('checks the option', () => {
    expect(isTagComponent(TWEET)).toBe(true);
    expect(isTagComponent({})).toBe(false);
    expect(isTagComponent({ jsx: undefined })).toBe(false);
    expect(isTagComponent(undefined)).toBe(false);
  });
});

describe('findTagMatches()', () => {
  /**
   * Find the instances.
   * @param {string} text Text.
   * @param {any} component Component.
   * @returns {[number, string][]} Index and source of each.
   */
  const find = (text, component) =>
    findTagMatches(text, component).map(({ index, 0: source }) => [index, source]);

  it('finds the outermost elements, which can contain themselves', () => {
    const inner = '<Card title="b">\n\n<Card />\n\n</Card>';
    const outer = `<Card>\n\n${inner}\n\n</Card>`;

    expect(find(`a\n\n${outer}\n\n<Cards />\n\n<Card />`, CARD)).toEqual([
      [3, outer],
      [outer.length + 16, '<Card />'],
    ]);
    // The outer one can’t be edited
    expect(find(`<Card {...a}>\n\n${inner}\n\n</Card>`, CARD)).toEqual([[15, inner]]);
  });

  it('only finds a block on lines of its own, and an inline element within a line', () => {
    expect(find('a <Tweet id="1" />\n<Tweet id="2" /> b\n  <Tweet id="3" />', TWEET)).toEqual([]);
    expect(find('a <Badge>b</Badge> <Badge>c\nd</Badge>', BADGE)).toEqual([
      [2, '<Badge>b</Badge>'],
    ]);
  });

  it('leaves code and unclosed elements alone', () => {
    expect(find('`<Tweet id="1" />`\n\n```\n<Tweet id="2" />\n```', TWEET)).toEqual([]);
    expect(find('<Card>\n\n<Card />', CARD)).toEqual([[8, '<Card />']]);
    expect(find('</Card>\n<Card />', CARD)).toEqual([[8, '<Card />']]);
    expect(find('a', CARD)).toEqual([]);
  });
});

describe('resolveTagComponent()', () => {
  it('adds a pattern that matches a block at the start of the text', () => {
    const { pattern, fromBlock, toBlock, jsx } = /** @type {any} */ (resolveTagComponent(CARD));
    const match = '<Card title="a" />\n\n<Card />'.match(pattern);

    expect(pattern.multiline).toBe(true);
    expect(match[0]).toBe('<Card title="a" />');
    expect(fromBlock(match)).toEqual({ title: 'a' });
    expect(toBlock({ title: 'b' })).toBe('<Card title="b" />');
    expect(jsx).toBe(CARD.jsx);
    expect('a\n<Card />'.match(pattern)).toBeNull();
    expect('<Card {...a} />\n<Card />'.match(pattern)).toBeNull();
  });

  it('finds the end of a long element, and not in another paragraph', () => {
    const { pattern } = resolveTagComponent(CARD);
    const code = `\`\`\`\n\n${'</Card>\n\n'.repeat(300)}\`\`\``;
    const source = `<Card>\n\n${code}\n\n{\`\n\n</Card>\n\n\`}\n\n</Card>`;

    expect(`${source}\n\n${'a\n\n'.repeat(3000)}`.match(pattern)?.[0]).toBe(source);
    expect(`<Card>\n\n${'a\n\n'.repeat(3000)}`.match(pattern)).toBeNull();
    expect('<Cards />'.match(pattern)).toBeNull();
    expect('<Card'.match(pattern)).toBeNull();
    expect('<Card title={'.match(pattern)).toBeNull();
  });

  it('only reads the document up to the end of the element', () => {
    const { pattern } = resolveTagComponent(CARD);
    const source = '<Card>\n\ntext\n\n</Card>';

    vi.mocked(findSyntaxTokens).mockClear();
    // The editor matches every element with the rest of the document, which can be long
    expect(`${source}\n\n`.repeat(1000).match(pattern)?.[0]).toBe(source);
    vi.mocked(findSyntaxTokens).mock.calls.forEach(([text]) => {
      expect(text.length).toBeLessThan(1100);
    });
  });

  it('adds a pattern that finds an inline element', () => {
    const { pattern } = resolveTagComponent(BADGE);

    expect(pattern.multiline).toBe(false);
    expect('a <Badge>b</Badge>'.match(pattern)?.index).toBe(2);
    expect(pattern.exec('a')).toBeNull();
  });
});
