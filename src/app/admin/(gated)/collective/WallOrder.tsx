"use client";

import { useMemo, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { Button, Card } from "@realiizlabs/admin/shell";
import { setWallOrder, type AdminMember } from "@/lib/members/admin-actions";

/**
 * Studio → Members → Wall order (Ed, 2026-12-24): the public Connection Wall in miniature, one
 * square card per member (picture and first name), six to a row like the wall. George drags a
 * card to move it (or focuses it and uses the arrow keys), then saves. The "This could be you"
 * card always closes the wall, so it sits last here and doesn't move.
 */
const onWall = (m: AdminMember) => m.status === "active" && m.on_wall && m.wall_review === "approved";

function wallSorted(list: AdminMember[]) {
  return list.filter(onWall).sort((a, b) => {
    const ao = a.wall_order ?? Number.POSITIVE_INFINITY;
    const bo = b.wall_order ?? Number.POSITIVE_INFINITY;
    if (ao !== bo) return ao - bo;
    return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
  });
}

export default function WallOrder({ members, onSaved }: { members: AdminMember[]; onSaved: (ids: string[]) => void }) {
  const saved = useMemo(() => wallSorted(members), [members]);
  const [order, setOrder] = useState<string[]>(() => saved.map((m) => m.id));
  const [dragging, setDragging] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const cards = useRef<Record<string, HTMLLIElement | null>>({});

  // Keep in step with the list: someone approved or taken off since this opened.
  const savedIds = saved.map((m) => m.id);
  const ids = [...order.filter((id) => savedIds.includes(id)), ...savedIds.filter((id) => !order.includes(id))];
  const byId = new Map(saved.map((m) => [m.id, m]));
  const changed = ids.join() !== savedIds.join();

  if (saved.length === 0) return null;

  const move = (id: string, to: number) => {
    const from = ids.indexOf(id);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, id);
    setOrder(next);
    setMsg(null);
  };

  const onKey = (e: KeyboardEvent, id: string) => {
    const i = ids.indexOf(id);
    const step = { ArrowLeft: -1, ArrowUp: -6, ArrowRight: 1, ArrowDown: 6 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const to = Math.max(0, Math.min(ids.length - 1, i + step));
    move(id, to);
    requestAnimationFrame(() => cards.current[id]?.focus());
  };

  const save = () =>
    start(async () => {
      const res = await setWallOrder(ids);
      setMsg(res.ok ? { ok: true, text: res.message ?? "Saved." } : { ok: false, text: res.error });
      if (res.ok) onSaved(ids);
    });

  return (
    <div className="mb-6">
      <Card title={<>Wall order <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{saved.length}</span></>}>
        <p className="mb-4 text-sm" style={{ color: "var(--text-muted)" }}>
          This is the public wall in miniature, in the order visitors see it. Drag a member to a new
          place, then save. The invitation card always closes the wall.
        </p>
        <ul className="wallorder" aria-label="Members on the public wall, in order">
          {ids.map((id, i) => {
            const m = byId.get(id)!;
            const pic = m.portrait_url || m.photo_url;
            return (
              <li
                key={id}
                ref={(el) => {
                  cards.current[id] = el;
                }}
                className={`wallorder__card${dragging === id ? " is-dragging" : ""}`}
                draggable
                tabIndex={0}
                aria-label={`${m.first_name || m.email}, place ${i + 1} of ${ids.length}. Arrow keys move.`}
                onDragStart={(e) => {
                  setDragging(id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragging && dragging !== id) move(dragging, i);
                }}
                onDrop={(e) => e.preventDefault()}
                onDragEnd={() => setDragging(null)}
                onKeyDown={(e) => onKey(e, id)}
              >
                <span className="wallorder__pic">
                  {pic ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a member's own upload, any host in the avatars bucket
                    <img src={pic} alt="" draggable={false} />
                  ) : (
                    <span className="wallorder__none">No picture</span>
                  )}
                  <span className="wallorder__num">{i + 1}</span>
                </span>
                <span className="wallorder__name">{m.first_name || m.email}</span>
              </li>
            );
          })}
          <li className="wallorder__card wallorder__cta" aria-hidden>
            <span className="wallorder__pic">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local sample image, shown blurred */}
              <img src="/wall/carlos-1.jpg" alt="" draggable={false} />
              <span className="wallorder__cta-text">This could be you.</span>
            </span>
            <span className="wallorder__name">Always last</span>
          </li>
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={pending || !changed} onClick={save}>
            {pending ? "Saving…" : "Save wall order"}
          </Button>
          {changed && (
            <Button variant="secondary" disabled={pending} onClick={() => setOrder(savedIds)}>
              Undo changes
            </Button>
          )}
          {msg && (
            <span className="text-sm" style={{ color: msg.ok ? "var(--text-muted)" : "var(--danger, #dc2626)" }}>
              {msg.text}
            </span>
          )}
        </div>
      </Card>
    </div>
  );
}
