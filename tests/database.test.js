import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";

/*
 * Runs the real schema and access rules in an in-memory Postgres, then tries to break them.
 * The block below stands in for the parts that Supabase provides.
 */
const SUPABASE = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  grant usage on schema public, auth, storage to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const ACME = id(1);
const OTHER = id(2);
const [ADMIN, HR, ASHA, BILAL, RIVAL, NEWCOMER, FOUNDER, FORMER] = [11, 12, 13, 14, 21, 31, 32, 15].map(id);

let db;

// Runs one statement as a given person, or as a visitor when uid is null. Changes are rolled back unless kept.
async function as(uid, sql, { keep = false } = {}) {
  await db.exec("begin");
  try {
    await db.query("select set_config('test.uid', $1, true)", [uid ?? ""]);
    await db.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    const result = await db.query(sql);
    await db.exec(keep ? "commit" : "rollback");
    return result.rows.length ? result.rows : result.affectedRows;
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
}

const count = async (uid, table) => (await as(uid, `select count(*)::int as n from ${table}`))[0].n;

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE);
  await db.exec(readFileSync("schema.sql", "utf8"));
  for (const file of readdirSync("supabase/migrations").sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }

  const people = [
    [ADMIN, ACME, "admin"], [HR, ACME, "hr"], [ASHA, ACME, "employee"], [BILAL, ACME, "employee"],
    [FORMER, ACME, "employee"], [RIVAL, OTHER, "admin"],
  ];
  const registration = (details) => JSON.stringify({ registration: details });
  await db.exec(`
    insert into public.companies (id, name, gst_number, phone, company_code, status) values
      ('${ACME}', 'Acme', 'g', '1', '1111111111', 'approved'), ('${OTHER}', 'Other', 'g', '1', '2222222222', 'approved');
    insert into auth.users values
      ${people.map(([uid]) => `('${uid}', '${uid}@x.example', now(), '{}')`).join(",")},
      ('${NEWCOMER}', 'new@x.example', now(), '${registration({ kind: "employee", company_code: "1111111111", name: "New", role: "admin" })}'),
      ('${FOUNDER}', 'boss@x.example', now(), '${registration({ kind: "company", company_name: "Startup", status: "approved" })}');
    insert into public.users (id, company_id, name, email, phone, department, role, is_active) values
      ${people.map(([uid, company, role]) => `('${uid}', '${company}', 'n', 'e', '1', 'Sales', '${role}', ${uid !== FORMER})`).join(",")};
    insert into public.salary_slips (user_id, company_id, month, year) values
      ('${ASHA}', '${ACME}', 1, 2026), ('${BILAL}', '${ACME}', 1, 2026), ('${FORMER}', '${ACME}', 1, 2026), ('${RIVAL}', '${OTHER}', 1, 2026);
    insert into public.leaves (id, user_id, company_id, type, from_date, to_date, days, reason) values
      ('${id(90)}', '${ASHA}', '${ACME}', 'Sick', current_date, current_date, 1, 'r');
    insert into public.attendance (user_id, company_id, date, check_in_time) values ('${ASHA}', '${ACME}', current_date, '09:40');
    insert into storage.objects (bucket_id, name) values
      ('id-proofs', '${ACME}/${ASHA}/id.png'), ('id-proofs', '${ACME}/${BILAL}/id.png'),
      ('salary-slips', '${ACME}/${ASHA}/jan.pdf'), ('salary-slips', '${ACME}/${BILAL}/jan.pdf');
    update public.users set id_proof_url = company_id || '/' || id || '/id.png' where id in ('${ASHA}', '${BILAL}');
  `);
});

describe("visitors who are not signed in", () => {
  it("see nothing", async () => {
    for (const table of ["companies", "users", "salary_slips", "attendance", "leaves"]) {
      expect(await count(null, `public.${table}`)).toBe(0);
    }
    expect(await count(null, "storage.objects")).toBe(0);
  });

  it("cannot change a company", async () => {
    expect(await as(null, "update public.companies set name = 'x'")).toBe(0);
  });
});

describe("employees", () => {
  it("see only their own salary and files", async () => {
    expect(await count(ASHA, "public.salary_slips")).toBe(1);
    expect(await as(ASHA, "select name from storage.objects order by name")).toEqual([
      { name: `${ACME}/${ASHA}/id.png` },
      { name: `${ACME}/${ASHA}/jan.pdf` },
    ]);
  });

  it("cannot make themselves admin or join another company", async () => {
    await expect(as(ASHA, `update public.users set role = 'admin' where id = '${ASHA}'`)).rejects.toThrow("Only another admin");
    await expect(as(ASHA, `update public.users set company_id = '${OTHER}' where id = '${ASHA}'`)).rejects.toThrow();
  });

  it("cannot reach a colleague's file by linking it to their own profile", async () => {
    await expect(
      as(ASHA, `update public.users set id_proof_url = '${ACME}/${BILAL}/id.png' where id = '${ASHA}'`),
    ).rejects.toThrow("Invalid ID proof");
  });

  it("cannot approve their own leave", async () => {
    expect(await as(ASHA, `update public.leaves set status = 'approved', reviewed_by = '${ASHA}'`)).toBe(0);
  });

  it("can check out but cannot rewrite their check-in", async () => {
    expect(await as(ASHA, "update public.attendance set check_out_time = '18:00'")).toBe(1);
    await expect(as(ASHA, "update public.attendance set check_in_time = '09:00'")).rejects.toThrow("Only the check-out time");
  });

  it("lose access once deactivated", async () => {
    expect(await count(FORMER, "public.salary_slips")).toBe(0);
    expect(await count(FORMER, "public.companies")).toBe(0);
  });
});

describe("managers", () => {
  it("see their whole company and nothing outside it", async () => {
    expect(await count(HR, "public.salary_slips")).toBe(3);
    expect(await count(RIVAL, "public.salary_slips")).toBe(1);
    expect(await count(ADMIN, "public.companies")).toBe(1);
  });

  it("can approve a colleague's leave", async () => {
    expect(await as(HR, `update public.leaves set status = 'approved', reviewed_by = '${HR}'`)).toBe(1);
  });

  it("need the admin role to change roles", async () => {
    await expect(as(HR, `update public.users set role = 'hr' where id = '${ASHA}'`)).rejects.toThrow("Only another admin");
    expect(await as(ADMIN, `update public.users set role = 'hr' where id = '${ASHA}'`)).toBe(1);
  });

  it("cannot approve their own company", async () => {
    await expect(as(ADMIN, `update public.companies set status = 'pending' where id = '${ACME}'`)).rejects.toThrow("platform team");
  });
});

describe("registration", () => {
  it("ignores a role requested by the browser", async () => {
    await as(NEWCOMER, "select public.complete_registration()", { keep: true });
    expect(await as(NEWCOMER, `select role, company_id from public.users where id = '${NEWCOMER}'`)).toEqual([
      { role: "employee", company_id: ACME },
    ]);
  });

  it("starts every new company as pending", async () => {
    await as(FOUNDER, "select public.complete_registration()", { keep: true });
    const [company] = await as(FOUNDER, "select status, company_code from public.companies");
    expect(company.status).toBe("pending");
    expect(company.company_code).toMatch(/^\d{10}$/);
  });
});
