import { getToday } from "../utils";
import { createDemoData, DEMO_USERS } from "./data";
import { DATA_KEY, exitDemo } from "./mode";

/*
 * A small in-browser stand-in for the Supabase client. It supports only the calls
 * WorkPulse makes, keeps its data in this tab, and never touches the network.
 */
function loadData() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(DATA_KEY));
    if (saved?.seeded_on === getToday()) return saved;
  } catch {
    // Fall through to fresh data.
  }
  return createDemoData();
}

const compare = (a, b) => (a === b ? 0 : a === null || a === undefined ? -1 : b === null || b === undefined ? 1 : a < b ? -1 : 1);

class DemoQuery {
  constructor(db, save, table) {
    Object.assign(this, { db, save, table, filters: [], orders: [], action: "select", mode: "many" });
  }
  select(columns = "*") { this.columns = columns; return this; }
  insert(values) { this.action = "insert"; this.values = values; return this; }
  update(values) { this.action = "update"; this.values = values; return this; }
  delete() { this.action = "delete"; return this; }
  upsert(values, options = {}) {
    this.action = "upsert";
    this.values = values;
    this.conflict = (options.onConflict ?? "id").split(",");
    return this;
  }
  eq(key, value) { this.filters.push((row) => row[key] === value); return this; }
  gte(key, value) { this.filters.push((row) => row[key] >= value); return this; }
  lte(key, value) { this.filters.push((row) => row[key] <= value); return this; }
  in(key, values) { this.filters.push((row) => values.includes(row[key])); return this; }
  order(key, { ascending = true } = {}) { this.orders.push([key, ascending]); return this; }
  limit(count) { this.max = count; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }

  run() {
    if (!this.db[this.table]) this.db[this.table] = [];
    const rows = this.db[this.table];
    const matches = (row) => this.filters.every((filter) => filter(row));
    const add = (value) => {
      const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...value };
      rows.push(row);
      return row;
    };
    let result;

    if (this.action === "insert") {
      result = [this.values].flat().map(add);
    } else if (this.action === "upsert") {
      result = [this.values].flat().map((value) => {
        const existing = rows.find((row) => this.conflict.every((key) => row[key] === value[key]));
        return existing ? Object.assign(existing, value) : add(value);
      });
    } else if (this.action === "update") {
      result = rows.filter(matches).map((row) => Object.assign(row, this.values));
    } else if (this.action === "delete") {
      result = rows.filter(matches);
      this.db[this.table] = rows.filter((row) => !matches(row));
    } else {
      result = rows.filter(matches);
    }
    if (this.action !== "select") this.save();

    result = result.map((row) => ({ ...row }));
    if (this.columns?.includes("companies(")) {
      result.forEach((row) => {
        row.companies = this.db.companies.find((company) => company.id === row.company_id) ?? null;
      });
    }
    result.sort((a, b) => {
      for (const [key, ascending] of this.orders) {
        const order = compare(a[key], b[key]);
        if (order) return ascending ? order : -order;
      }
      return 0;
    });
    if (this.max) result = result.slice(0, this.max);

    if (this.mode === "many") return { data: result, error: null };
    if (!result.length && this.mode === "single") return { data: null, error: { message: "No record found." } };
    return { data: result[0] ?? null, error: null };
  }

  then(resolve, reject) {
    return Promise.resolve().then(() => this.run()).then(resolve, reject);
  }
}

export function createDemoClient(role) {
  const db = loadData();
  const save = () => {
    try {
      window.sessionStorage.setItem(DATA_KEY, JSON.stringify(db));
    } catch {
      // The demo still works from memory.
    }
  };
  const user = db.users.find((item) => item.id === DEMO_USERS[role]);
  const session = {
    access_token: "demo",
    refresh_token: "demo",
    user: { id: user.id, email: user.email, email_confirmed_at: user.created_at },
  };
  const unavailable = async () => ({ data: null, error: { message: "This is turned off in the demo." } });

  return {
    from: (table) => new DemoQuery(db, save, table),
    rpc: unavailable,
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => { exitDemo(); return { error: null }; },
      signUp: unavailable,
      setSession: unavailable,
      signInWithPassword: unavailable,
      resetPasswordForEmail: unavailable,
      updateUser: unavailable,
      resend: unavailable,
    },
    storage: {
      from: () => ({ upload: unavailable, createSignedUrl: unavailable }),
    },
  };
}
