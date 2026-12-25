import { describe, expect, it } from "vitest";
import { CollisionLayer } from "@canvas-physics/core";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import {
  compositeLoungeItems,
  includedLoungeItems,
  LoungeVisualLayer,
  loungeItemChoices,
  loungeItemDefinitions,
  loungeItemForDefinition,
} from "./lounge-items";
import { beachBoardwalkAssets } from "./scene/assets";

describe("development Lounge items", () => {
  const compositeItemIDs = [
    "ball-cannon",
    "boost-pad",
    "bounce-drum",
    "pinwheel",
    "orbit-beacon",
    "breeze-fan",
    "soft-sand-mat",
    "speed-lane",
    "wobble-cone",
    "swing-gate",
    "mini-goal",
  ];

  const prizePropIDs = [
    "duck-pond",
    "hammock",
    "robot-goalie",
    "pinball-bumper",
  ];

  it("keeps the included ball cannon above the scroll fold", () => {
    expect(
      includedLoungeItems.find(({ kind }) => kind === "lounge_prop"),
    ).toMatchObject({
      id: "ball-cannon",
      source: "included",
    });
  });

  it("offers included stamps plus only earned Lounge inventory", () => {
    const choices = loungeItemChoices([
      {
        item: {
          id: "lounge-stamp-lion",
          kind: "lounge_stamp",
          slot: "stamp",
          assetId: "lion",
          label: "Lion stamp",
          catalogVersion: 1,
          rarity: "epic",
          destination: "team_lounge",
        },
        source: "daily_check_in",
        unlockedAt: "2026-08-28T00:00:00Z",
      },
      {
        item: {
          id: "lounge-prop-beach-ball",
          kind: "lounge_prop",
          slot: "prop",
          assetId: "beach-ball",
          label: "Beach ball",
          catalogVersion: 1,
          rarity: "uncommon",
          destination: "team_lounge",
        },
        source: "daily_check_in",
        unlockedAt: "2026-08-28T00:00:00Z",
      },
      {
        item: {
          id: "avatar-head-dog",
          kind: "avatar_part",
          slot: "head",
          assetId: "dog",
          label: "Dog",
          catalogVersion: 1,
          rarity: "common",
          destination: "avatar",
        },
        source: "daily_check_in",
        unlockedAt: "2026-08-28T00:00:00Z",
      },
    ]);

    expect(choices.map(({ id }) => id)).toEqual([
      ...includedLoungeItems.map(({ id }) => id),
      "lion",
      "beach-ball",
    ]);
    expect(
      includedLoungeItems.filter(({ definitionId }) =>
        definitionId.startsWith("zoomigo-prop-starlight-"),
      ),
    ).toMatchObject([
      {
        id: "camp-lantern",
        kind: "lounge_stamp",
        imageSrc: "/team-lounge/items/camp-lantern-v1.png",
      },
      {
        id: "pennant-flag",
        kind: "lounge_stamp",
        imageSrc: "/team-lounge/items/pennant-flag-v1.png",
      },
      {
        id: "water-cooler",
        kind: "lounge_stamp",
        imageSrc: "/team-lounge/items/water-cooler-v1.png",
      },
      {
        id: "training-cone",
        kind: "lounge_stamp",
        imageSrc: "/team-lounge/items/training-cone-v1.png",
      },
    ]);
  });

  it("keeps fun props prize-box gated while exposing owned props", () => {
    expect(includedLoungeItems.map(({ id }) => id)).not.toEqual(
      expect.arrayContaining(prizePropIDs),
    );
    expect(loungeItemChoices([]).map(({ id }) => id)).not.toEqual(
      expect.arrayContaining(prizePropIDs),
    );

    const choices = loungeItemChoices(
      prizePropIDs.map((assetId) => ({
        item: {
          id: `lounge-prop-${assetId}`,
          kind: "lounge_prop" as const,
          slot: "prop",
          assetId,
          label: assetId,
          catalogVersion: 1,
          rarity: "rare" as const,
          destination: "team_lounge" as const,
        },
        source: "daily_check_in" as const,
        unlockedAt: "2026-09-02T12:00:00Z",
      })),
    );

    expect(choices.filter(({ id }) => prizePropIDs.includes(id))).toMatchObject(
      prizePropIDs.map((id) => ({ id, source: "earned", kind: "lounge_prop" })),
    );
  });

  it("ships eight included phrase stamps as bounded transparent vector art", () => {
    const phrases = includedLoungeItems.filter(({ definitionId }) =>
      definitionId.startsWith("zoomigo-stamp-silly-"),
    );

    expect(phrases.map(({ label }) => label)).toEqual([
      "Certified silly goose",
      "Oops! All zoomies",
      "Running on pickles",
      "No thoughts, just goals",
      "Professional cone",
      "Snack attack",
      "Tiny but mighty",
      "Water you doing?",
    ]);
    for (const phrase of phrases) {
      expect(phrase).toMatchObject({
        kind: "lounge_stamp",
        source: "included",
        capabilities: [],
        imageSrc: expect.stringMatching(
          /^\/team-lounge\/stamps\/[a-z-]+-v1\.svg$/u,
        ),
      });
      const art = readFileSync(
        join(process.cwd(), "public", phrase.imageSrc!.replace(/^\//, "")),
        "utf8",
      );
      expect(art).toContain('viewBox="0 0 256 256"');
      expect(art).toContain("<text");
      expect(art).not.toMatch(/<script|(?:href|src)=["'](?:https?:|data:)/iu);
      expect(art).not.toMatch(/<rect[^>]+(?:width="256"|height="256")/iu);
    }
  });

  it("gives every placeable item a durable transparent definition", () => {
    expect(loungeItemDefinitions).toHaveLength(38);
    expect(
      new Set(loungeItemDefinitions.map(({ definitionId }) => definitionId))
        .size,
    ).toBe(38);
    expect(
      loungeItemDefinitions.every(({ persistence }) => persistence?.transform),
    ).toBe(true);
    expect(
      loungeItemDefinitions.find(
        ({ definitionId }) => definitionId === "zoomigo-prop-beach-ball",
      ),
    ).toMatchObject({ behaviorType: "zoomigoLoungeBall" });
    expect(
      loungeItemDefinitions.filter(({ definitionId }) =>
        definitionId.startsWith("zoomigo-prop-starlight-"),
      ),
    ).toHaveLength(4);
    for (const item of includedLoungeItems.filter(({ imageSrc }) => imageSrc)) {
      const asset = statSync(
        join(process.cwd(), "public", item.imageSrc!.replace(/^\//, "")),
      );
      expect(asset.size).toBeLessThanOrEqual(256 * 1024);
    }
    expect(beachBoardwalkAssets.textures).toContainEqual({
      id: "lounge.stamp.transparent",
      sourceId: "lounge-transparent-source",
    });
  });

  it("ships eleven unique included props with two or more compatible effects", () => {
    const props = includedLoungeItems.filter(({ id }) =>
      compositeItemIDs.includes(id),
    );

    expect(props.map(({ id }) => id)).toEqual(compositeItemIDs);
    expect(new Set(props.map(({ definitionId }) => definitionId)).size).toBe(
      11,
    );
    expect(props.every(({ kind }) => kind === "lounge_prop")).toBe(true);
    for (const prop of props) {
      if (prop.id === "mini-goal") {
        expect(prop.model).toBe("mini-goal");
        expect(prop.imageSrc).toBeUndefined();
      } else {
        expect(prop.imageSrc).toContain("-v1.");
      }
    }

    const combinations = props.map((prop) => {
      const definition = loungeItemDefinitions.find(
        ({ definitionId }) => definitionId === prop.definitionId,
      );
      expect(definition).toMatchObject({
        behaviorType: "zoomigoLoungeComposite",
      });
      const effects = (definition?.defaultConfig as { effects?: unknown[] })
        ?.effects;
      expect(effects?.length).toBeGreaterThanOrEqual(2);
      expect(definition?.colliders.length).toBeGreaterThan(0);
      return JSON.stringify(effects);
    });
    expect(new Set(combinations).size).toBe(11);

    const goal = loungeItemDefinitions.find(
      ({ definitionId }) => definitionId === "zoomigo-prop-play-mini-goal",
    );
    expect(goal).toMatchObject({
      version: 5,
      colliders: expect.arrayContaining([
        expect.objectContaining({
          id: "mouth",
          shape: { type: "rect", width: 11, height: 2 },
          offset: { x: 0, y: -2.5 },
        }),
      ]),
      defaultConfig: {
        effects: expect.arrayContaining([
          expect.objectContaining({
            kind: "goal",
            holdSeconds: 0.4,
            ejectOffset: { x: 0, y: 8 },
            ejectSpeed: 18,
          }),
        ]),
      },
    });

    const cannon = loungeItemDefinitions.find(
      ({ definitionId }) => definitionId === "zoomigo-prop-play-ball-cannon",
    );
    expect(cannon).toMatchObject({
      version: 2,
      defaultConfig: {
        effects: expect.arrayContaining([
          expect.objectContaining({
            kind: "cannon",
            acceptedDefinitionIds: ["beach-ball", "zoomigo-prop-beach-ball"],
            exitOffset: { x: 10, y: 0 },
            speed: 50,
            dwellSeconds: 0.8,
          }),
        ]),
      },
    });
    expect(
      cannon?.colliders.find(({ id }) => id === "front-stop"),
    ).toMatchObject({
      role: "itemSolid",
      shape: { type: "rect", width: 2, height: 8 },
      offset: { x: 4, y: 0 },
      collisionMask: 12,
    });
  });

  it("defines the four earned props with distinctive bounded mechanics", () => {
    expect(
      compositeLoungeItems
        .filter(({ source }) => source === "earned")
        .map(({ id }) => id),
    ).toEqual(prizePropIDs);

    const definition = (id: string) =>
      loungeItemDefinitions.find(
        ({ definitionId }) => definitionId === `zoomigo-prop-play-${id}`,
      );
    expect(definition("duck-pond")).toMatchObject({
      visual: { zIndex: LoungeVisualLayer.GROUND_EFFECT },
      defaultConfig: {
        effects: expect.arrayContaining([
          expect.objectContaining({ kind: "flock", radius: 13 }),
          expect.objectContaining({
            kind: "dampen",
            linearFactor: 0.995,
            minimumSpeed: 0,
          }),
        ]),
      },
    });
    expect(
      compositeLoungeItems.find(({ id }) => id === "duck-pond"),
    ).toMatchObject({
      maxScale: 2.4,
      artOffset: { xPercent: 0, yPercent: 2.2 },
    });
    expect(definition("hammock")).toMatchObject({
      defaultConfig: {
        effects: [
          expect.objectContaining({
            kind: "rest",
            sensorId: "bed",
            engageMaxSpeed: 6,
          }),
        ],
      },
    });
    expect(
      compositeLoungeItems.find(({ id }) => id === "hammock"),
    ).toMatchObject({ defaultScale: 1.4, maxScale: 2.4 });
    expect(
      compositeLoungeItems.find(({ id }) => id === "robot-goalie"),
    ).not.toHaveProperty("artOffset.xPercent");
    expect(definition("robot-goalie")).toMatchObject({
      defaultConfig: {
        effects: expect.arrayContaining([
          expect.objectContaining({
            kind: "goalie",
            acceptedDefinitionIds: ["beach-ball", "zoomigo-prop-beach-ball"],
            travel: 8,
          }),
        ]),
      },
    });
    expect(definition("pinball-bumper")).toMatchObject({
      defaultConfig: {
        effects: expect.arrayContaining([
          expect.objectContaining({
            kind: "bounce",
            impulse: 56,
            directionRadians: -Math.PI / 2,
          }),
        ]),
      },
    });
    expect(56).toBeGreaterThan(48);
  });

  it("makes directional pads self-explanatory and keeps the speed lane additive", () => {
    const choice = (id: string) =>
      compositeLoungeItems.find((candidate) => candidate.id === id);
    const definition = (id: string) =>
      loungeItemDefinitions.find(
        ({ definitionId }) => definitionId === `zoomigo-prop-play-${id}`,
      );

    expect(choice("boost-pad")).toMatchObject({ label: "Launch pad" });
    expect(choice("speed-lane")).toMatchObject({
      label: "Ball speed lane",
      maxScale: 2.1,
    });
    expect(definition("speed-lane")?.defaultConfig).toEqual({
      effects: [
        {
          kind: "dampen",
          sensorId: "lane",
          linearFactor: 1,
          angularFactor: 0.82,
          minimumSpeed: 0,
          acceptedDefinitionIds: [
            "lounge-ball",
            "beach-ball",
            "zoomigo-prop-beach-ball",
          ],
        },
        {
          kind: "accelerate",
          sensorId: "lane",
          impulsePerSecond: 90,
          acceptedDefinitionIds: [
            "lounge-ball",
            "beach-ball",
            "zoomigo-prop-beach-ball",
          ],
        },
      ],
    });
  });

  it("keeps wobble-cone avatars non-blocking while contacts nudge and animate it", () => {
    const definition = loungeItemDefinitions.find(
      ({ definitionId }) => definitionId === "zoomigo-prop-play-wobble-cone",
    );

    expect(definition).toMatchObject({
      version: 4,
      defaultConfig: {
        effects: [
          expect.objectContaining({
            kind: "bounce",
            acceptedDefinitionIds: ["beach-ball", "zoomigo-prop-beach-ball"],
          }),
          expect.objectContaining({
            kind: "wobble",
            nudgeImpulse: 0.9,
          }),
        ],
      },
    });
    const solid = definition?.colliders.find(({ id }) => id === "solid");
    expect((solid?.collisionMask ?? 0) & CollisionLayer.AVATAR_BODY).toBe(0);
  });

  it("binds every configured sensor effect to a real bounded collider", () => {
    const definitions = loungeItemDefinitions.filter(({ definitionId }) =>
      definitionId.startsWith("zoomigo-prop-play-"),
    );

    expect(definitions).toHaveLength(15);
    for (const definition of definitions) {
      const colliderIDs = new Set(definition.colliders.map(({ id }) => id));
      const config = definition.defaultConfig as {
        effects: { kind: string; sensorId?: string }[];
      };
      for (const effect of config.effects) {
        if (effect.sensorId)
          expect(colliderIDs.has(effect.sensorId)).toBe(true);
      }

      for (const collider of definition.colliders) {
        if (collider.role === "itemSolid") {
          const offset = collider.offset ?? { x: 0, y: 0 };
          const halfWidth =
            collider.shape.type === "circle"
              ? collider.shape.radius
              : collider.shape.type === "rect"
                ? collider.shape.width / 2
                : 0;
          const halfHeight =
            collider.shape.type === "circle"
              ? collider.shape.radius
              : collider.shape.type === "rect"
                ? collider.shape.height / 2
                : 0;
          expect(Math.abs(offset.x) + halfWidth).toBeLessThanOrEqual(
            definition.visual.size.width / 2,
          );
          expect(Math.abs(offset.y) + halfHeight).toBeLessThanOrEqual(
            definition.visual.size.height / 2,
          );
        } else {
          const diameter =
            collider.shape.type === "circle"
              ? collider.shape.radius * 2
              : collider.shape.type === "rect"
                ? Math.max(collider.shape.width, collider.shape.height)
                : 0;
          expect(diameter).toBeGreaterThan(0);
          expect(diameter).toBeLessThanOrEqual(20);
        }
      }
    }
  });

  it("keeps avatars non-blocking while ball solids still meet physical props", () => {
    const solids = loungeItemDefinitions.flatMap((definition) =>
      definition.colliders.filter(({ role }) => role === "itemSolid"),
    );

    expect(solids.length).toBeGreaterThan(0);
    for (const solid of solids) {
      expect((solid.collisionMask ?? 0) & CollisionLayer.AVATAR_BODY).toBe(0);
      expect((solid.collisionMask ?? 0) & CollisionLayer.ITEM_SOLID).toBe(
        CollisionLayer.ITEM_SOLID,
      );
    }
  });

  it("uses semantic draw bands so moving balls stay above props and below avatars", () => {
    const compositeDefinitions = loungeItemDefinitions.filter(
      ({ definitionId }) => definitionId.startsWith("zoomigo-prop-play-"),
    );
    const groundIDs = new Set([
      "zoomigo-prop-play-boost-pad",
      "zoomigo-prop-play-soft-sand-mat",
      "zoomigo-prop-play-speed-lane",
      "zoomigo-prop-play-duck-pond",
    ]);

    expect(LoungeVisualLayer).toEqual({
      BENCH_AVATAR: 2,
      DECAL: 4,
      GROUND_EFFECT: 6,
      PROP: 10,
      BALL: 20,
      AVATAR: 30,
    });
    expect(LoungeVisualLayer.DECAL).toBeLessThan(
      LoungeVisualLayer.GROUND_EFFECT,
    );
    expect(LoungeVisualLayer.BENCH_AVATAR).toBeLessThan(
      LoungeVisualLayer.DECAL,
    );
    expect(LoungeVisualLayer.GROUND_EFFECT).toBeLessThan(
      LoungeVisualLayer.PROP,
    );
    expect(LoungeVisualLayer.PROP).toBeLessThan(LoungeVisualLayer.BALL);
    expect(LoungeVisualLayer.BALL).toBeLessThan(LoungeVisualLayer.AVATAR);
    for (const definition of loungeItemDefinitions) {
      const choice = loungeItemForDefinition(definition.definitionId);
      if (choice?.kind === "lounge_stamp") {
        expect(definition.visual.zIndex).toBe(LoungeVisualLayer.DECAL);
      } else {
        expect(definition.visual.zIndex).toBeGreaterThan(
          LoungeVisualLayer.DECAL,
        );
      }
    }
    for (const definition of compositeDefinitions) {
      expect(definition.visual.zIndex).toBe(
        groundIDs.has(definition.definitionId)
          ? LoungeVisualLayer.GROUND_EFFECT
          : LoungeVisualLayer.PROP,
      );
    }
    expect(
      loungeItemDefinitions.find(
        ({ definitionId }) => definitionId === "zoomigo-prop-beach-ball",
      )?.visual.zIndex,
    ).toBe(LoungeVisualLayer.BALL);
  });

  it("stores every generated PNG sprite as bounded RGBA art", () => {
    for (const item of compositeLoungeItems.filter(
      ({ definitionId, imageSrc }) =>
        definitionId.startsWith("zoomigo-prop-play-") &&
        imageSrc?.endsWith(".png"),
    )) {
      const bytes = readFileSync(
        join(process.cwd(), "public", item.imageSrc!.replace(/^\//, "")),
      );
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      expect(width).toBeLessThanOrEqual(
        item.imageSrc!.includes("-sprite-") ? 1024 : 384,
      );
      expect(height).toBeLessThanOrEqual(384);
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(96);
      expect(bytes[25]).toBe(6);
    }
  });

  it("ships the cannon as bounded vector art with no embedded external resources", () => {
    const cannon = includedLoungeItems.find(({ id }) => id === "ball-cannon");
    expect(cannon?.imageSrc).toBe("/team-lounge/items/ball-cannon-v1.svg");
    const art = readFileSync(
      join(process.cwd(), "public", cannon!.imageSrc!.replace(/^\//, "")),
      "utf8",
    );
    expect(art).toContain('viewBox="0 0 192 112"');
    expect(art).not.toMatch(/<script|(?:href|src)=["'](?:https?:|data:)/iu);
  });

  it("keeps stamps decorative and requires every item to declare engine capabilities", () => {
    for (const definition of loungeItemDefinitions) {
      const choice = loungeItemForDefinition(definition.definitionId);
      expect(choice).toBeDefined();
      if (choice?.kind === "lounge_stamp") {
        expect(choice.capabilities).toEqual([]);
        expect(definition.body).toBeUndefined();
        expect(definition.colliders).toEqual([]);
        expect(definition.behaviorType).toBeUndefined();
      } else {
        expect(choice?.capabilities.length).toBeGreaterThan(0);
        expect(
          Boolean(
            definition.body ||
              definition.colliders.length ||
              definition.behaviorType,
          ),
        ).toBe(true);
      }
    }
  });
});
