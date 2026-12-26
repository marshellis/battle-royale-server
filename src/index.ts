import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { createServer } from "http";
import express from "express";
import { health, limitSockets } from "../kit/server";
import { PartyRoom } from "./rooms/PartyRoom";
import { MatchRoom } from "./rooms/MatchRoom";
import { closeDoors } from "./doors";

const port = Number(process.env.PORT ?? 2567);
const app = express();
app.use(express.json());

const httpServer = createServer(app);
const transport = new WebSocketTransport({ server: httpServer });
limitSockets(transport["wss"]);
const gameServer = new Server({ transport });
app.get("/health", (_req, res) => res.json(health(transport["wss"].clients.size)));
gameServer.define("party", PartyRoom);
gameServer.define("match", MatchRoom);
closeDoors();

httpServer.listen(port, () => console.log(`Server running on port ${port}`));
