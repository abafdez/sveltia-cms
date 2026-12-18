import { mdxSyntax } from '@sveltia/ui';
import { describe, expect, it, vi } from 'vitest';

import { importComponent } from './import.js';

import { mdxEditorSyntax } from '.';

vi.mock('./import.js', () => ({ importComponent: vi.fn() }));

describe('mdxEditorSyntax', () => {
  it('is the syntax of Sveltia UI with the parts of the CMS', () => {
    expect(mdxEditorSyntax).toMatchObject({ name: mdxSyntax.name, tags: mdxSyntax.tags });
    expect(mdxEditorSyntax.convertToMarkdown?.('<A>b</A>')).toBe('b');
    expect(mdxEditorSyntax.convertImage?.('<img src="a">')).toBe('<img src="a" />');
  });

  it('imports the component of the `jsx.import` option', () => {
    const context = { draft: undefined, locale: 'en', keyPath: 'body' };
    const jsx = { name: 'A', import: "import A from 'a'" };

    // @ts-ignore
    mdxEditorSyntax.onInsertComponent?.({ component: { jsx }, ...context });
    expect(importComponent).toHaveBeenCalledWith({ jsx, ...context });
  });

  it('imports nothing for any other component', () => {
    // @ts-ignore
    mdxEditorSyntax.onInsertComponent?.({ component: { jsx: { name: 'A' } } });
    // @ts-ignore
    mdxEditorSyntax.onInsertComponent?.({ component: {} });
    expect(importComponent).not.toHaveBeenCalled();
  });
});
