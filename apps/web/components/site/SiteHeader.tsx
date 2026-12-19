"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const guides = [
  ["/how-to-play", "Rules"],
  ["/strategy", "Strategy"],
  ["/history", "History"],
  ["/classroom", "Classroom"],
] as const;

export function SiteHeader({ onSettings }: { onSettings?: () => void }) {
  const path = usePathname();
  return (
    <header className="site-header">
      <Link href="/" className="ur-brand" aria-label="Royal Game of Ur home">
        <svg
          viewBox="0 0 40 40"
          width="34"
          height="34"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          {Array.from({ length: 8 }, (_, i) => (
            <ellipse key={i} cx="20" cy="9.5" rx="3.8" ry="7.6" transform={`rotate(${45 * i} 20 20)`} />
          ))}
          <circle cx="20" cy="20" r="3" fill="currentColor" />
        </svg>
        {onSettings ? (
          <span>
            Ur <small>2600 BCE</small>
          </span>
        ) : (
          "Royal Game of Ur"
        )}
      </Link>
      <nav aria-label="Guides">
        {guides.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      {onSettings ? (
        <button className="btn" onClick={onSettings}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 7h3m6 0h9M3 17h9m6 0h3" />
            <circle cx="9" cy="7" r="3" />
            <circle cx="15" cy="17" r="3" />
          </svg>
          Settings
        </button>
      ) : (
        <Link href="/" className="btn btn-primary">
          Play now
        </Link>
      )}
    </header>
  );
}
