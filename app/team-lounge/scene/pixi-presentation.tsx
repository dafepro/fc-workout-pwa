import type {
  AssetManifest,
  EntityVisualProjector,
  RenderEntity,
} from "@canvas-physics/client";
import type { ItemDefinition } from "@canvas-physics/core";
import { loungeItemForDefinition } from "../lounge-items";

interface LoungePixiPresentation {
  assets: AssetManifest;
  definitions: ItemDefinition[];
  projectEntityVisual: EntityVisualProjector;
  takeFootballFrame(): ReadonlyMap<string, Readonly<RenderEntity>>;
}

export function createLoungePixiPresentation({
  assets,
  definitions,
}: {
  assets: AssetManifest;
  definitions: readonly ItemDefinition[];
}): LoungePixiPresentation {
  const football = new Set<string>();
  let pending = new Map<string, Readonly<RenderEntity>>();
  let displayed = new Map<string, Readonly<RenderEntity>>();

  const presentedDefinitions = definitions.map((definition) => {
    const item = loungeItemForDefinition(definition.definitionId);
    if (!item) return definition;
    if (item.model || definition.behaviorType === "zoomigoLoungeBall")
      football.add(definition.definitionId);
    return {
      ...definition,
      visual: {
        ...definition.visual,
        spriteId: "lounge.stamp.transparent",
      },
    };
  });

  return {
    assets: {
      ...assets,
      id: `${assets.id}-pixi-presentation`,
      revision: `${assets.revision}-pixi-v1`,
    },
    definitions: presentedDefinitions,
    // Pixi samples the interpolated guest simulation just before publishing
    // overlays, whose public projection omits velocity and behavior state.
    projectEntityVisual(entity) {
      if (football.has(entity.definitionId)) pending.set(entity.id, entity);
      return undefined;
    },
    takeFootballFrame() {
      [displayed, pending] = [pending, displayed];
      pending.clear();
      return displayed;
    },
  };
}
