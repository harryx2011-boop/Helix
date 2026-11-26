// One tappable row of the phone menu: a name, and a sentence under it for endpoints.
import Link from 'next/link';

export interface PhoneRowProps {
  href: string;
  label: string;
  detail?: string;
  onNavigate: () => void;
}

export function PhoneRow({ href, label, detail, onNavigate }: PhoneRowProps) {
  return (
    <li>
      <Link
        href={href}
        onClick={onNavigate}
        className="flex min-h-11 flex-col justify-center rounded-card px-2 py-2 transition-colors duration-fast ease-out-strong active:bg-violet-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet"
      >
        <span className="text-base font-medium leading-snug text-m-ink">{label}</span>
        {detail ? <span className="text-sm leading-snug text-m-ink/72">{detail}</span> : null}
      </Link>
    </li>
  );
}
