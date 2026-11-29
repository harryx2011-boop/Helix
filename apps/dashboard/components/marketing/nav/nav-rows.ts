// Link rows for the Docs and Tools menus, shared by the desktop panels and the phone menu.
export interface NavRow {
  label: string;
  href: string;
}

export const DOCS_ROWS: readonly NavRow[] = [
  { label: 'Getting Started', href: '/docs/getting-started' },
  { label: 'API Reference', href: '/docs/api-reference' },
  { label: 'Self-Host Guide', href: '/self-host' },
  { label: 'CLI', href: '/docs/cli' },
  { label: 'MCP', href: '/docs/mcp' },
  { label: 'SDKs', href: '/docs/sdks' },
  { label: 'Skills', href: '/docs/skills' },
  { label: 'Agent Onboarding', href: '/agent-onboarding/SKILL.md' },
  { label: 'llms.txt', href: '/llms.txt' },
];

export const TOOL_ROWS: readonly NavRow[] = [
  { label: 'Get the source', href: '/download' },
  { label: 'Status', href: '/status' },
];

export interface AppCta {
  href: string;
  label: string;
}

export const APP_CTA: AppCta =
  process.env.NEXT_PUBLIC_HELIX_WEBSITE === '1'
    ? { href: '/download', label: 'Get the source' }
    : { href: '/app', label: 'Open app' };
