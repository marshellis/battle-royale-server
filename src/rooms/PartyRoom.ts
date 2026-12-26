import { Room, Client, matchMaker } from "@colyseus/core";
import { PartyState, PartyMemberState } from "../schemas/PartyState";
import { generateRoomCode } from "../game/roomCode";
import { MODE_CONFIG } from "../game/constants";
import { formTeams } from "../game/teamFormation";
import { identify, Identity, ROOM } from "../auth/pass";
import { Watch } from "../../kit/pass";
import { limitClient, watchClient } from "../../kit/colyseus";

export class PartyRoom extends Room<PartyState> {
  maxClients = 99; // every mode has room for this many
  // Each member's Marshellis pass and the clock on it (the parent's play-time limit), by sessionId.
  private passes = new Map<string, { identity: Identity; watch: Watch }>();

  // A message this room cannot use costs that message, not the server (without this, Colyseus lets the exception through).
  onUncaughtException(error: Error, methodName: string) {
    console.error(`${methodName}: ${error.message}`);
  }

  onCreate() {
    this.setState(new PartyState());
    this.state.code = generateRoomCode();
    this.setMetadata({ code: this.state.code });

    this.onMessage("select-mode", (client: Client, data: { mode: string }) => {
      if (client.sessionId !== this.state.leaderId) return;
      if (!Object.hasOwn(MODE_CONFIG, data.mode)) return;
      this.state.selectedMode = data.mode;
    });

    this.onMessage("renew", (client: Client, data: { pass?: unknown }) => {
      this.passes.get(client.sessionId)?.watch.renew(data?.pass);
    });

    this.onMessage("kick", (client: Client, data: { sessionId: string }) => {
      if (client.sessionId !== this.state.leaderId) return;
      const target = this.clients.find((c) => c.sessionId === data.sessionId);
      target?.leave(4000);
    });

    this.onMessage("start-match", async (client: Client) => {
      if (client.sessionId !== this.state.leaderId) return;

      const mode = this.state.selectedMode;
      const config = MODE_CONFIG[mode];
      const memberIds = Array.from(this.state.members.keys());
      const teams = formTeams(memberIds, config.teamSize, config.totalTeams);

      const roomListing = await matchMaker.createRoom("match", { mode, teams });

      for (const teamMemberClient of this.clients) {
        const reservation = await matchMaker.reserveSeatFor(roomListing, {
          displayName: this.state.members.get(teamMemberClient.sessionId)?.displayName ?? "Anonymous",
          who: this.passes.get(teamMemberClient.sessionId)?.identity.who,
        });
        teamMemberClient.send("match-ready", reservation);
      }

      this.lock();
      this.clients.forEach((c) => c.leave(1000));
    });
  }

  // The signed pass decides the name (see auth/pass.ts).
  onAuth(_client: Client, options: { pass?: string } = {}): Identity {
    const id = identify(options);
    if (!id) throw new Error("sign-in-required");
    return id;
  }

  onJoin(client: Client, _options: unknown, auth?: Identity) {
    limitClient(client);
    const member = new PartyMemberState();
    member.sessionId = client.sessionId;
    member.displayName = auth!.displayName;
    const watch = watchClient(client, auth!.who, { room: ROOM, secret: process.env.GAME_PASS_SECRET });
    this.passes.set(client.sessionId, { identity: auth!, watch });
    this.state.members.set(client.sessionId, member);

    if (this.state.leaderId === "") {
      this.state.leaderId = client.sessionId;
    }
  }

  onLeave(client: Client) {
    this.passes.get(client.sessionId)?.watch.stop();
    this.passes.delete(client.sessionId);
    this.state.members.delete(client.sessionId);
    if (this.state.leaderId === client.sessionId) {
      const next = this.clients.find((c) => c.sessionId !== client.sessionId);
      this.state.leaderId = next?.sessionId ?? "";
    }
  }
}
