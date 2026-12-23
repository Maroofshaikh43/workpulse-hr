// Runs one tiny database query. The keep-awake workflow calls this so the free Supabase project isn't paused.
export default async function handler(req, res) {
  // Cached for a minute, so repeated visits cannot flood the database.
  res.setHeader("Cache-Control", "public, s-maxage=60");
  try {
    const key = process.env.VITE_SUPABASE_ANON_KEY;
    const response = await fetch(`${process.env.VITE_SUPABASE_URL}/rest/v1/rpc/find_company_by_code`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ code: "health-check" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Database answered ${response.status}`);
    return res.status(200).json({ database: "awake" });
  } catch (error) {
    console.error("Health check failed:", error.message);
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ database: "unavailable" });
  }
}
