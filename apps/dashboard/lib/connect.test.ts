import { describe, expect, it } from 'vitest';
import { CONNECT_CLIENTS, mcpSnippet } from './connect';
import { generateCode } from './codegen';

const target = { apiKey: 'helix-k', mcpUrl: 'https://mcp.example/v1' };

describe('connect clients', () => {
  it('S1: lists the clients in alphabetical order with Generic last', () => {
    expect(CONNECT_CLIENTS).toEqual(['Claude Code', 'Codex', 'Cursor', 'Windsurf', 'Generic']);
  });

  it('S2: every client snippet carries the URL and the key', () => {
    for (const client of CONNECT_CLIENTS) {
      const text = mcpSnippet(client, target).lines.join('\n');
      expect(text).toContain('https://mcp.example/v1');
      expect(text).toContain('helix-k');
    }
  });

  it('S3: the MCP code sample is not tied to one client', () => {
    const code = generateCode('mcp', { endpoint: 'scrape', body: { url: 'https://a.test' }, mcpUrl: target.mcpUrl });
    expect(code).toContain('URL:    https://mcp.example/v1');
    expect(code).not.toMatch(/claude/i);
  });
});
