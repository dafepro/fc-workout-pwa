"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";

import type { TeamLoungeItemTransform } from "./lounge-gateway";
import { copy } from "../content/copy";
import {
  clampLoungeItemScale,
  loungeItemCenterStyle,
  nextLoungeItemRotation,
} from "./lounge-editor-geometry";
import type { LoungeItemChoice } from "./lounge-items";
import { LoungeItemArt } from "./LoungeItemArt";
import { BallWake, type BallMotion } from "./scene/FootballArt";

export interface LoungeEditableItem {
  entityID: string;
  label: string;
  glyph: string;
  imageSrc?: string;
  model?: LoungeItemChoice["model"];
  kind: LoungeItemChoice["kind"];
  editable: boolean;
  owner: "current" | "teammate" | "system";
  itemRevision: number;
  goalScore?: number;
  keeperLean?: number;
  ballMotion?: BallMotion;
  duckFlock?: Readonly<{ heading: number; intensity: number }>;
  hammockOccupied?: boolean;
  hammockOccupantID?: string;
  bumperSequence?: number;
  wobbleSequence?: number;
  maxScale?: number;
  artOffset?: Readonly<{ xPercent: number; yPercent: number }>;
  visualLayer: number;
  visualSize?: Readonly<{ width: number; height: number }>;
  screen: Readonly<{ x: number; y: number }>;
  transform: TeamLoungeItemTransform;
}

interface DragState {
  item: LoungeEditableItem;
  pointerID: number;
  start: { x: number; y: number };
  current: { x: number; y: number };
  moved: boolean;
  overTrash: boolean;
}

interface TapState {
  entityID: string;
  pointerID: number;
  start: { x: number; y: number };
  moved: boolean;
}

