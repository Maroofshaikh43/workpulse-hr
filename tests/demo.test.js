import { beforeEach, describe, expect, it, vi } from "vitest";
import { answerFromDemoData } from "../src/demo/assistant";
import { createDemoClient } from "../src/demo/client";
import { createDemoData, DEMO_USERS } from "../src/demo/data";

beforeEach(() => {
  const store = new Map();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
      removeItem: (key) => store.delete(key),
    },
  });
});

describe("demo data", () => {
  it("has at most one attendance record per person per day", () => {
    const keys = createDemoData().attendance.map((row) => `${row.user_id} ${row.date}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("uses only reserved example email addresses", () => {
    expect(createDemoData().users.every((user) => user.email.endsWith(".example"))).toBe(true);
  });
});

describe("demo client", () => {
  it("lets an admin approve leave that an employee requested", async () => {
    const employee = createDemoClient("employee");
    await employee.from("leaves").insert({ user_id: DEMO_USERS.employee, status: "pending", reason: "Test trip" });

    const admin = createDemoClient("admin");
    const { data: request } = await admin.from("leaves").select("*").eq("reason", "Test trip").single();
    await admin.from("leaves").update({ status: "approved" }).eq("id", request.id);

    const { data } = await createDemoClient("employee").from("leaves").select("*").eq("id", request.id).single();
    expect(data.status).toBe("approved");
  });

  it("updates rather than duplicates on upsert", async () => {
    const client = createDemoClient("employee");
    const report = { user_id: "u", date: "2026-01-01" };
    await client.from("daily_reports").upsert({ ...report, hours: 1 }, { onConflict: "user_id,date" });
    await client.from("daily_reports").upsert({ ...report, hours: 2 }, { onConflict: "user_id,date" });
    const { data } = await client.from("daily_reports").select("*").eq("user_id", "u");
    expect(data.map((row) => row.hours)).toEqual([2]);
  });

  it("does not hand out live references to its data", async () => {
    const client = createDemoClient("admin");
    const { data } = await client.from("users").select("*").eq("id", DEMO_USERS.admin).single();
    data.name = "Changed";
    const { data: again } = await client.from("users").select("*").eq("id", DEMO_USERS.admin).single();
    expect(again.name).not.toBe("Changed");
  });
});

describe("demo assistant", () => {
  const context = {
    scope: "admin",
    pendingLeaves: [{ employeeName: "Neha", type: "Sick", days: 1, reason: "Dentist" }],
    employees: [
      { name: "Arjun Pillai", department: "Support", isActive: true, todayStatus: "absent" },
      { name: "Sara Thomas", department: "Engineering", isActive: true, todayStatus: "present" },
    ],
  };

  it("names only the people who are absent", () => {
    const reply = answerFromDemoData("Who is absent today?", context);
    expect(reply).toContain("Arjun Pillai");
    expect(reply).not.toContain("Sara");
  });

  it("lists pending leave", () => {
    expect(answerFromDemoData("Show pending leave requests", context)).toContain("Neha: Sick, 1 day. Dentist");
  });
});
