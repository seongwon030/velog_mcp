import { expect, it } from "vitest";
import { listResources, readResource } from "../resources.js";

it("keeps draft CDN access separate from the network-free stats card", async () => {
  const all = listResources();
  expect(all.find((r) => r.uri === "ui://velog/stats-chart")).toMatchObject({
    mimeType: "text/html;profile=mcp-app",
    _meta: { ui: { csp: { resourceDomains: [], connectDomains: [] } } },
  });
  expect(
    all.find((r) => r.uri === "ui://velog/draft-preview")?._meta.ui.csp
      .resourceDomains,
  ).toEqual(["https://velog.velcdn.com"]);
  await expect(readResource("ui://velog/../stats-chart")).rejects.toThrow(
    /리소스/,
  );
});
