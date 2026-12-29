"use client";

/** The star on a member's card or row (Ed, 2026-12-28). Only you see who you starred. */
export default function StarButton({ on, name, onToggle, className = "" }: { on: boolean; name: string; onToggle: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-pressed={on}
      aria-label={on ? `Take ${name} off My people` : `Add ${name} to My people`}
      title={on ? "In My people (only you see this)" : "Add to My people"}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors ${on ? "text-[#d4a030]" : "text-(--mx-faint) hover:text-[#d4a030]"} ${className}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
        <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
      </svg>
    </button>
  );
}
