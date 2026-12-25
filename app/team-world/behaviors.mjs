import { cannonBehavior, switchBehavior } from "zmap";
import { soccerBehavior } from "./soccer.mjs";
import { passingBehavior } from "./passing.mjs";

export const worldBehaviors = [
  cannonBehavior,
  switchBehavior,
  soccerBehavior,
  passingBehavior,
];
