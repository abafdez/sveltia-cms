/**
 * @file Type-level check that the public editor syntax types and the ones in Sveltia UI match.
 *
 * `EditorSyntax` and its parts in `public.js` are copies of the `TextEditorSyntax` types of Sveltia
 * UI, because `public.js` becomes the published `public.d.ts`, and Sveltia UI is bundled, not a
 * dependency of the package, so the declarations can’t refer to it. A syntax registered with
 * `CMS.registerEditorSyntax()` is handed to the text editor as it is, so a member that is typed
 * differently on one side would only fail at run time. Nothing is built from this file: `tsc`
 * checks it with `jsconfig.types.json` (`pnpm check:types`, part of `pnpm check`), because
 * `svelte-check` doesn’t check plain `.js` files, and fails with “Type 'false' does not satisfy the
 * constraint 'true'” at the alias that has drifted.
 *
 * What the two don’t share is written down here: `onInsertComponent` and `extensions` are only in
 * the CMS, `name` is optional in the CMS because `CMS.registerEditorSyntax()` fills it in, and
 * `escape` is given a Lexical `TextNode` by Sveltia UI, of which the CMS type has only the part an
 * `escape` function needs, so the node is checked one way.
 */

/**
 * @import {
 * EditorSyntax,
 * EditorSyntaxTag,
 * EditorSyntaxTagParts,
 * EditorSyntaxTags,
 * EditorSyntaxTextNode,
 * EditorSyntaxToken,
 * EditorSyntaxValue,
 * } from '$lib/types/public';
 * @import {
 * TextEditorSyntax,
 * TextEditorSyntaxTag,
 * TextEditorSyntaxTagParts,
 * TextEditorSyntaxTags,
 * TextEditorSyntaxToken,
 * TextEditorSyntaxValue,
 * } from '@sveltia/ui';
 */

/**
 * Whether two types are assignable to each other.
 * @template A
 * @template B
 * @typedef {[A] extends [B] ? ([B] extends [A] ? true : false) : false} Matches
 */

/**
 * Only accepts `true`, so an alias of `Matches` that is `false` is an error.
 * @template {true} T
 * @typedef {T} Assert
 */

/**
 * Members of the syntax that the CMS has apart from Sveltia UI, or types differently on purpose.
 * @typedef {'name' | 'escape' | 'extensions' | 'onInsertComponent'} CmsOnlySyntaxKeys
 */

/**
 * @typedef {Assert<
 * Matches<Omit<EditorSyntax, CmsOnlySyntaxKeys>, Omit<TextEditorSyntax, CmsOnlySyntaxKeys>>
 * >} SyntaxMatches
 */

/**
 * @typedef {Assert<Matches<Required<Pick<EditorSyntax, 'name'>>, Pick<TextEditorSyntax, 'name'>>>}
 * NameMatches
 */

/**
 * The node Sveltia UI gives to `escape` has to be one the CMS type accepts, and the function
 * Sveltia UI takes has to accept what a registered one is given.
 * @typedef {Assert<
 * NonNullable<TextEditorSyntax['escape']> extends (markdown: string, node: infer N) => string
 * ? [N] extends [EditorSyntaxTextNode] ? true : false
 * : false
 * >} EscapeNodeMatches
 */

/**
 * @typedef {Assert<Matches<EditorSyntaxToken, TextEditorSyntaxToken>>} TokenMatches
 */

/**
 * @typedef {Assert<Matches<EditorSyntaxValue, TextEditorSyntaxValue>>} ValueMatches
 */

/**
 * @typedef {Assert<Matches<EditorSyntaxTag, TextEditorSyntaxTag>>} TagMatches
 */

/**
 * @typedef {Assert<Matches<EditorSyntaxTagParts, TextEditorSyntaxTagParts>>} TagPartsMatches
 */

/**
 * @typedef {Assert<Matches<EditorSyntaxTags, TextEditorSyntaxTags>>} TagsMatch
 */

export {};
