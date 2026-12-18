import { customEditorSyntaxRegistry } from '$lib/services/api/registries';
import { cmsConfig } from '$lib/services/config';
import { getRootFieldName } from '$lib/services/contents/fields/rich-text/components/utils';
import { mdxEditorSyntax } from '$lib/services/contents/fields/rich-text/syntaxes/mdx';
import { findSyntaxByExtension } from '$lib/services/contents/file/extensions';

/**
 * @import {
 * CmsEditorSyntax,
 * EntryDraft,
 * FileConfig,
 * InternalCollection,
 * } from '$lib/types/private';
 * @import { FieldKeyPath, MarkdownField, RichTextField } from '$lib/types/public';
 */

/**
 * Names of the syntaxes that have already been reported as unknown, so each is only once, however
 * often the field is rendered.
 * @type {Set<string>}
 */
const reportedNames = new Set();

/**
 * Find a syntax by its name: `mdx`, or one registered with `CMS.registerEditorSyntax()`. The
 * registry is read when it’s needed, so a syntax registered after the CMS is loaded is found.
 * @param {string} name Syntax name.
 * @returns {CmsEditorSyntax | undefined} Syntax, or `undefined` if there is none.
 */
export const findSyntax = (name) =>
  name === mdxEditorSyntax.name ? mdxEditorSyntax : customEditorSyntaxRegistry.get(name);

/**
 * Get the syntax of a field by its name. Unlike {@link findSyntax}, it reports a name that isn’t
 * registered, once.
 * @param {string} name Syntax name.
 * @returns {CmsEditorSyntax | undefined} Syntax, or `undefined` if there is none.
 */
const getSyntaxByName = (name) => {
  const syntax = findSyntax(name);

  if (!syntax && !reportedNames.has(name)) {
    reportedNames.add(name);

    // eslint-disable-next-line no-console
    console.warn(
      `The “${name}” syntax of a RichText field isn’t registered with ` +
        '`CMS.registerEditorSyntax()`, so the field is edited as plain Markdown',
    );
  }

  return syntax;
};

/**
 * Get the syntax the given field keeps intact: MDX, or one registered with
 * `CMS.registerEditorSyntax()`. A field has MDX with the `mdx` format, or, unless another format is
 * specified, if it’s the body of an `.mdx` file, or of a file with an extension that a registered
 * syntax has in its `extensions` option, which gives it that syntax. The `syntax` option takes any
 * syntax by its name, unless the format is `html`, or `mdx`, which has its own. An unknown name is
 * reported and the field gets none. A field within a rich text editor component goes by the field
 * the component is in, as the component is part of its value.
 * @param {object} args Arguments.
 * @param {MarkdownField | RichTextField | undefined} args.fieldConfig Configuration of the field,
 * or of the field the component is in, if it can be found.
 * @param {FieldKeyPath} args.keyPath Key path of the field.
 * @param {EntryDraft | null | undefined} args.draft Entry draft the field is in, if any.
 * @returns {CmsEditorSyntax | undefined} Syntax, or `undefined` for plain Markdown and HTML.
 */
export const getFieldSyntax = ({ fieldConfig, keyPath, draft }) => {
  const defaults = cmsConfig.current?.field_defaults?.richtext;

  const { format, syntax: name } =
    fieldConfig?.widget === 'richtext'
      ? {
          format: fieldConfig.format ?? defaults?.format,
          syntax: fieldConfig.syntax ?? defaults?.syntax,
        }
      : {};

  if (format === 'html') {
    return undefined;
  }

  // `format: mdx` is `syntax: mdx`, so another syntax is ignored; see `parseRichTextFieldConfig()`
  if (format === 'mdx') {
    return mdxEditorSyntax;
  }

  if (typeof name === 'string') {
    return getSyntaxByName(name);
  }

  if (format || !draft) {
    return undefined;
  }

  const { collection, collectionFile, isIndexFile } = draft;

  const file = /** @type {FileConfig | undefined} */ (
    collectionFile?._file ??
      /** @type {InternalCollection & { _file?: FileConfig }} */ (collection)._file
  );

  const { extension } = (isIndexFile && file?.indexFile) || file || {};

  if (getRootFieldName(keyPath) !== (file?.bodyField?.key ?? 'body')) {
    return undefined;
  }

  // The extension is looked up when the field is shown, so a syntax registered by a script that
  // runs after the configuration is parsed counts
  return extension === 'mdx' ? mdxEditorSyntax : findSyntaxByExtension(extension);
};
