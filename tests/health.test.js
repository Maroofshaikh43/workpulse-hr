import { expect, it, vi } from "vitest";
import handler from "../api/health.js";

const check = async (fetchMock) => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  await handler({}, res);
  return res;
};

it("reports an awake database", async () => {
  expect((await check(async () => new Response("[]"))).code).toBe(200);
});

it("fails when the database is paused, so the workflow shows an error", async () => {
  expect((await check(async () => { throw new Error("fetch failed"); })).code).toBe(503);
  expect((await check(async () => new Response("", { status: 540 }))).code).toBe(503);
});
