import { beforeEach, expect, it, vi } from "vitest";

let handler;
let member;
let models;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const reply = (content) => json({ choices: [{ message: { content } }] });

function ask({ token = "Bearer good", body = { prompt: "Who is absent?" }, method = "POST" } = {}) {
  return new Promise((resolve) => {
    const res = {
      setHeader() {},
      status(code) {
        this.code = code;
        return this;
      },
      json(data) {
        resolve({ status: this.code, ...data });
      },
    };
    handler({ method, headers: { authorization: token }, body }, res);
  });
}

beforeEach(async () => {
  member = { id: "u1", is_active: true, companies: { status: "approved" } };
  models = [() => reply("Nobody")];
  vi.stubEnv("VITE_SUPABASE_URL", "https://db.example");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "public");
  vi.stubEnv("NVIDIA_API_KEY", "test");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url, options) => {
    if (url.includes("/auth/v1/user")) return options.headers.Authorization === "Bearer good" ? json({ id: "u1" }) : json({}, 401);
    if (url.includes("/rest/v1/users")) return json([member]);
    return (models.length > 1 ? models.shift() : models[0])();
  });
  vi.resetModules();
  handler = (await import("../api/chat.js")).default;
});

it("answers a signed-in member", async () => {
  expect(await ask()).toEqual({ status: 200, reply: "Nobody" });
});

it("refuses people without a valid login", async () => {
  expect((await ask({ token: "" })).status).toBe(401);
  expect((await ask({ token: "Bearer fake" })).status).toBe(401);
});

it("refuses deactivated people and unapproved companies", async () => {
  member.is_active = false;
  expect((await ask()).status).toBe(401);
  member = { id: "u1", is_active: true, companies: { status: "suspended" } };
  expect((await ask()).status).toBe(401);
});

it("tries the next model when one fails, and hides the model's thinking", async () => {
  models = [() => json({}, 404), () => reply("<think>secret plan</think>Two people")];
  expect(await ask()).toEqual({ status: 200, reply: "Two people" });
});

it("does not leak provider errors", async () => {
  models = [() => json({ detail: "internal key id 123" }, 500)];
  const result = await ask();
  expect(result.status).toBe(502);
  expect(JSON.stringify(result)).not.toContain("123");
});

it("limits question length and request rate", async () => {
  expect((await ask({ body: { prompt: "x".repeat(1001) } })).status).toBe(400);
  let last;
  for (let i = 0; i < 10; i += 1) last = await ask();
  expect(last.status).toBe(429);
});
