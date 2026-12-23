import { exitDemo, startDemo } from "./mode";

export default function DemoBanner({ role }) {
  return (
    <div className="demo-banner" role="status">
      <span>
        <strong>Demo.</strong> All people and data are made up. Changes stay in this tab.
      </span>
      <div className="demo-banner-actions">
        {["admin", "employee"].map((item) => (
          <button key={item} type="button" aria-pressed={role === item} onClick={() => role !== item && startDemo(item)}>
            {item === "admin" ? "Admin view" : "Employee view"}
          </button>
        ))}
        <button type="button" onClick={exitDemo}>
          Exit demo
        </button>
      </div>
    </div>
  );
}
