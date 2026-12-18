/**
 * Reading and writing a single element, written as a tag of a syntax, as the field values of an
 * editor component: each field is an attribute, while the `children` field, if any, is the content
 * between the tags.
 */

import { findSyntaxTokens } from '@sveltia/ui';
import equal from 'fast-deep-equal';

import { convertImageValues } from '$lib/services/contents/fields/image/convert';
import {
  canHoldValue,
  getAttributeValue,
} from '$lib/services/contents/fields/rich-text/components/tag-attributes';

/**
 * @import { TextEditorSyntax } from '@sveltia/ui';
 * @import { SyntaxToken } from '$lib/types/private';
 * @import { EditorComponentDefinition, Field, TagComponentOptions } from '$lib/types/public';
 */

/**
 * Component as it’s needed to read and write an element.
 * @typedef {{ tag: TagComponentOptions, fields: EditorComponentDefinition['fields'] }} TagComponent
 */

/**
 * Parts of an element.
 * @typedef {object} TagElement
 * @property {Record<string, any>} attributes Attribute values.
 * @property {string | undefined} children Content between the tags, or `undefined` if the element
 * is self-closing.
 * @property {string | undefined} variant Variant of the tag, if the syntax has any.
 */

/**
 * Name of the field holding the content between the tags.
 */
export const CHILDREN_FIELD_NAME = 'children';

/**
 * Name of the hidden field that holds the variant of a tag, which a component with the `variant`
 * option has.
 */
export const VARIANT_FIELD_NAME = '__tag_variant';

/**
 * Name of the hidden field that holds the source of a tag that has been read, so it’s written back
 * as it was unless the component is edited.
 */
export const SOURCE_FIELD_NAME = '__tag_source';

/**
 * Get the name of the attribute a field is written as: a number for a field with the `position`
 * option, as the syntax names a positional parameter, otherwise the name of the field.
 * @param {Field} field Field.
 * @returns {string} Attribute name.
 */
const getAttributeName = (field) => {
  const { position } = /** @type {{ position?: number }} */ (field);

  return position === undefined ? field.name : String(position);
};

/**
 * Get the fields that are written as attributes, which are all but the content and the variant.
 * @param {Field[]} fields Fields of the component.
 * @returns {Field[]} Fields.
 */
const getAttributeFields = (fields) =>
  fields.filter(
    ({ name }) =>
      name !== CHILDREN_FIELD_NAME && name !== VARIANT_FIELD_NAME && name !== SOURCE_FIELD_NAME,
  );

/**
 * Remove the blank lines around the content of a block element, and the indentation all of its
 * lines have.
 * @param {string} content Content between the tags.
 * @returns {string} Content.
 */
const dedent = (content) => {
  const lines = content
    .replace(/^(?:[ \t]*\n)+/, '')
    .trimEnd()
    .split('\n');

  const indent = Math.min(
    ...lines.filter((line) => line.trim()).map((line) => line.search(/[^ \t]/)),
  );

  return indent > 0 && Number.isFinite(indent)
    ? lines.map((line) => line.slice(indent)).join('\n')
    : lines.join('\n');
};

/**
 * Check if any of the given syntax has a string over lines.
 * @param {string} content Content between the tags.
 * @param {SyntaxToken[]} tokens Syntax in the content.
 * @returns {boolean} Result.
 */
const hasMultilineString = (content, tokens) =>
  tokens.some(({ start, end }) =>
    (content.slice(start, end).match(/"[^"]*"|'[^']*'|`[^`]*`/g) ?? []).some((string) =>
      string.includes('\n'),
    ),
  );

/**
 * Read the content between the tags of a block element. The content can’t be restored if removing
 * the indentation changes a string over lines, or if it has syntax that can’t be read.
 * @param {string} content Content.
 * @param {TextEditorSyntax} syntax Syntax.
 * @returns {string | undefined} Markdown, or `undefined` if it’s not the same as the content.
 */
export const readContent = (content, syntax) => {
  const children = dedent(content);
  const { tokens, errorIndex } = findSyntaxTokens(content, syntax);

  return errorIndex !== undefined ||
    (!content.includes(children) && hasMultilineString(content, tokens))
    ? undefined
    : children;
};

/**
 * Read an element.
 * @param {string} source Source of the element.
 * @param {TagComponent} component Component.
 * @param {TextEditorSyntax} syntax Syntax.
 * @returns {TagElement | undefined} Element, or `undefined` if it can’t be edited with the fields
 * of the component without losing anything.
 */
