import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import { verifyPass } from "../../kit/pass";
import { identify } from "../auth/pass";

const sign = (c: object, secret: string) => { const b = Buffer.from(JSON.stringify(c)).toString("base64url"); return `${b}.${createHmac("sha256", secret).update(b).digest("base64url")}`; };
const claims = (exp: number) => ({ u: "kida", a: "🦊", c: "#fff", room: "battle-royale", exp, lb: true });
const now = 1_000_000;

describe("game pass", () => {
  it("accepts a valid pass, rejects tampered / wrong secret / expired", () => {
    const t = sign(claims(now + 60), "s");
    expect(verifyPass(t, "s", now)?.u).toBe("kida");
    expect(verifyPass(t, "x", now)).toBeNull();
    expect(verifyPass("x" + t, "s", now)).toBeNull();
    expect(verifyPass(t, "s", now + 61)).toBeNull();
    expect(verifyPass(undefined, "s", now)).toBeNull();
  });
  it("the pass sets the name", () => {
    const id = identify({ pass: sign(claims(now + 60), "s") }, { GAME_PASS_SECRET: "s" } as never, now);
    expect(id).toMatchObject({ displayName: "kida", who: { verified: true, expiresAt: now + 60 } });
  });
  it("a pass for another game is no pass", () => {
    const other = sign({ ...claims(now + 60), room: "nexus" }, "s");
    expect(identify({ pass: other }, { GAME_PASS_SECRET: "s" } as never, now)!.displayName).toMatch(/^Guest-\d{4}$/);
  });
  it("no pass: a Guest name, never the typed one, or refused when required", () => {
    const typed = { displayName: "Admin" } as never;
    expect(identify(typed, { GAME_PASS_SECRET: "s" } as never)!.displayName).toMatch(/^Guest-\d{4}$/);
    expect(identify(typed, {} as never)!.displayName).toMatch(/^Guest-\d{4}$/);
    expect(identify({}, { GAME_PASS_SECRET: "s", GAME_PASS_REQUIRED: "1" } as never)).toBeNull();
  });
});
