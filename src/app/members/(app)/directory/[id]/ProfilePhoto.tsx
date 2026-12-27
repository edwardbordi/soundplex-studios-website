"use client";

import { useRingColor } from "../../../LevelBadges";

/** The profile page's big photo, ringed in the member's level color like every avatar (Ed, 2026-12-27). */
export default function ProfilePhoto({ id, photo, initials }: { id: string; photo: string | null; initials: string }) {
  const ring = useRingColor(id);
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo} alt="" className="h-24 w-24 shrink-0 rounded-full border-2 object-cover" style={{ borderColor: ring }} />
  ) : (
    <span className="grid h-24 w-24 shrink-0 place-items-center rounded-full border-2 bg-(--mx-raised) text-[28px] font-medium text-(--mx-muted)" style={{ borderColor: ring }}>
      {initials}
    </span>
  );
}