const readElement = (source, { tag: { name, inline, variant }, fields }, syntax) => {
  const tag = syntax.tags?.read(source);
  // A component without the `variant` option only reads a tag without one, so it’s not lost
  const attributes = tag?.name === name && (variant || !tag.variant) ? tag.attributes : undefined;

  if (
    !tag ||
    !attributes ||
    // A field that’s missing would lose the attribute
    !Object.keys(attributes).every((key) =>
      getAttributeFields(fields).some((field) => getAttributeName(field) === key),
    )
  ) {
    return undefined;
  }

  const values = Object.fromEntries(
    Object.entries(attributes).map(([key, value]) => [
      /** @type {Field} */ (
        getAttributeFields(fields).find((field) => getAttributeName(field) === key)
      ).name,
      value,
    ]),
  );

  if (tag.kind === 'self-closing') {
    return { attributes: values, children: undefined, variant: tag.variant };
  }

  const content = tag.content ?? '';

  if (
    !fields.some((field) => field.name === CHILDREN_FIELD_NAME) ||
    // The tags of a block are on lines of their own. Text on the same line isn’t a paragraph,
    // unlike in the output below
    (!inline && content && !/^[ \t]*\n(?:[^]*\n)?[ \t]*$/.test(content))
  ) {
    return undefined;
  }

  if (inline) {
    return { attributes: values, children: content, variant: tag.variant };
  }

  const children = readContent(content, syntax);

  return children === undefined
    ? undefined
    : { attributes: values, children, variant: tag.variant };
};

/**
 * Check if the content between the tags is edited as plain text rather than Markdown.
 * @param {Field[]} fields Fields of the component.
 * @returns {boolean} Result.
 */
const hasPlainTextChildren = (fields) =>
  !['richtext', 'markdown'].includes(
    fields.find(({ name }) => name === CHILDREN_FIELD_NAME)?.widget ?? 'string',
  );

/**
 * Write an element with the given field values, in the form the syntax gives it.
 * @param {Record<string, any>} props Field values.
 * @param {TagComponent} component Component.
 * @param {TextEditorSyntax} syntax Syntax.
 * @returns {string} Source.
 */
const writeTagElement = (props, { tag: { name, inline, variant }, fields }, syntax) => {
  const { tags } = /** @type {Required<TextEditorSyntax>} */ (syntax);

  const attributes = Object.fromEntries(
    getAttributeFields(fields).map((field) => [
      getAttributeName(field),
      getAttributeValue(field, props[field.name]),
    ]),
  );

  // The variant of the tag that was read, or else the one new tags are written with
  const tagVariant = props[VARIANT_FIELD_NAME] || variant || undefined;
  const value = props[CHILDREN_FIELD_NAME];
  let text = typeof value === 'string' ? value.trim() : '';

  if (!text || !fields.some((field) => field.name === CHILDREN_FIELD_NAME)) {
    return tags.write({ name, attributes, variant: tagVariant });
  }

  if (inline) {
    text = text.replace(/\s*\n\s*/g, ' ');
  }

  if (hasPlainTextChildren(fields)) {
    text = tags.escapeContent?.(text, { inline }) ?? text;
  }

  return tags.write({ name, attributes, children: text, inline, variant: tagVariant });
};

/**
 * Get the field values from an element. An element that wouldn’t be written back with the same
 * attributes and content isn’t an instance of the component, so it’s left as code.
 * @param {string} source Source of the element.
 * @param {TagComponent} component Component.
 * @param {TextEditorSyntax} syntax Syntax.
 * @returns {Record<string, any> | undefined} Values, or `undefined` if the element can’t be edited
 * with the fields.
 */
export const fromTagElement = (source, component, syntax) => {
  const { fields } = component;
  const element = readElement(source, component, syntax);

  if (!element) {
    return undefined;
  }

  const { attributes, children, variant } = element;

  if (
    !fields.every(
      (field) => !(field.name in attributes) || canHoldValue(field, attributes[field.name]),
    ) ||
    // An image within a list or object that’s a string would be converted to an object
    !equal(convertImageValues(attributes, fields), attributes)
  ) {
    return undefined;
  }

  const props = {
    ...attributes,
    ...(variant ? { [VARIANT_FIELD_NAME]: variant } : {}),
    ...(children
      ? {
          children: hasPlainTextChildren(fields)
            ? (syntax.tags?.unescapeContent?.(children) ?? children)
            : children,
        }
      : {}),
  };

  const newElement = readElement(writeTagElement(props, component, syntax), component, syntax);

  return equal(newElement?.attributes, attributes) &&
    (newElement?.children ?? '') === (children ?? '')
    ? props
    : undefined;
};

/**
 * Write an element with the given field values. If they are those of the element that was read,
 * given as the `__tag_source` value, that element is returned as it was, with the form the author
 * gave it, like `{{< a />}}` instead of `{{< a >}}`, rather than written in the form of the syntax.
 * @param {Record<string, any>} props Field values.
 * @param {TagComponent} component Component.
 * @param {TextEditorSyntax} syntax Syntax.
 * @returns {string} Source.
 */
export const toTagElement = (props, component, syntax) => {
  const { [SOURCE_FIELD_NAME]: source, ...values } = props;
  const element = writeTagElement(values, component, syntax);

  if (typeof source !== 'string') {
    return element;
  }

  const readValues = fromTagElement(source, component, syntax);

  return readValues && element === writeTagElement(readValues, component, syntax)
    ? source
    : element;
};
