import { buildApp } from "../backend/dist/app.mjs";

const app = buildApp();
let readyPromise = null;

function restoreRequestUrl(req) {
  if (!req.url) return;

  const parsed = new URL(req.url, "http://localhost");
  const rewrittenPath = parsed.searchParams.get("__vercel_path");
  if (!rewrittenPath) return;

  parsed.searchParams.delete("__vercel_path");
  const remainingQuery = parsed.searchParams.toString();
  const normalizedPath = rewrittenPath.startsWith("/") ? rewrittenPath : `/${rewrittenPath}`;
  req.url = remainingQuery ? `${normalizedPath}?${remainingQuery}` : normalizedPath;
}

export default async function handler(req, res) {
  restoreRequestUrl(req);

  if (!readyPromise) {
    readyPromise = Promise.resolve(app.ready()).catch((err) => {
      readyPromise = null;
      throw err;
    });
  }

  await readyPromise;
  app.server.emit("request", req, res);
}
