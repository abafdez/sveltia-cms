/**
 * Editor components written as tags of a syntax, like `<Callout type="info">…</Callout>` in MDX or
 * `{{< note >}}…{{< /note >}}` in Hugo, which have the `tag` option, or the `jsx` one for MDX,
 * instead of `pattern`, `fromBlock` and `toBlock`.
 */

import { findSyntaxTokens } from '@sveltia/ui';

import {
  fromTagElement,
  SOURCE_FIELD_NAME,
  toTagElement,
  VARIANT_FIELD_NAME,
} from '$lib/services/contents/fields/rich-text/components/tag-element';
import { findSyntax } from '$lib/services/contents/fields/rich-text/syntax';
import { createMatcher } from '$lib/services/utils/regex';

/**
 * @import { TagComponent } from '$lib/services/contents/fields/rich-text/components/tag-element';
 * @import { TextEditorSyntax } from '@sveltia/ui';
 * @import { SyntaxToken, ResolvedEditorComponentDefinition } from '$lib/types/private';
 * @import {
 * CustomEditorComponentDefinition,
 * JsxEditorComponentDefinition,
 * TagComponentOptions,
 * TagEditorComponentDefinition,
 * } from '$lib/types/public';
 */

/**
 * Name of the syntax of the `jsx` option, which is the shorthand of a `tag` option for MDX.
 */
const JSX_SYNTAX_NAME = 'mdx';
/**
 * Names of the components already reported as unusable, so each is only once.
 * @type {Set<string>}
 */
const reportedIds = new Set();

/**
 * Check if the given component definition is written as a tag, with the `tag` option or the `jsx`
 * shorthand.
 * @param {{ jsx?: any, tag?: any } | CustomEditorComponentDefinition | undefined} definition
 * Definition passed to the `CMS.registerEditorComponent()` API, or a resolved one.
 * @returns {definition is JsxEditorComponentDefinition | TagEditorComponentDefinition} Result.
 */
export const isTagComponent = (definition) =>
  !!definition &&
  (('jsx' in definition && definition.jsx !== undefined) ||
    ('tag' in definition && definition.tag !== undefined));

/**
 * Get the options of the tag of a component: the `tag` option, or the `jsx` one, which is the same
 * as `tag` with the MDX syntax.
 * @param {JsxEditorComponentDefinition | TagEditorComponentDefinition} definition Definition.
 * @returns {TagComponentOptions} Options.
 */
export const getTagOptions = (definition) => {
  const { jsx, tag } = /** @type {Record<string, any>} */ (definition);

  return tag ?? { syntax: JSX_SYNTAX_NAME, name: jsx.name, inline: jsx.inline };
};

/**
 * Get the syntax of the tag of a component, if it’s registered and can read and write tags.
 * @param {{ tag: TagComponentOptions }} component Component.
 * @returns {TextEditorSyntax | undefined} Syntax.
 */
const getTagSyntax = ({ tag }) => {
  const syntax = findSyntax(tag.syntax);

  return syntax?.tags ? syntax : undefined;
};

/**
 * Find the tags of the given element.
 * @param {string} text Text.
 * @param {string} elementName Name of the element.
 * @param {TextEditorSyntax} syntax Syntax.
 * @returns {SyntaxToken[]} Tags in the order they appear.
 */
const findTags = (text, elementName, syntax) =>
  findSyntaxTokens(text, syntax).tokens.filter(
    ({ type, name }) => type === 'tag' && name === elementName,
  );

/**
 * Find the end of the element starting with one of the given tags.
 * @param {SyntaxToken[]} tags Tags with the same name.
 * @param {number} index Index of the opening or self-closing tag.
 * @returns {number | undefined} Index right after the element, or `undefined` if it’s not closed.
 */
const findElementEnd = (tags, index) => {
  let depth = 0;

  return tags.slice(index).find(({ kind }) => {
    if (kind === 'open') {
      depth += 1;
    } else if (kind === 'close') {
      depth -= 1;
    }

    return depth === 0;
  })?.end;
};

/**
 * Match the component at the given position.
 * @param {string} text Text.
 * @param {TagComponent} component Component.
 * @param {TextEditorSyntax} syntax Syntax.
 * @param {number} start Index of the element.
 * @param {number} end Index right after the element.
 * @returns {RegExpExecArray | undefined} Match like that of a regular expression that captures the
 * whole element, or `undefined` if the element isn’t an instance of the component.
 */
const matchElement = (text, component, syntax, start, end) => {
  const source = text.slice(start, end);

  // An inline element is within a line, and a block takes whole lines
  const isInPlace = component.tag.inline
    ? !source.includes('\n')
    : (start === 0 || text[start - 1] === '\n') && /^[ \t]*(?:\n|$)/.test(text.slice(end));

  return isInPlace && fromTagElement(source, component, syntax)
    ? /** @type {RegExpExecArray} */ (
        Object.assign([source, source], { index: start, input: text, groups: undefined })
      )
    : undefined;
};

