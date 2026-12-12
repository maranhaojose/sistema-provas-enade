import { buildApp } from "../dist/app.mjs";

const app = buildApp();
let readyPromise = null;

export default async function handler(req, res) {
  if (!readyPromise) {
    readyPromise = Promise.resolve(app.ready()).then(() => undefined);
  }
  await readyPromise;
  app.server.emit("request", req, res);
}
