/**
 * Letting the syntax of a rich text field add to its statements, like the `import` statement an
 * editor component needs, when the component is inserted.
 */

import { $createSyntaxNode as createSyntaxNode, $isSyntaxNode as isSyntaxNode } from '@sveltia/ui';
import {
  $createParagraphNode as createParagraphNode,
  getNearestEditorFromDOMNode,
  $getRoot as getRoot,
  $isElementNode as isElementNode,
} from 'lexical';

import { getEntryDraftByElement } from '$lib/services/contents/draft/state.svelte';
import { getRootFieldName } from '$lib/services/contents/fields/rich-text/components/utils';

/**
 * @import { LexicalNode } from 'lexical';
 * @import { CmsEditorSyntax, EntryDraft, InternalLocaleCode } from '$lib/types/private';
 * @import { FieldKeyPath } from '$lib/types/public';
 */

/**
 * Check if the given node is a block of statements, like the `import` and `export` ones of MDX.
 * @param {LexicalNode | null} node Node.
 * @returns {node is LexicalNode} Result.
 */
const isStatementNode = (node) => isSyntaxNode(node) && node.isStatement();

/**
 * Call the `onInsertComponent` function of the syntax with the blocks of statements at the top of
 * the current rich text editor, and put the source it returns in the first one, or in a block of
 * its own at the top if there is none. It has to be called within an update.
 * @param {Pick<CmsEditorSyntax, 'onInsertComponent'>} syntax Syntax.
 * @param {Parameters<NonNullable<CmsEditorSyntax['onInsertComponent']>>[0]['component']} component
 * Component about to be inserted.
 */
const addToStatements = ({ onInsertComponent }, component) => {
  const statementNodes = getRoot()
    .getChildren()
    .map((block) => (isElementNode(block) ? block.getFirstChild() : null))
    .filter(isStatementNode);

  const [firstNode] = statementNodes;

  const source = onInsertComponent?.({
    component,
    statements: statementNodes.map((node) => node.getTextContent()),
  });

  if (source === undefined || source === firstNode?.getTextContent()) {
    return;
  }

  if (firstNode) {
    firstNode.replace(createSyntaxNode(source));

    return;
  }

  const paragraph = createParagraphNode().append(createSyntaxNode(source));
  const firstBlock = getRoot().getFirstChild();

  if (firstBlock) {
    firstBlock.insertBefore(paragraph);
  } else {
    getRoot().append(paragraph);
  }
};

/**
 * Let the syntax add to the statements of the rich text field an editor component is inserted in.
 * The component can be nested in another one, whose content is edited in an editor of its own, but
 * a statement can only be at the top level, so it’s added to the editor of the root field.
 * @param {object} args Arguments.
 * @param {Pick<CmsEditorSyntax, 'onInsertComponent'>} args.syntax Syntax.
 * @param {Parameters<NonNullable<CmsEditorSyntax['onInsertComponent']>>[0]['component']}
 * args.component Component about to be inserted.
 * @param {EntryDraft | null | undefined} args.draft Entry draft.
 * @param {InternalLocaleCode} args.locale Locale.
 * @param {FieldKeyPath} args.keyPath Key path of the field the component is inserted in.
 */
export const updateStatements = ({ syntax, component, draft, locale, keyPath }) => {
  const rootName = getRootFieldName(keyPath);

  // The same entry can be open in two panes, and another one in a dialog
  const selector = [
    `[data-locale="${CSS.escape(locale)}"]`,
    `[data-key-path="${CSS.escape(rootName)}"]`,
    '[data-lexical-editor]',
  ].join(' ');

  const element = [...document.querySelectorAll(selector)].find(
    (editorElement) => getEntryDraftByElement(editorElement)?.current === draft,
  );

  const editor = element ? getNearestEditorFromDOMNode(element) : null;

  // Within the update inserting the component, if it’s in the same editor, so both are undone at
  // once
  editor?.update(() => {
    addToStatements(syntax, component);
  });
};