/**
 * Find the instances of a component in the given text. An instance within another one is part of
 * it.
 * @param {string} text Text.
 * @param {TagComponent} component Component.
 * @returns {RegExpExecArray[]} Matches in the order they appear.
 */
export const findTagMatches = (text, component) => {
  const { name } = component.tag;
  const syntax = getTagSyntax(component);

  if (!syntax || !text.includes(name)) {
    return [];
  }

  const tags = findTags(text, name, syntax);
  /** @type {RegExpExecArray[]} */
  const matches = [];
  let lastEnd = 0;

  tags.forEach(({ start, kind }, index) => {
    const end = start < lastEnd || kind === 'close' ? undefined : findElementEnd(tags, index);
    const match = end ? matchElement(text, component, syntax, start, end) : undefined;

    if (match) {
      matches.push(match);
      lastEnd = /** @type {number} */ (end);
    }
  });

  return matches;
};

/**
 * Match a component at the start of the given text. The editor tries this with the rest of the
 * document on every line, so read only as many paragraphs as it takes to find the end of the
 * element. The text is never cut within a paragraph, where that could change what the syntax means.
 * @param {string} text Text.
 * @param {TagComponent} component Component.
 * @returns {RegExpExecArray | undefined} Match.
 */
const matchAtStart = (text, component) => {
  const { name } = component.tag;
  const syntax = getTagSyntax(component);

  // Most lines aren’t the start of an element, which the syntax doesn’t have to read to tell
  if (
    !syntax ||
    !syntax.startCharacters.includes(text[0]) ||
    !text.slice(0, name.length + 32).includes(name)
  ) {
    return undefined;
  }

  let length = 0;
  /** @type {number | undefined} */
  let end;

  while (end === undefined && length < text.length) {
    const breakIndex = text.indexOf('\n\n', Math.max(length * 2, 1000));

    length = breakIndex === -1 ? text.length : breakIndex;

    const tags = findTags(text.slice(0, length), name, syntax);

    end = tags[0]?.start === 0 ? findElementEnd(tags, 0) : undefined;
  }

  return end ? matchElement(text, component, syntax, 0, end) : undefined;
};

/**
 * Create a regular expression that matches an element. One for a block has the `m` flag, which
 * tells it from an inline component, and only matches at the start of the text.
 * @param {TagComponent} component Component.
 * @returns {RegExp} Regular expression.
 */
const createTagPattern = (component) => {
  const { inline } = component.tag;

  return createMatcher(new RegExp('(?!)', inline ? '' : 'm'), (text) =>
    inline ? findTagMatches(text, component)[0] : matchAtStart(text, component),
  );
};

/**
 * Convert the definition of a component with the `tag` or `jsx` option to the shape of any other
 * field-based one, so the editor and the preview can handle it the same way. It gets a hidden
 * field to keep the source of a tag it has read, which is written back as it was unless the values
 * change, and another to keep the variant of the tag if the component has the `variant` option.
 * @param {JsxEditorComponentDefinition | TagEditorComponentDefinition} definition Definition passed
 * to the `CMS.registerEditorComponent()` API.
 * @returns {ResolvedEditorComponentDefinition} Resolved definition.
 */
export const resolveTagComponent = (definition) => {
  const tag = getTagOptions(definition);
  const component = { tag, fields: definition.fields };

  if (!getTagSyntax(component) && !reportedIds.has(definition.id)) {
    reportedIds.add(definition.id);

    // eslint-disable-next-line no-console
    console.warn(
      `The editor component “${definition.id}” is written as a tag of the “${tag.syntax}” ` +
        'syntax, which isn’t registered with `CMS.registerEditorSyntax()` or has no `tags`, ' +
        'so the component is not available',
    );
  }

  /** @type {import('$lib/types/public').Field[]} */
  const fields = [
    ...definition.fields,
    ...(tag.variant ? [{ name: VARIANT_FIELD_NAME, widget: 'hidden', default: tag.variant }] : []),
    { name: SOURCE_FIELD_NAME, widget: 'hidden', required: false },
  ];

  const resolved = { ...definition, tag, fields };

  return {
    ...resolved,
    pattern: createTagPattern(resolved),
    /**
     * Get the field values. The whole element is captured as well, because the match itself can
     * have placeholders of the editor.
     * @param {RegExpMatchArray} match Match.
     * @returns {Record<string, any>} Values.
     */
    fromBlock: ([, source]) => {
      const props = fromTagElement(
        source,
        resolved,
        /** @type {TextEditorSyntax} */ (getTagSyntax(resolved)),
      );

      return /** @type {Record<string, any>} */ (
        props && { ...props, [SOURCE_FIELD_NAME]: source }
      );
    },
    /**
     * Write the element.
     * @param {Record<string, any>} props Field values.
     * @returns {string} Source.
     */
    toBlock: (props) => {
      const syntax = getTagSyntax(resolved);

      return syntax ? toTagElement(props, resolved, syntax) : '';
    },
  };
};
