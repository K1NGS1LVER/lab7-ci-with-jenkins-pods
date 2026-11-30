import { resolveBuildInfo, type BuildInfo } from "./info.ts";
import { renderPage } from "./ui.ts";

export type App = {
  info: BuildInfo;
  handler: (req: Request) => Promise<Response>;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

/**
 * Pure request handler factory. Keeping it free of Bun.serve and of module-level
 * state is what makes the endpoint tests trivial: build an app, pass a Request.
 */
export function createApp(info: BuildInfo, startedAt = Date.now()): App {
  const handler = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const uptime = (Date.now() - startedAt) / 1000;

    switch (url.pathname) {
      case "/":
        return new Response(renderPage(info, uptime), {
          headers: { "content-type": "text/html; charset=utf-8" },
        });

      case "/healthz":
        return json({ status: "ok" });

      case "/readyz":
        return json({ status: "ready", uptimeSeconds: Math.round(uptime) });

      case "/api/info":
        return json({ ...info, startedAt: new Date(startedAt).toISOString(), uptimeSeconds: Math.round(uptime) });

      case "/metrics":
        return new Response(
          [
            "# HELP buildbeacon_up always 1 while the process is serving",
            "# TYPE buildbeacon_up gauge",
            "buildbeacon_up 1",
            "# HELP buildbeacon_build_number CI build that produced this image, 0 when built locally",
            "# TYPE buildbeacon_build_number gauge",
            `buildbeacon_build_number ${info.buildNumber}`,
            "# HELP buildbeacon_uptime_seconds seconds since process start",
            "# TYPE buildbeacon_uptime_seconds gauge",
            `buildbeacon_uptime_seconds ${Math.round(uptime)}`,
            "",
          ].join("\n"),
          { headers: { "content-type": "text/plain; version=0.0.4; charset=utf-8" } },
        );

      default:
        return json({ error: "not found", path: url.pathname }, 404);
    }
  };

  return { info, handler };
}

if (import.meta.main) {
  const info = resolveBuildInfo(process.env);
  const app = createApp(info);
  const port = Number(process.env.PORT ?? 8080);

  Bun.serve({ port, fetch: app.handler });
  console.log(JSON.stringify({ msg: "listening", port, build: info.buildNumber, sha: info.shortSha }));
}
