import { isObject } from '@sveltia/utils/object';

import { customEditorSyntaxRegistry } from '$lib/services/api/registries';
import { assertNotReserved, assertOption } from '$lib/services/api/validate';
import { isNonEmptyString } from '$lib/services/utils/string';

/**
 * @import { EditorSyntax } from '../../../types/public';
 */
// Don’t use `$lib` in `from` above, or type declarations will not be exported

/**
 * Names of the syntaxes built into the CMS, which can’t be registered again.
 * @type {readonly string[]}
 */
const BUILTIN_SYNTAX_NAMES = ['mdx'];

/**
 * Check that an option of the syntax is a function, if given.
 * @param {Record<string, any>} object Syntax or its `tags`.
 * @param {string} key Option name.
 * @param {string} prefix Prefix of the option name in the message, e.g. `syntax.tags.`.
 */
const assertOptionalFunction = (object, key, prefix) => {
  assertOption(
    object[key] === undefined || typeof object[key] === 'function',
    'registerEditorSyntax',
    `${prefix}${key}`,
    'a function',
  );
};

/**
 * Register a syntax of a template language, like Hugo shortcodes or Liquid tags, that the rich text
 * editor keeps intact, like it does for MDX: the syntax is shown as source in the rich text mode,
 * where it can be removed but not edited, and is saved as written. Use it with the `syntax` option
 * of a RichText field. Registering a syntax again replaces the previous one. It can be registered
 * after the CMS is loaded, until the field is shown.
 * @param {string} name Syntax name. This should match the `syntax` option of a RichText field where
 * the syntax will be used. `mdx` is built in and can’t be registered; use `format: mdx` for it.
 * @param {EditorSyntax} syntax Syntax. `startCharacters` and `readToken` are required. See the
 * {@link EditorSyntax} type for the other options.
 * @throws {TypeError} If `name` is not a non-empty string, `syntax` is not an object, or any of its
 * options has the wrong type.
 * @throws {Error} If `name` is reserved for a built-in syntax.
 * @see https://sveltiacms.app/docs/api/editor-syntaxes
 */
const registerEditorSyntax = (name, syntax) => {
  assertOption(isNonEmptyString(name), 'registerEditorSyntax', 'name', 'a non-empty string');

  assertNotReserved({
    name,
    reserved: BUILTIN_SYNTAX_NAMES,
    subject: 'editor syntax',
    builtin: 'built-in syntax',
    custom: 'custom syntax',
  });

  assertOption(isObject(syntax), 'registerEditorSyntax', 'syntax', 'an object');

  const {
    label,
    startCharacters,
    readToken,
    escapeCharacters,
    hasHtml,
    allowSplitTags,
    readsLinkDestinations,
    tags,
  } = syntax;

  assertOption(
    label === undefined || isNonEmptyString(label),
    'registerEditorSyntax',
    'syntax.label',
    'a non-empty string',
  );

  assertOption(
    isNonEmptyString(startCharacters),
    'registerEditorSyntax',
    'syntax.startCharacters',
    'a non-empty string',
  );

  assertOption(
    typeof readToken === 'function',
    'registerEditorSyntax',
    'syntax.readToken',
    'a function',
  );

  assertOption(
    escapeCharacters === undefined || typeof escapeCharacters === 'string',
    'registerEditorSyntax',
    'syntax.escapeCharacters',
    'a string',
  );

  assertOption(
    hasHtml === undefined || typeof hasHtml === 'boolean',
    'registerEditorSyntax',
    'syntax.hasHtml',
    'a boolean',
  );

  assertOption(
    allowSplitTags === undefined || typeof allowSplitTags === 'boolean',
    'registerEditorSyntax',
    'syntax.allowSplitTags',
    'a boolean',
  );

  assertOption(
    readsLinkDestinations === undefined || typeof readsLinkDestinations === 'boolean',
    'registerEditorSyntax',
    'syntax.readsLinkDestinations',
    'a boolean',
  );

  ['needsEscape', 'escape', 'isStatement', 'formatTag', 'onInsertComponent'].forEach((key) => {
    assertOptionalFunction(syntax, key, 'syntax.');
  });

  if (tags !== undefined) {
    assertOption(isObject(tags), 'registerEditorSyntax', 'syntax.tags', 'an object');
    assertOption(
      typeof tags.read === 'function',
      'registerEditorSyntax',
      'syntax.tags.read',
      'a function',
    );
    assertOption(
      typeof tags.write === 'function',
      'registerEditorSyntax',
      'syntax.tags.write',
      'a function',
    );

    ['escapeContent', 'unescapeContent'].forEach((key) => {
      assertOptionalFunction(tags, key, 'syntax.tags.');
    });
  }

  // The registered name is the one the `syntax` option of a field refers to
  customEditorSyntaxRegistry.set(name, { ...syntax, name });
};

// Export the function this way instead of `export const` to prevent the annotations from being
// stripped in the generated `register-editor-syntax.d.ts` file
export { registerEditorSyntax };