export function LoungeItemEditor({
  items,
  paintArtwork = true,
  activeCannonEntityIDs,
  selectedEntityID,
  pending,
  dragging,
  trashTargetRef,
  onSelect,
  onMove,
  onRotate,
  onScale,
  onDelete,
  onFinish,
  onDragStateChange,
}: {
  items: readonly LoungeEditableItem[];
  paintArtwork?: boolean;
  activeCannonEntityIDs?: ReadonlySet<string>;
  selectedEntityID: string | null;
  pending: boolean;
  dragging: { entityID: string; overTrash: boolean } | null;
  trashTargetRef?: RefObject<HTMLElement | null>;
  onSelect(item: LoungeEditableItem): void;
  onMove(
    item: LoungeEditableItem,
    screen: Readonly<{ x: number; y: number }>,
  ): void;
  onRotate(item: LoungeEditableItem, rotation: number): void;
  onScale(item: LoungeEditableItem, scale: number): void;
  onDelete(item: LoungeEditableItem): void;
  onFinish(): void;
  onDragStateChange(
    state: { entityID: string; overTrash: boolean } | null,
  ): void;
}) {
  const dragRef = useRef<DragState | null>(null);
  const tapRef = useRef<TapState | null>(null);
  const suppressedClickRef = useRef<string | null>(null);
  const [preview, setPreview] = useState<DragState | null>(null);
  const selected = items.find(({ entityID }) => entityID === selectedEntityID);
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  const selectedScreen = selected
    ? preview?.item.entityID === selected.entityID
      ? {
          x: selected.screen.x + preview.current.x - preview.start.x,
          y: selected.screen.y + preview.current.y - preview.start.y,
        }
      : selected.screen
    : undefined;

  useEffect(() => {
    const overTrash = (event: PointerEvent) => {
      const target = trashTargetRef?.current;
      if (!target) return false;
      const bounds = target.getBoundingClientRect();
      return (
        event.clientX >= bounds.left &&
        event.clientX <= bounds.right &&
        event.clientY >= bounds.top &&
        event.clientY <= bounds.bottom
      );
    };
    const move = (event: PointerEvent) => {
      const tap = tapRef.current;
      if (tap?.pointerID === event.pointerId) {
        tap.moved ||=
          Math.hypot(
            event.clientX - tap.start.x,
            event.clientY - tap.start.y,
          ) >= 3;
      }
      const active = dragRef.current;
      if (!active || active.pointerID !== event.pointerId) return;
      active.current = { x: event.clientX, y: event.clientY };
      active.moved ||=
        Math.hypot(
          event.clientX - active.start.x,
          event.clientY - active.start.y,
        ) >= 3;
      active.overTrash = overTrash(event);
      setPreview({ ...active });
      onDragStateChange({
        entityID: active.item.entityID,
        overTrash: active.overTrash,
      });
    };
    const finish = (event: PointerEvent) => {
      const tap = tapRef.current;
      if (tap?.pointerID === event.pointerId) {
        if (tap.moved || event.type === "pointercancel") {
          suppressedClickRef.current = tap.entityID;
        }
        tapRef.current = null;
      }
      const active = dragRef.current;
      if (!active || active.pointerID !== event.pointerId) return;
      active.current = { x: event.clientX, y: event.clientY };
      const droppingOnTrash = overTrash(event);
      dragRef.current = null;
      setPreview(null);
      onDragStateChange(null);
      if (event.type === "pointercancel" || !active.moved) return;
      if (droppingOnTrash) {
        onDelete(active.item);
      } else {
        onMove(active.item, {
          x: active.item.screen.x + active.current.x - active.start.x,
          y: active.item.screen.y + active.current.y - active.start.y,
        });
      }
    };
    document.addEventListener("pointermove", move, true);
    document.addEventListener("pointerup", finish, true);
    document.addEventListener("pointercancel", finish, true);
    return () => {
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerup", finish, true);
      document.removeEventListener("pointercancel", finish, true);
    };
  }, [onDelete, onDragStateChange, onMove, trashTargetRef]);

  return (
    <div className="team-lounge__item-overlays" aria-live="polite">
      {items.map((item) => {
        const active =
          preview?.item.entityID === item.entityID ? preview : null;
        const screen = active
          ? {
              x: item.screen.x + active.current.x - active.start.x,
              y: item.screen.y + active.current.y - active.start.y,
            }
          : item.screen;
        const selectedItem = item.entityID === selectedEntityID;
        const category = item.kind === "lounge_prop" ? "item" : "stamp";
        const goalScore =
          item.goalScore === undefined
            ? undefined
            : copy.teamLounge.goalScore(item.goalScore);
        const ball = selectedItem ? undefined : item.ballMotion;
        const rotation = ball?.spin ?? item.transform.rotation;
        const style = {
          ...loungeItemCenterStyle(screen),
          transform: `translate3d(var(--lounge-item-center-x), var(--lounge-item-center-y), 0) translate(-50%, -50%) rotate(${rotation}rad) scale(${item.transform.scale})`,
          zIndex: item.visualLayer,
          ...(item.visualSize
            ? {
                "--lounge-item-art-width": `${item.visualSize.width}px`,
                "--lounge-item-art-height": `${item.visualSize.height}px`,
              }
            : undefined),
        } as CSSProperties;
        const label = item.editable
          ? `${item.label} ${category}, yours; ${selectedItem ? "drag to move" : "tap to edit"}`
          : item.owner === "system"
            ? `${item.label} ${category}`
            : item.owner === "current"
              ? `${item.label} ${category}, yours; locked from an earlier day`
              : `${item.label} ${category} placed by a teammate`;
        const accessibleLabel = goalScore
          ? `${label}; score ${goalScore}`
          : label;
        const content = (
          <>
            {paintArtwork && ball ? <BallWake {...ball} /> : null}
            {paintArtwork || item.kind === "lounge_stamp" ? (
              <LoungeItemArt item={item} decorative playBehaviorAnimation />
            ) : null}
            {goalScore ? (
              <span
                className="team-lounge__goal-counter"
                aria-hidden="true"
                style={
                  {
                    "--goal-counter-rotation": `${-item.transform.rotation}rad`,
                  } as CSSProperties
                }
              >
                {goalScore}
              </span>
            ) : null}
          </>
        );
        return item.editable ? (
          <button
            key={item.entityID}
            type="button"
            className={`team-lounge__placed-item team-lounge__placed-item--${category} team-lounge__placed-item--editable${selectedItem ? " team-lounge__placed-item--selected" : ""}`}
            style={style}
            aria-label={accessibleLabel}
            aria-pressed={selectedItem}
            aria-busy={(selectedItem && pending) || undefined}
            data-cannon-fuse={
              activeCannonEntityIDs?.has(item.entityID) || undefined
            }
            data-lounge-visual-layer={item.visualLayer}
            onClick={(event) => {
              event.stopPropagation();
              if (suppressedClickRef.current === item.entityID) {
                suppressedClickRef.current = null;
                return;
              }
              onSelect(item);
            }}
            onPointerDown={(event) => {
              if (!selectedItem) {
                if (suppressedClickRef.current === item.entityID) {
                  suppressedClickRef.current = null;
                }
                tapRef.current = {
                  entityID: item.entityID,
                  pointerID: event.pointerId,
                  start: { x: event.clientX, y: event.clientY },
                  moved: false,
                };
                return;
              }
              event.preventDefault();
              event.stopPropagation();
              const next: DragState = {
                item,
                pointerID: event.pointerId,
                start: { x: event.clientX, y: event.clientY },
                current: { x: event.clientX, y: event.clientY },
                moved: false,
                overTrash: false,
              };
              dragRef.current = next;
              setPreview(next);
              onDragStateChange({ entityID: item.entityID, overTrash: false });
            }}
          >
            {content}
          </button>
        ) : (
          <span
            key={item.entityID}
            className={`team-lounge__placed-item team-lounge__placed-item--${category}`}
            style={style}
            role="img"
            aria-label={accessibleLabel}
            data-cannon-fuse={
              activeCannonEntityIDs?.has(item.entityID) || undefined
            }
            data-lounge-visual-layer={item.visualLayer}
          >
            {content}
          </span>
        );
      })}
      {selected && selectedScreen ? (
        <div
          className="team-lounge__item-editor"
          role="group"
          aria-label={`Edit selected ${selected.kind === "lounge_prop" ? "item" : "stamp"}`}
          data-layout="radial"
          data-syncing={pending || undefined}
          aria-busy={pending || undefined}
          data-dragging={dragging?.entityID === selected.entityID || undefined}
          data-canvas-pointer-ignore="true"
          style={
            {
              ...loungeItemCenterStyle(selectedScreen),
              "--editor-x": `${selectedScreen.x}px`,
              "--editor-y": `${selectedScreen.y}px`,
            } as CSSProperties
          }
        >
          <span className="team-lounge__item-editor-ring" aria-hidden="true" />
          <div
            role="group"
            aria-label={`${titleCase(selected.kind === "lounge_prop" ? "item" : "stamp")} size`}
          >
            <RepeatingEditorControl
              className="team-lounge__item-editor-control team-lounge__item-editor-control--smaller"
              aria-label={`Make ${selected.kind === "lounge_prop" ? "item" : "stamp"} smaller`}
              disabled={selected.transform.scale <= 0.7501}
              onStep={() => {
                const current = selectedRef.current;
                if (!current) return;
                const scale = clampLoungeItemScale(
                  current.transform.scale - 0.1,
                  current.maxScale,
                );
                if (scale === current.transform.scale) return;
                const next = {
                  ...current,
                  transform: { ...current.transform, scale },
                };
                selectedRef.current = next;
                onScale(current, scale);
              }}
            >
              −
            </RepeatingEditorControl>
            <RepeatingEditorControl
              className="team-lounge__item-editor-control team-lounge__item-editor-control--larger"
              aria-label={`Make ${selected.kind === "lounge_prop" ? "item" : "stamp"} larger`}
              disabled={
                selected.transform.scale >= (selected.maxScale ?? 1.4) - 0.0001
              }
              onStep={() => {
                const current = selectedRef.current;
                if (!current) return;
                const scale = clampLoungeItemScale(
                  current.transform.scale + 0.1,
                  current.maxScale,
                );
                if (scale === current.transform.scale) return;
                const next = {
                  ...current,
                  transform: { ...current.transform, scale },
                };
                selectedRef.current = next;
                onScale(current, scale);
              }}
            >
              +
            </RepeatingEditorControl>
          </div>
          <RepeatingEditorControl
            className="team-lounge__item-editor-control team-lounge__item-editor-control--rotate-left"
            aria-label={`Rotate ${selected.kind === "lounge_prop" ? "item" : "stamp"} left 15 degrees`}
            onStep={() => {
              const current = selectedRef.current;
              if (!current) return;
              const rotation = nextLoungeItemRotation(
                current.transform.rotation,
                -1,
              );
              const next = {
                ...current,
                transform: { ...current.transform, rotation },
              };
              selectedRef.current = next;
              onRotate(current, rotation);
            }}
          >
            ↺
          </RepeatingEditorControl>
          <RepeatingEditorControl
            className="team-lounge__item-editor-control team-lounge__item-editor-control--rotate-right"
            aria-label={`Rotate ${selected.kind === "lounge_prop" ? "item" : "stamp"} right 15 degrees`}
            onStep={() => {
              const current = selectedRef.current;
              if (!current) return;
              const rotation = nextLoungeItemRotation(
                current.transform.rotation,
                1,
              );
              const next = {
                ...current,
                transform: { ...current.transform, rotation },
              };
              selectedRef.current = next;
              onRotate(current, rotation);
            }}
          >
            ↻
          </RepeatingEditorControl>
          <button
            type="button"
            className="team-lounge__item-editor-control team-lounge__item-editor-control--finish"
            aria-label="Finish editing"
            onClick={onFinish}
          >
            ✓
          </button>
        </div>
      ) : null}
    </div>
  );
}

