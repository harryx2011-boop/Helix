// The right side of the APIs menu: one endpoint's name, sentence, request, response and docs link.
import Link from 'next/link';
import { CodeBlock } from './code-block';
import { requestText, responseText, statusText, type WirePreview } from './wire-previews';

export interface PreviewPaneProps {
  preview: WirePreview;
  onNavigate: () => void;
}

export function PreviewPane({ preview, onNavigate }: PreviewPaneProps) {
  return (
    <div className="flex h-full flex-col gap-4 p-6">
      <div className="shrink-0">
        <h3 className="text-xl font-medium leading-tight tracking-tight text-m-ink">{preview.name}</h3>
        <p className="mt-1 text-sm text-m-ink/72">{preview.sentence}</p>
      </div>
      <CodeBlock label={`${preview.name} request`} text={requestText(preview)} lead={preview.method} className="shrink-0" />
      <CodeBlock
        label={`${preview.name} response`}
        text={responseText(preview)}
        status={statusText(preview)}
        className="min-h-32 flex-1"
      />
      <Link
        href={preview.docsHref}
        onClick={onNavigate}
        className="w-fit shrink-0 rounded-card text-sm font-medium text-violet-deep underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet"
      >
        {preview.name} docs
      </Link>
    </div>
  );
}
