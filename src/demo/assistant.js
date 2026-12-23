/*
 * The demo has no login, so it never calls the paid AI endpoint. These replies are
 * worked out from the demo data. Signed-in companies get the real language model.
 */
export function answerFromDemoData(prompt, context) {
  const text = prompt.toLowerCase();
  const list = (items) => items.map((item) => `• ${item}`).join("\n");

  if (context.scope === "employee") {
    const { leaveBalance: leave, thisMonthAttendanceSummary: month } = context;
    if (/write|draft|request letter/.test(text)) {
      return "Subject: Leave request\n\nHello,\n\nI would like to take leave from [start date] to [end date] for [reason]. I will hand over my open work before then.\n\nThank you,\n" + context.name;
    }
    if (/leave|holiday|balance/.test(text)) {
      return `You have ${leave.available} days of leave left. ${leave.used} used and ${leave.pending} waiting for approval.`;
    }
    if (/attendance|present|late|check/.test(text)) {
      return `This month you were on time on ${month.present} days and late on ${month.late}. Today you checked in at ${context.todayCheckInTime ?? "--"}.`;
    }
    return "In this demo I can answer questions about your attendance and leave, or draft a leave request.";
  }

  const person = context.employees?.find((item) => text.includes(item.name.split(" ")[0].toLowerCase()));
  if (person) {
    const { monthAttendance: month, leaveSummary: leave } = person;
    return `${person.name} (${person.department})\n${list([
      `Today: ${person.todayStatus}${person.todayCheckIn ? `, checked in at ${person.todayCheckIn}` : ""}`,
      `This month: ${month.present} days on time, ${month.late} late`,
      `Leave: ${leave.approvedDays} days approved, ${leave.pending} waiting for a decision`,
    ])}`;
  }
  if (/absent|missing|away/.test(text)) {
    const away = (context.employees ?? []).filter((item) => item.isActive && item.todayStatus === "absent");
    return away.length ? `Not checked in today:\n${list(away.map((item) => `${item.name}, ${item.department}`))}` : "Everyone has checked in today.";
  }
  if (/leave|pending|approv/.test(text)) {
    const waiting = context.pendingLeaves ?? [];
    return waiting.length
      ? `Leave requests waiting (${waiting.length}):\n${list(waiting.map((item) => `${item.employeeName}: ${item.type}, ${item.days} day${item.days === 1 ? "" : "s"}. ${item.reason}`))}`
      : "No leave requests are waiting.";
  }
  if (/summar|status|today|overview|company/.test(text)) {
    return `${context.presentTodayCount} of ${context.totalEmployeesCount} people have checked in today. Absent: ${context.absentTodayCount}. Leave requests waiting: ${context.pendingLeavesCount}.`;
  }
  return "In this demo I can tell you who is absent, list pending leave, summarise today, or look up a person such as Rahul.";
}
