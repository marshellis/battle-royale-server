// Who is joining: the game pass (../../kit/pass, master copy in marshellis/room-kit), plus a name for the players without one.
import { identify as identifyPass, Who } from "../../kit/pass";

export const ROOM = "battle-royale"; // the room name the game asks the site for a pass with

export interface Identity { displayName: string; who: Who }

// null = refuse (GAME_PASS_REQUIRED=1 and no valid pass). A name the browser typed is never used: guests are "Guest-1234".
export function identify(options: { pass?: unknown } | undefined, env: NodeJS.ProcessEnv = process.env, nowSec?: number): Identity | null {
  const who = identifyPass(options?.pass, env, nowSec, { room: ROOM });
  if (!who) return null;
  return { displayName: who.verified ? who.name : `Guest-${Math.floor(1000 + Math.random() * 9000)}`, who };
}