function RepeatingEditorControl({
  className,
  "aria-label": ariaLabel,
  disabled = false,
  onStep,
  children,
}: {
  className: string;
  "aria-label": string;
  disabled?: boolean;
  onStep(): void;
  children: ReactNode;
}) {
  const delayRef = useRef<number | undefined>(undefined);
  const repeatRef = useRef<number | undefined>(undefined);
  const stop = () => {
    window.clearTimeout(delayRef.current);
    window.clearInterval(repeatRef.current);
    delayRef.current = undefined;
    repeatRef.current = undefined;
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (!disabled) return;
    window.clearTimeout(delayRef.current);
    window.clearInterval(repeatRef.current);
    delayRef.current = undefined;
    repeatRef.current = undefined;
  }, [disabled]);

  const start = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (disabled || (event.pointerType === "mouse" && event.button !== 0)) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    stop();
    onStep();
    delayRef.current = window.setTimeout(() => {
      onStep();
      repeatRef.current = window.setInterval(onStep, 70);
    }, 160);
  };

  return (
    <button
      type="button"
      className={className}
      aria-label={ariaLabel}
      disabled={disabled}
      data-repeat-control="true"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onLostPointerCapture={stop}
      onClick={(event) => {
        if (event.detail === 0) onStep();
      }}
    >
      {children}
    </button>
  );
}

function titleCase(value: string): string {
  return `${value.slice(0, 1).toUpperCase()}${value.slice(1)}`;
}
