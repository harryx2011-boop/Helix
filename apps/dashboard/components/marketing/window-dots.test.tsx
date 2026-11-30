import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { EvidenceChip } from './bento';
import { BrowserBar } from './browser-bar';

afterEach(cleanup);

describe('Marketing window chrome', () => {
  it('S1: the evidence chip draws no window dots, only its text', () => {
    const { container } = render(<EvidenceChip>POST /v1/scrape</EvidenceChip>);
    expect(container.querySelectorAll('.rounded-full')).toHaveLength(0);
    expect(screen.getByText('POST /v1/scrape')).toBeTruthy();
  });

  it('S2: the browser bar draws no window dots, only its address', () => {
    const { container } = render(<BrowserBar>https://example.com</BrowserBar>);
    expect(container.querySelectorAll('.rounded-full')).toHaveLength(0);
    expect(screen.getByText('https://example.com')).toBeTruthy();
  });
});
