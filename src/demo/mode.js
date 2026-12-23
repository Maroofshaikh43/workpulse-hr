const ROLE_KEY = "wp-demo-role";
export const DATA_KEY = "wp-demo-data";

export function getDemoRole() {
  try {
    const role = window.sessionStorage.getItem(ROLE_KEY);
    return role === "admin" || role === "employee" ? role : null;
  } catch {
    return null;
  }
}

// A full page load swaps the real database client for the demo one, so the two never mix.
export function startDemo(role = "admin") {
  try {
    window.sessionStorage.setItem(ROLE_KEY, role);
  } catch {
    window.alert("The demo needs browser storage. Please allow it or try a normal window.");
    return;
  }
  window.location.assign("/app");
}

export function exitDemo() {
  try {
    window.sessionStorage.removeItem(ROLE_KEY);
    window.sessionStorage.removeItem(DATA_KEY);
  } catch {
    // Nothing was stored.
  }
  window.location.assign("/");
}
