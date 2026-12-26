import { matchMaker } from "@colyseus/core";

// What a browser may ask the matchmaker for. Colyseus lets any browser make or join any room, with options of its own.
//  - "match" rooms are entered only with the seat the party lobby reserved: by any other way a player could pick the name
//    the others see (somebody else's nickname), skip the play-time limit, or make rooms with any number of bots.
//  - "Create party" in the published game asks for joinOrCreate, which put a child in a stranger's open party. It gets
//    a party of its own.
export function closeDoors() {
  const controller = matchMaker.controller;
  const invoke = controller.invokeMethod.bind(controller);
  controller.invokeMethod = async (method: string, name: string, ...rest: unknown[]) => {
    const [room] = method === "joinById" ? await matchMaker.query({ roomId: name }) : [];
    if (name === "match" || room?.name === "match") throw new Error("a match is entered from its party");
    if (method === "joinOrCreate" && name === "party") method = "create";
    return (invoke as (...a: unknown[]) => Promise<never>)(method, name, ...rest);
  };
}
