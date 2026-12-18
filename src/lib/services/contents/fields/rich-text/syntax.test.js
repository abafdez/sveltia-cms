/* eslint-disable jsdoc/require-jsdoc */

import { mdxSyntax } from '@sveltia/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { customEditorSyntaxRegistry } from '$lib/services/api/registries';
import { cmsConfig } from '$lib/services/config';

import { getFieldSyntax, isMdxSyntax } from './syntax.js';

/**
 * Create an entry draft for a file with the given configuration.
 * @param {Record<string, any>} file File configuration.
 * @param {Record<string, any>} [draft] Other draft properties.
 * @returns {any} Draft.
 */
const createDraft = (file, draft = {}) => ({ collection: { _file: file }, ...draft });

/**
 * Check a field.
 * @param {any} draft Entry draft.
 * @param {Record<string, any>} [config] Field options.
 * @param {string} [keyPath] Key path.
 * @returns {boolean} Whether the field keeps MDX intact.
 */
const check = (draft, config = {}, keyPath = 'body') =>
  getFieldSyntax({
    fieldConfig: /** @type {any} */ ({ name: 'body', widget: 'richtext', ...config }),
    keyPath,
    draft,
  }) === mdxSyntax;

describe('isMdxSyntax()', () => {
  it('tells the built-in MDX syntax from the others', () => {
    expect(isMdxSyntax(mdxSyntax)).toBe(true);
    expect(isMdxSyntax({ name: 'liquid', startCharacters: '{', readToken: () => null })).toBe(
      false,
    );
    expect(isMdxSyntax(undefined)).toBe(false);
  });
});

describe('getFieldSyntax()', () => {
  beforeEach(() => {
    cmsConfig.current = /** @type {any} */ ({});
  });

  it('follows the file extension for the body', () => {
    const mdx = createDraft({ extension: 'mdx' });

    expect(check(mdx)).toBe(true);
    expect(check(mdx, { widget: 'markdown' })).toBe(true);
    expect(check(mdx, {}, 'body:c12:text')).toBe(true);
    expect(check(mdx, {}, 'summary')).toBe(false);
    expect(check(createDraft({ extension: 'md' }))).toBe(false);
    expect(check({ collection: {} })).toBe(false);
    expect(check(undefined)).toBe(false);
  });

  it('follows the file extension if the field the component is in can’t be found', () => {
    const draft = createDraft({ extension: 'mdx' });

    expect(getFieldSyntax({ fieldConfig: undefined, keyPath: 'body:c1:a', draft })).toBe(mdxSyntax);
  });

  it('follows the key of the body field', () => {
    const draft = createDraft({ extension: 'mdx', bodyField: { key: 'content' } });

    expect(check(draft, {}, 'content')).toBe(true);
    expect(check(draft)).toBe(false);
  });

  it('follows the file of a collection, or the index file', () => {
    expect(
      check({ collection: { _file: {} }, collectionFile: { _file: { extension: 'mdx' } } }),
    ).toBe(true);

    const file = { extension: 'md', indexFile: { extension: 'mdx' } };

    expect(check(createDraft(file))).toBe(false);
    expect(check(createDraft(file, { isIndexFile: true }))).toBe(true);
    expect(check(createDraft({ extension: 'mdx' }, { isIndexFile: true }))).toBe(true);
  });

  it('prefers the format option', () => {
    const mdx = createDraft({ extension: 'mdx' });
    const md = createDraft({ extension: 'md' });

    expect(check(mdx, { format: 'markdown' })).toBe(false);
    expect(check(md, { format: 'mdx' }, 'summary')).toBe(true);
    expect(check(undefined, { format: 'mdx' })).toBe(true);
    // The Markdown field type doesn’t support the option
    expect(check(md, { widget: 'markdown', format: 'mdx' })).toBe(false);

    cmsConfig.current = /** @type {any} */ ({ field_defaults: { richtext: { format: 'mdx' } } });
    expect(check(md)).toBe(true);
    expect(check(md, { format: 'markdown' })).toBe(false);
  });
});

describe('getFieldSyntax() with the `syntax` option', () => {
  const liquid = { name: 'liquid', startCharacters: '{', readToken: () => null };
  const md = createDraft({ extension: 'md' });
  const mdx = createDraft({ extension: 'mdx' });

  /**
   * Get the syntax of a field.
   * @param {Record<string, any>} config Field options.
   * @param {any} [draft] Entry draft.
   * @param {string} [widget] Field type.
   * @returns {any} Syntax.
   */
  const getSyntax = (config, draft = md, widget = 'richtext') =>
    getFieldSyntax({
      fieldConfig: /** @type {any} */ ({ name: 'body', widget, ...config }),
      keyPath: 'body',
      draft,
    });

  beforeEach(() => {
    cmsConfig.current = /** @type {any} */ ({});
    customEditorSyntaxRegistry.clear();
    customEditorSyntaxRegistry.set('liquid', liquid);
  });

  afterEach(() => {
    customEditorSyntaxRegistry.clear();
    vi.restoreAllMocks();
  });

  it('returns the syntax registered with the name', () => {
    expect(getSyntax({ syntax: 'liquid' })).toBe(liquid);
    expect(getSyntax({ syntax: 'liquid', format: 'markdown' })).toBe(liquid);
    expect(getSyntax({ syntax: 'liquid' }, undefined)).toBe(liquid);
  });

  it('finds a syntax registered after the first lookup', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    customEditorSyntaxRegistry.delete('liquid');
    expect(getSyntax({ syntax: 'liquid' })).toBeUndefined();
    customEditorSyntaxRegistry.set('liquid', liquid);
    expect(getSyntax({ syntax: 'liquid' })).toBe(liquid);
  });

  it('takes the option from the field defaults', () => {
    cmsConfig.current = /** @type {any} */ ({ field_defaults: { richtext: { syntax: 'liquid' } } });
    expect(getSyntax({})).toBe(liquid);
    expect(getSyntax({ syntax: 'mdx' })).toBe(mdxSyntax);
    expect(getSyntax({ format: 'html' })).toBeUndefined();
  });

  it('prefers the option to the extension of the file', () => {
    expect(getSyntax({}, mdx)).toBe(mdxSyntax);
    expect(getSyntax({ syntax: 'liquid' }, mdx)).toBe(liquid);
  });

  it('returns the MDX syntax for `mdx`, which is the same as the format', () => {
    expect(getSyntax({ syntax: 'mdx' })).toBe(mdxSyntax);
    expect(getSyntax({ syntax: 'mdx', format: 'mdx' })).toBe(mdxSyntax);
  });

  it('prefers `format: mdx` to another syntax', () => {
    expect(getSyntax({ syntax: 'liquid', format: 'mdx' })).toBe(mdxSyntax);
  });

  it('ignores the option with the `html` format and for the Markdown field type', () => {
    expect(getSyntax({ syntax: 'liquid', format: 'html' })).toBeUndefined();
    expect(getSyntax({ syntax: 'liquid' }, md, 'markdown')).toBeUndefined();
  });

  it('warns once about an unknown syntax and falls back to plain Markdown', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(getSyntax({ syntax: 'unknown' })).toBeUndefined();
    expect(getSyntax({ syntax: 'unknown' }, mdx)).toBeUndefined();
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'The “unknown” syntax of a RichText field isn’t registered with ' +
        '`CMS.registerEditorSyntax()`, so the field is edited as plain Markdown',
    );
  });
});
