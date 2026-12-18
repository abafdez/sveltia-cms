/* eslint-disable jsdoc/require-jsdoc */

import { beforeEach, describe, expect, test } from 'vitest';

import { customEditorSyntaxRegistry } from '$lib/services/api/registries';
import { collectionCacheMap } from '$lib/services/contents/collection';

const { registerEditorSyntax } = await import('$lib/services/api/methods/register-editor-syntax');

/**
 * Get a valid syntax of tags like `{% name %}`, with the given options added.
 * @param {Record<string, any>} [options] Options.
 * @returns {any} Syntax.
 */
const getSyntax = (options = {}) => ({
  startCharacters: '{',
  readToken: () => null,
  ...options,
});

describe('CMS.registerEditorSyntax()', () => {
  beforeEach(() => {
    customEditorSyntaxRegistry.clear();
  });

  test('registers a syntax under its name', () => {
    const syntax = getSyntax({ label: 'Liquid', escapeCharacters: '{', hasHtml: false });

    registerEditorSyntax('liquid', syntax);

    expect(customEditorSyntaxRegistry.get('liquid')).toEqual({ ...syntax, name: 'liquid' });
  });

  test('uses the registered name over the one of the syntax', () => {
    registerEditorSyntax('liquid', getSyntax({ name: 'other' }));

    expect(customEditorSyntaxRegistry.get('liquid')?.name).toBe('liquid');
    expect(customEditorSyntaxRegistry.has('other')).toBe(false);
  });

  test('replaces a syntax registered again', () => {
    const readToken = () => undefined;

    registerEditorSyntax('liquid', getSyntax());
    registerEditorSyntax('liquid', getSyntax({ readToken }));

    expect(customEditorSyntaxRegistry.size).toBe(1);
    expect(customEditorSyntaxRegistry.get('liquid')?.readToken).toBe(readToken);
  });

  test('accepts every optional function, boolean and the tags', () => {
    const fn = () => '';

    expect(() =>
      registerEditorSyntax(
        'liquid',
        getSyntax({
          label: 'Liquid',
          escapeCharacters: '{',
          needsEscape: () => true,
          escape: fn,
          hasHtml: true,
          isStatement: () => false,
          formatTag: fn,
          onInsertComponent: fn,
          allowSplitTags: true,
          readsLinkDestinations: true,
          extensions: ['svx', 'md'],
          tags: { read: () => undefined, write: fn, escapeContent: fn, unescapeContent: fn },
        }),
      ),
    ).not.toThrow();
  });

  test('throws TypeError if name is not a non-empty string', () => {
    // @ts-ignore
    expect(() => registerEditorSyntax(123, getSyntax())).toThrow(TypeError);
    // @ts-ignore
    expect(() => registerEditorSyntax(null, getSyntax())).toThrow(
      'The `name` option for `CMS.registerEditorSyntax()` must be a non-empty string',
    );
    expect(() => registerEditorSyntax('  ', getSyntax())).toThrow(TypeError);
  });

  test('throws if the name is reserved for the built-in MDX syntax', () => {
    expect(() => registerEditorSyntax('mdx', getSyntax())).toThrow(
      'The editor syntax name "mdx" is reserved for a built-in syntax.',
    );
    expect(customEditorSyntaxRegistry.has('mdx')).toBe(false);
  });

  test('throws TypeError if the syntax is not an object', () => {
    // @ts-ignore
    expect(() => registerEditorSyntax('liquid')).toThrow(
      'The `syntax` option for `CMS.registerEditorSyntax()` must be an object',
    );
    // @ts-ignore
    expect(() => registerEditorSyntax('liquid', 'x')).toThrow(TypeError);
    // @ts-ignore
    expect(() => registerEditorSyntax('liquid', [])).toThrow(TypeError);
  });

  test.each([
    ['label', 1, 'a non-empty string'],
    ['startCharacters', undefined, 'a non-empty string'],
    ['startCharacters', '', 'a non-empty string'],
    ['readToken', undefined, 'a function'],
    ['readToken', 'x', 'a function'],
    ['escapeCharacters', 1, 'a string'],
    ['needsEscape', 'x', 'a function'],
    ['escape', 1, 'a function'],
    ['isStatement', true, 'a function'],
    ['formatTag', 'x', 'a function'],
    ['onInsertComponent', 'x', 'a function'],
    ['hasHtml', 'yes', 'a boolean'],
    ['allowSplitTags', 1, 'a boolean'],
    ['readsLinkDestinations', 'yes', 'a boolean'],
    ['extensions', 'svx', 'an array of file extensions without a dot'],
    ['extensions', ['svx', ''], 'an array of file extensions without a dot'],
    ['extensions', ['.svx'], 'an array of file extensions without a dot'],
    ['extensions', ['json'], 'an array of file extensions without a dot'],
    ['extensions', ['yaml'], 'an array of file extensions without a dot'],
    ['extensions', [1], 'an array of file extensions without a dot'],
    ['tags', 'x', 'an object'],
  ])('throws TypeError for an invalid `%s`: %s', (key, value, expected) => {
    expect(() => registerEditorSyntax('liquid', getSyntax({ [key]: value }))).toThrow(
      `The \`syntax.${key}\` option for \`CMS.registerEditorSyntax()\` must be ${expected}`,
    );
  });

  test.each([
    ['read', { write: () => '' }],
    ['write', { read: () => undefined }],
    ['read', { read: 'x', write: () => '' }],
    ['escapeContent', { read: () => undefined, write: () => '', escapeContent: 'x' }],
    ['unescapeContent', { read: () => undefined, write: () => '', unescapeContent: 1 }],
  ])('throws TypeError for invalid `tags.%s`', (key, tags) => {
    expect(() => registerEditorSyntax('liquid', getSyntax({ tags }))).toThrow(
      `The \`syntax.tags.${key}\` option for \`CMS.registerEditorSyntax()\` must be a function`,
    );
  });

  test('parses the collections again if the syntax has extensions', () => {
    collectionCacheMap.set('posts', undefined);
    registerEditorSyntax('liquid', getSyntax());
    expect(collectionCacheMap.has('posts')).toBe(true);

    registerEditorSyntax('liquid', getSyntax({ extensions: [] }));
    expect(collectionCacheMap.has('posts')).toBe(true);

    registerEditorSyntax('mdsvex', getSyntax({ extensions: ['svx'] }));
    expect(collectionCacheMap.has('posts')).toBe(false);
  });

  test('does not register an invalid syntax', () => {
    expect(() => registerEditorSyntax('liquid', getSyntax({ readToken: 1 }))).toThrow();
    expect(customEditorSyntaxRegistry.size).toBe(0);
  });
});
