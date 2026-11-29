import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { CodePanel } from './code-panel';

afterEach(cleanup);

describe('CodePanel header', () => {
  it('S1: draws no window dots, only the title and the controls that work', () => {
    const { container } = render(
      <CodePanel chrome="terminal" label="~/helix/run.sh" copyText="npm start">
        <pre>npm start</pre>
      </CodePanel>,
    );
    expect(container.querySelectorAll('.rounded-full')).toHaveLength(0);
    expect(screen.getByText('~/helix/run.sh', { selector: '.sm\\:inline' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /copy/i })).toBeTruthy();
  });
});
