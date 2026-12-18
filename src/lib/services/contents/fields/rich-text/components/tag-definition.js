/**
 * Checking and preparing the definition of a component written as a tag when it’s
 * registered with the `CMS.registerEditorComponent()` API.
 */

import { isObject } from '@sveltia/utils/object';

import { assertDefinition, assertValid } from '$lib/services/api/validate';
import {
  getTagOptions,
  isTagComponent,
} from '$lib/services/contents/fields/rich-text/components/tag-components';
import { CHILDREN_FIELD_NAME } from '$lib/services/contents/fields/rich-text/components/tag-element';
import { isNonEmptyString } from '$lib/services/utils/string';

/**
 * @import {
 * EditorComponentDefinition,
 * Field,
 * JsxEditorComponentDefinition,
 * TagEditorComponentDefinition,
 * } from '$lib/types/public';
 */

/**
 * Validate the `jsx` option of a component written as a JSX element, the MDX shorthand of `tag`.
 * @param {Record<string, any>} jsx Option.
 */
const validateJsxOption = (jsx) => {
  assertDefinition(isObject(jsx), 'jsx', 'an object');

  assertDefinition(
    typeof jsx.name === 'string' && /^[A-Za-z_$][\w$]*(?:[.:-][\w$]+)*$/.test(jsx.name),
    'jsx.name',
    'a JSX element name',
  );

  assertDefinition(
    jsx.import === undefined ||
      (isNonEmptyString(jsx.import) && /^import\b[^\n]+$/.test(jsx.import.trim())),
    'jsx.import',
    'an `import` statement on a single line',
  );

  assertDefinition(
    jsx.inline === undefined || typeof jsx.inline === 'boolean',
    'jsx.inline',
    'a boolean',
  );
};

/**
 * Validate the `tag` option of a component written as a tag of a syntax. The syntax can’t be
 * checked, as it can be registered after the component.
 * @param {Record<string, any>} tag Option.
 */
const validateTagOption = (tag) => {
  assertDefinition(isObject(tag), 'tag', 'an object');
  assertDefinition(isNonEmptyString(tag.syntax), 'tag.syntax', 'a non-empty string');

  assertDefinition(
    typeof tag.name === 'string' && /^[^\s]+$/.test(tag.name),
    'tag.name',
    'a tag name without spaces',
  );

  assertDefinition(
    tag.inline === undefined || typeof tag.inline === 'boolean',
    'tag.inline',
    'a boolean',
  );

  assertDefinition(
    tag.variant === undefined || isNonEmptyString(tag.variant),
    'tag.variant',
    'a non-empty string',
  );
};

/**
 * Validate the `tag` or `jsx` option of a component written as a tag, which is given in place of
 * the `pattern`, `fromBlock` and `toBlock` options.
 * @param {JsxEditorComponentDefinition | TagEditorComponentDefinition} definition Component
 * definition.
 */
const validateTagOptions = (definition) => {
  const { jsx, tag, pattern, fromBlock, toBlock } = /** @type {Record<string, any>} */ (definition);

  assertValid(
    jsx === undefined || tag === undefined,
    'The `definition.jsx` can’t be used with `definition.tag`, as it’s the same as `tag` with ' +
      'the `mdx` syntax',
  );

  if (tag === undefined) {
    validateJsxOption(jsx);
  } else {
    validateTagOption(tag);
  }

  assertValid(
    [pattern, fromBlock, toBlock].every((option) => option === undefined),
    `The \`definition.${tag === undefined ? 'jsx' : 'tag'}\` can’t be used with ` +
      '`definition.pattern`, `definition.fromBlock` or `definition.toBlock`',
  );
};

/**
 * Get the field holding the content of a component written as a tag.
 * @param {JsxEditorComponentDefinition | TagEditorComponentDefinition} definition Component
 * definition.
 * @returns {Field | undefined} Field, if any.
 */
const getChildrenField = ({ fields }) => fields.find(({ name }) => name === CHILDREN_FIELD_NAME);

/**
 * Validate the fields of a component written as a tag, each of which is an attribute with the same
 * name, or the one at the position the `position` option gives, or the content.
 * @param {JsxEditorComponentDefinition | TagEditorComponentDefinition} definition Component
 * definition.
 */
const validateTagFields = (definition) => {
  const childrenField = getChildrenField(definition);
  const positions = definition.fields.map((field) => /** @type {any} */ (field).position);

  // The name of an attribute of an element written as JSX is limited, while another syntax can
  // allow more, so it’s left to the syntax to leave out what it can’t write
  assertValid(
    'jsx' in definition
      ? definition.fields.every(
          ({ name, position }) =>
            position !== undefined || /^[A-Za-z_$][\w$-]*(?::[\w$-]+)?$/.test(name),
        )
      : definition.fields.every(
          ({ name, position }) => position !== undefined || /^\S+$/.test(name),
        ),
    'The name of each field in `definition.fields` must be a valid attribute name, unless the ' +
      'field has the `position` option',
  );

  assertValid(
    positions.every((position) => position === undefined || Number.isInteger(position)) &&
      positions.every((position) => position === undefined || position >= 0),
    'The `position` of a field in `definition.fields` must be a non-negative integer',
  );

  assertValid(
    new Set(positions.filter((position) => position !== undefined)).size ===
      positions.filter((position) => position !== undefined).length,
    'The `position` of each field in `definition.fields` must be unique',
  );

  assertValid(
    !childrenField || /** @type {any} */ (childrenField).position === undefined,
    'The `children` field in `definition.fields` can’t have the `position` option, as it holds ' +
      'the content of the element',
  );

  assertValid(
    !childrenField ||
      ['string', 'text', 'richtext', 'markdown'].includes(childrenField.widget ?? 'string'),
    'The `children` field in `definition.fields` must be a String, Text, RichText or Markdown ' +
      'field, as it holds the content of the element',
  );
};

/**
 * Validate the `tag` or `jsx` option and the fields of a component written as a tag.
 * @param {JsxEditorComponentDefinition | TagEditorComponentDefinition} definition Component
 * definition.
 */
export const validateTagDefinition = (definition) => {
  validateTagOptions(definition);
  validateTagFields(definition);
};

/**
 * Limit the content of an inline component written as a tag to a single line, as a block
 * like a list can’t be within a line of text. Any other component is left as is.
 * @param {EditorComponentDefinition | JsxEditorComponentDefinition |
 * TagEditorComponentDefinition} definition Component definition, modified in place.
 */
export const limitInlineContent = (definition) => {
  const childrenField =
    isTagComponent(definition) && getTagOptions(definition).inline
      ? getChildrenField(definition)
      : undefined;

  if (childrenField?.widget === 'richtext' || childrenField?.widget === 'markdown') {
    childrenField.multiline = false;
  }
};
