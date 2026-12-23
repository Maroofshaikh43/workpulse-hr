import { getDateOffset, getToday } from "../utils";

// Everything in this file is made up. No real person or company is represented.
const COMPANY_ID = "demo-company";

export const DEMO_USERS = { admin: "demo-u1", employee: "demo-u3" };

const people = [
  ["Aisha Verma", "Management", "admin"],
  ["Daniel Joseph", "People", "hr"],
  ["Rahul Menon", "Engineering", "employee"],
  ["Sara Thomas", "Engineering", "employee"],
  ["Imran Qureshi", "Engineering", "employee"],
  ["Neha Kapoor", "Design", "employee"],
  ["Vikram Rao", "Sales", "employee"],
  ["Fatima Noor", "Sales", "employee"],
  ["Arjun Pillai", "Support", "employee"],
  ["Meera Das", "Support", "employee"],
];

const avatar = (name, index) => {
  const initials = name.split(" ").map((part) => part[0]).join("");
  const hue = (index * 47 + 220) % 360;
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="hsl(${hue} 55% 45%)"/><text x="80" y="98" font-family="sans-serif" font-size="56" fill="#fff" text-anchor="middle">${initials}</text></svg>`,
  )}`;
};

const time = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;

const taskReport = (tasks, summaryNote) =>
  JSON.stringify({
    format: "v2-task-report",
    tasks: tasks.map(([title, category, status, timeSpent], index) => ({
      id: `t${index}`,
      title,
      category,
      status,
      priority: index === 0 ? "High" : "Medium",
      timeSpent: String(timeSpent),
      description: "",
    })),
    summaryNote,
  });

