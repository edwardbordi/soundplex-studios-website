"use client";

/**
 * A checkbox drawn from Studio's own colors (Ed, 2026-12-22: the browser's native one stayed dark
 * in light mode). Empty = the surface with a border; ticked = the accent with a tick in the
 * accent's text color (Ed, 2026-12-27: dark on the gold in dark mode, centered in the box).
 */
export default function Check({ checked, onChange, disabled, label }: { checked: boolean; onChange: () => void; disabled?: boolean; label: string }) {
  return (
    <span className="relative inline-grid h-[18px] w-[18px] shrink-0 place-items-center align-middle">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        aria-label={label}
        className="absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none rounded-[4px] border transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        style={{
          borderColor: checked ? "var(--signal)" : "var(--border)",
          backgroundColor: checked ? "var(--signal)" : "var(--surface-1)",
        }}
      />
      {checked && (
        <svg viewBox="0 0 16 16" width="13" height="13" className="pointer-events-none relative" aria-hidden="true">
          <path d="M3.8 8.3 6.6 11 12.2 5.2" fill="none" stroke="var(--signal-fg)" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}
