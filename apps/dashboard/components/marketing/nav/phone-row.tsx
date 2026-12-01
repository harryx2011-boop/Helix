// One tappable row of the phone menu: a name.
import Link from 'next/link';

export interface PhoneRowProps {
  href: string;
  label: string;
  onNavigate: () => void;
}

export function PhoneRow({ href, label, onNavigate }: PhoneRowProps) {
  return (
    <li>
      <Link
        href={href}
        onClick={onNavigate}
        className="flex min-h-11 items-center rounded-card px-2 py-2 transition-colors duration-fast ease-out-strong active:bg-violet-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet"
      >
        <span className="text-base font-normal leading-snug text-m-ink/72">{label}</span>
      </Link>
    </li>
  );
}