export function createDemoData() {
  const today = getToday();
  const now = new Date();
  const stamp = (days) => new Date(now.getTime() + days * 86400000).toISOString();

  const users = people.map(([name, department, role], index) => ({
    id: `demo-u${index + 1}`,
    company_id: COMPANY_ID,
    name,
    email: `${name.split(" ")[0].toLowerCase()}@northwind-demo.example`,
    phone: `+91 00000 000${String(index + 10)}`,
    department,
    role,
    profile_photo_url: avatar(name, index),
    id_proof_url: "demo",
    daily_report_drive_url: null,
    is_active: true,
    created_at: stamp(-200 + index * 12),
  }));

  const attendance = [];
  const reports = [];
  const submissions = [];
  for (let offset = -34; offset <= 0; offset += 1) {
    const date = getDateOffset(offset);
    const isSunday = new Date(`${date}T12:00:00`).getDay() === 0;
    if (isSunday && offset !== 0) continue;

    users.forEach((user, index) => {
      const seed = (index * 31 + (offset + 40) * 17) % 23;
      const isVisitor = user.id === DEMO_USERS.employee;
      // Arjun has been away for the last few days, so the dashboard has something to flag.
      if (user.name === "Arjun Pillai" && offset >= -3) return;
      if (!isVisitor && seed === 4) return;

      const late = isVisitor ? offset !== 0 && seed === 7 : seed % 9 === 2;
      const checkIn = (late ? 580 : 530) + (seed % 19);
      const checkOut = offset === 0 ? null : 1080 + ((seed * 7) % 50);
      attendance.push({
        id: `demo-a-${offset + 40}-${index}`,
        user_id: user.id,
        company_id: COMPANY_ID,
        date,
        check_in_time: time(checkIn),
        check_out_time: checkOut ? time(checkOut) : null,
        location_lat: null,
        location_lng: null,
        face_verified: true,
        status: late ? "late" : "present",
        created_at: stamp(offset),
      });

      const reported = offset < 0 ? seed !== 11 : !isVisitor && index % 3 !== 0;
      if (offset >= -13 && reported) {
        const base = { user_id: user.id, company_id: COMPANY_ID, date, created_at: stamp(offset) };
        const work = {
          Engineering: [["Fixed login timeout", "Bug", "Completed", 3], ["Reviewed pull requests", "Review", "Completed", 2], ["Report export", "Feature", "In Progress", 3]],
          Design: [["Onboarding screens", "UI", "Completed", 5], ["Icon set update", "UI", "In Progress", 2.5]],
          Sales: [["Client follow-ups", "Calls", "Completed", 4], ["Prepared quotation", "Proposal", "In Progress", 3]],
          Support: [["Closed support tickets", "Tickets", "Completed", 6], ["Updated help article", "Docs", "Completed", 1.5]],
        }[user.department] ?? [["Team planning", "Management", "Completed", 4], ["Reviewed approvals", "Management", "Completed", 2]];
        reports.push({
          ...base,
          id: `demo-r-${offset + 40}-${index}`,
          tasks: taskReport(work, "On track for this week."),
          hours: work.reduce((sum, item) => sum + item[3], 0),
          mood: "submitted",
        });
        submissions.push({ ...base, id: `demo-s-${offset + 40}-${index}`, drive_link: null, submitted_at: stamp(offset) });
      }
    });
  }

  const leave = (id, userIndex, type, from, to, reason, status) => ({
    id: `demo-l${id}`,
    user_id: users[userIndex].id,
    company_id: COMPANY_ID,
    type,
    from_date: getDateOffset(from),
    to_date: getDateOffset(to),
    days: to - from + 1,
    reason,
    status,
    reviewed_by: status === "pending" ? null : users[1].id,
    created_at: stamp(Math.min(from - 3, -id)),
  });

  const salary_slips = [];
  users.forEach((user, index) => {
    for (let back = 1; back <= 3; back += 1) {
      const month = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const basic = 32000 + index * 1500;
      const hra = basic * 0.4;
      const bonus = back === 1 ? 2500 : 0;
      const tds = Math.round(basic * 0.08);
      salary_slips.push({
        id: `demo-p-${index}-${back}`,
        user_id: user.id,
        company_id: COMPANY_ID,
        month: month.getMonth() + 1,
        year: month.getFullYear(),
        basic,
        hra,
        bonus,
        tds,
        net: basic + hra + bonus - tds,
        slip_file_url: null,
        uploaded_by: users[1].id,
        created_at: month.toISOString(),
      });
    }
  });

  const asset = (id, tag, name, category, userIndex, status) => ({
    id: `demo-asset${id}`,
    company_id: COMPANY_ID,
    asset_tag: tag,
    name,
    category,
    serial_number: `DEMO-${1000 + id}`,
    status,
    assigned_to: userIndex === null ? null : users[userIndex].id,
    assigned_at: userIndex === null ? null : stamp(-60),
    notes: null,
    created_at: stamp(-90 + id),
  });

  const mail = (id, senderIndex, to_group, subject, body, days) => ({
    id: `demo-b${id}`,
    sender_id: users[senderIndex].id,
    company_id: COMPANY_ID,
    to_group,
    subject,
    body,
    created_at: stamp(days),
  });

  return {
    companies: [
      {
        id: COMPANY_ID,
        name: "Northwind Demo Co",
        gst_number: "DEMO-GST-0000",
        phone: "+91 00000 00000",
        company_code: "0000000000",
        office_lat: 12.9716,
        office_lng: 77.5946,
        attendance_radius_meters: 200,
        google_drive_folder_url: null,
        status: "approved",
        verification_status: "verified",
        verification_notes: null,
        verified_at: stamp(-200),
        verified_by: null,
        created_at: stamp(-210),
      },
    ],
    users,
    attendance,
    daily_reports: reports,
    daily_report_submissions: submissions,
    leaves: [
      leave(1, 2, "Casual", 5, 6, "Family function out of town", "pending"),
      leave(2, 5, "Sick", 1, 1, "Dental appointment", "pending"),
      leave(3, 7, "Paid", 9, 13, "Trip home", "pending"),
      leave(4, 2, "Sick", -24, -23, "Fever", "approved"),
      leave(5, 8, "Sick", -3, 0, "Recovering from flu", "approved"),
      leave(6, 6, "Casual", -12, -12, "Personal work", "rejected"),
    ],
    salary_slips,
    assets: [
      asset(1, "LAP-014", "14-inch laptop", "Laptop", 2, "assigned"),
      asset(2, "MON-007", "27-inch monitor", "Monitor", 2, "assigned"),
      asset(3, "LAP-015", "14-inch laptop", "Laptop", 3, "assigned"),
      asset(4, "PHN-003", "Office phone", "Phone", 6, "assigned"),
      asset(5, "LAP-009", "13-inch laptop", "Laptop", null, "repair"),
      asset(6, "MON-011", "24-inch monitor", "Monitor", null, "available"),
    ],
    broadcasts: [
      mail(1, 0, "all", "Quarterly town hall on Friday", "We meet at 4 pm in the main hall. Send your questions to the People team before Thursday.", -1),
      mail(2, 1, "all", "Submit your daily report before checking out", "Check-out unlocks once your report for the day is in.", -4),
      mail(3, 0, "Engineering", "Release freeze next week", "Only critical fixes go out from Monday to Wednesday.", -2),
    ],
    notifications: [
      {
        id: "demo-n1",
        company_id: COMPANY_ID,
        recipient_user_id: DEMO_USERS.admin,
        title: "3 leave requests are waiting",
        body: "Open Leave Approvals to review them.",
        channel: "in_app",
        kind: "leave",
        read_at: null,
        created_at: stamp(-0.1),
      },
      {
        id: "demo-n2",
        company_id: COMPANY_ID,
        recipient_user_id: DEMO_USERS.employee,
        title: "Your salary slip is ready",
        body: "Last month's slip is now in Salary Slips.",
        channel: "in_app",
        kind: "payroll",
        read_at: null,
        created_at: stamp(-2),
      },
    ],
    notification_preferences: [],
    company_verification_documents: [],
    platform_super_admins: [],
    seeded_on: today,
  };
}
