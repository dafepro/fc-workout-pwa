import type { OverlayProjectionSnapshot } from "@canvas-physics/client";
import type { Player } from "../domain/types";

interface LoungePresenceParticipant {
  readonly userId: string;
  readonly avatarEntityId: string;
  readonly status: "active" | "inactive" | "disconnected";
}

interface LoungeAvatarProjection {
  readonly entityId: string;
  readonly screen: Readonly<{ x: number; y: number }>;
  readonly inViewport: boolean;
}

export interface LoungeAvatarOverlay {
  player: Player;
  position: Readonly<{ x: number; y: number }>;
  current: boolean;
  state: "current" | "active" | "bench";
}

export function createLoungeAvatarProjection(localID: string, deltaHz: number) {
  const correctionWindowMs = 2_000 / deltaHz;
  let last:
    | {
        screen: LoungeAvatarProjection["screen"];
        viewport: OverlayProjectionSnapshot["viewport"];
        movedAtMs: number;
        dx: number;
        dy: number;
      }
    | undefined;

  return ({ entities, sampledAtMs, viewport }: OverlayProjectionSnapshot) => {
    const index = entities.findIndex(({ entityId }) => entityId === localID);
    const local = entities[index];
    if (!local?.inViewport) {
      last = undefined;
      return entities;
    }
    const { screen } = local;
    if (
      !last ||
      last.viewport.scale !== viewport.scale ||
      last.viewport.offsetX !== viewport.offsetX ||
      last.viewport.offsetY !== viewport.offsetY
    ) {
      last = { screen, viewport, movedAtMs: sampledAtMs, dx: 0, dy: 0 };
      return entities;
    }
    const dx = screen.x - last.screen.x;
    const dy = screen.y - last.screen.y;
    if (dx === 0 && dy === 0) return entities;
    // A late acknowledgement can briefly pull a still-held drag backwards.
    if (
      sampledAtMs - last.movedAtMs < correctionWindowMs &&
      dx * last.dx + dy * last.dy < 0 &&
      Math.hypot(dx, dy) < 0.5
    ) {
      const adjusted = entities.slice();
      adjusted[index] = { ...local, screen: last.screen };
      return adjusted;
    }
    last = { screen, viewport, movedAtMs: sampledAtMs, dx, dy };
    return entities;
  };
}

export function resolveLoungeAvatarOverlays({
  currentPlayer,
  roster,
  participants,
  projections,
  benchProjections = [],
}: {
  currentPlayer: Player;
  roster: readonly Player[];
  participants: readonly LoungePresenceParticipant[];
  projections: readonly LoungeAvatarProjection[];
  benchProjections?: readonly Pick<
    LoungeAvatarProjection,
    "screen" | "inViewport"
  >[];
}): LoungeAvatarOverlay[] {
  const projectionByEntity = new Map(
    projections.map((projection) => [projection.entityId, projection]),
  );
  const currentProjection = projectionByEntity.get(
    `avatar:${currentPlayer.id}`,
  );
  const overlays: LoungeAvatarOverlay[] = [];

  if (currentProjection?.inViewport) {
    overlays.push({
      player: currentPlayer,
      position: currentProjection.screen,
      current: true,
      state: "current",
    });
  }

  const activePlayerIDs = new Set<string>();
  for (const participant of participants) {
    if (
      participant.userId === currentPlayer.id ||
      participant.status !== "active"
    ) {
      continue;
    }
    const player = roster.find(({ id }) => id === participant.userId);
    const projection = projectionByEntity.get(participant.avatarEntityId);
    if (!player || !projection?.inViewport) continue;
    activePlayerIDs.add(player.id);
    overlays.push({
      player,
      position: projection.screen,
      current: false,
      state: "active",
    });
  }

  const benchPlayers = roster.filter(
    (player) =>
      player.id !== currentPlayer.id &&
      !activePlayerIDs.has(player.id) &&
      completedWork(player),
  );
  benchPlayers.forEach((player, index) => {
    const projection = benchProjections[index];
    if (!projection?.inViewport) return;
    overlays.push({
      player,
      position: projection.screen,
      current: false,
      state: "bench",
    });
  });

  return overlays;
}

function completedWork(player: Player): boolean {
  const progress = player as Player & {
    goalStatus?: "completed" | "one_away" | "keep_going";
    challengeCompleted?: boolean;
  };
  return (
    progress.goalStatus === "completed" || progress.challengeCompleted === true
  );
}
