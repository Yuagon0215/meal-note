"use client";

import { useId, useRef, type PointerEvent, type ReactNode } from "react";
import { useFoodOrganization } from "@/components/food-organization-provider";
import { catalogOperations, foodSwipeDirection, organizationOperations, type CatalogState } from "@/lib/food-organization";

export function FoodSwipeRow({ id, name, state, own, enabled = true, children }: {
  id: string; name: string; state: CatalogState; own: boolean; enabled?: boolean; children: ReactNode;
}) {
  const organization = useFoodOrganization();
  const menuId = useId();
  const start = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const suppressClick = useRef(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const operations = organizationOperations(state, own);
  if (!organization || !enabled || !operations.length) return children;
  const { openMenu, setOpenMenu, pending, request } = organization;
  const open = openMenu === menuId;

  function track(event: PointerEvent) {
    suppressClick.current = false;
    if (!open) setOpenMenu(null);
    if (event.isPrimary && (event.pointerType === "touch" || event.pointerType === "pen") && event.clientX > 18) {
      start.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    }
  }

  function finish(event: PointerEvent) {
    if (start.current?.pointerId !== event.pointerId) return;
    const direction = foodSwipeDirection(event.clientX - start.current.x, event.clientY - start.current.y);
    start.current = null;
    if (!direction) return;
    suppressClick.current = true;
    setOpenMenu(direction === "left" ? menuId : null);
  }

  return <div className="food-swipe" data-swipe-open={open} data-swipe-count={operations.length}
    onKeyDown={event => {
      if (event.key === "Escape" && open) {
        setOpenMenu(null);
        menuButton.current?.focus();
      }
    }}>
    <div className="food-swipe-content" onPointerDown={track} onPointerUp={finish}
      onPointerCancel={() => { start.current = null; }} onClickCapture={event => {
        if (suppressClick.current) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        } else if (!open) {
          setOpenMenu(null);
        }
      }}>
      <div className="food-swipe-body">{children}</div>
      <button ref={menuButton} className="food-swipe-menu" type="button" aria-label={`${name}の操作`}
        aria-expanded={open} aria-controls={open ? menuId : undefined}
        onClick={() => setOpenMenu(open ? null : menuId)}>…</button>
    </div>
    {open && <div id={menuId} className="food-swipe-actions" aria-label={`${name}の操作一覧`}>
      {operations.map(operation => <button type="button" key={operation} data-food-operation={operation}
        aria-label={`${name}を${catalogOperations[operation]}`} disabled={pending}
        onClick={() => request({ id, name, operation })}>
        {operation === "trash" ? "ゴミ箱" : catalogOperations[operation]}
      </button>)}
    </div>}
  </div>;
}

export function FoodConfirmationSettings() {
  const organization = useFoodOrganization();
  if (!organization) return null;
  return <details className="food-confirmation-settings">
    <summary>確認の設定</summary>
    {(["hide", "trash"] as const).map(operation => <div key={operation}>
      <span>{operation === "hide" ? "非表示" : "ゴミ箱へ移動"}の確認</span>
      {organization.preferences[operation]
        ? <button type="button" className="small-button" disabled={organization.pending}
          onClick={() => organization.reset(operation)}>{operation === "hide" ? "非表示" : "ゴミ箱移動"}の確認を表示する</button>
        : <span className="muted">表示する</span>}
    </div>)}
  </details>;
}
