const DAY_MS = 24 * 60 * 60 * 1000;

export function wholeDaysBetween(fromIso, now) {
  const from = new Date(fromIso);
  if (Number.isNaN(from.getTime())) return null;
  const elapsed = now.getTime() - from.getTime();
  if (elapsed <= 0) return 0;
  return Math.floor(elapsed / DAY_MS);
}

export function parseIgnoreStatuses(value) {
  if (value == null || String(value).trim() === "") {
    return new Set(["done"]);
  }
  const trimmed = String(value).trim();
  if (trimmed.toLowerCase() === "none") return new Set();
  return new Set(
    trimmed
      .split(",")
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function buildReport(items, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  if (Number.isNaN(now.getTime())) {
    throw new Error("The report clock is not a valid date.");
  }

  const stuckAfterDays = numberSetting(options.stuckAfterDays, 3);
  const ignore = options.ignoreStatuses instanceof Set
    ? options.ignoreStatuses
    : parseIgnoreStatuses(options.ignoreStatuses);

  const active = [];
  const missingStatus = [];
  const skipped = new Map();

  for (const item of items) {
    if (item.archived) continue;

    const status = String(item.status ?? "").trim();
    if (!status) {
      missingStatus.push({ ...item, status: "", days: null });
      continue;
    }

    if (ignore.has(status.toLowerCase())) {
      skipped.set(status, (skipped.get(status) ?? 0) + 1);
      continue;
    }

    const days = wholeDaysBetween(item.statusUpdatedAt, now);
    active.push({
      ...item,
      status,
      days,
      stuck: days != null && days >= stuckAfterDays,
    });
  }

  active.sort((a, b) => {
    if (a.stuck !== b.stuck) return a.stuck ? -1 : 1;
    return (b.days ?? -1) - (a.days ?? -1) || a.title.localeCompare(b.title);
  });

  const stuck = active.filter((item) => item.stuck);

  return {
    now: now.toISOString(),
    stuckAfterDays,
    active,
    stuck,
    missingStatus,
    skipped: [...skipped.entries()].map(([status, count]) => ({ status, count })),
  };
}

export function renderReport(report, project = {}) {
  const title = project.title || "Project";
  const lines = [
    `# Days in status: ${title}`,
    "",
    `Generated: ${report.now}`,
    `Stuck after: ${report.stuckAfterDays} whole UTC days in the current status`,
  ];

  if (project.url) {
    lines.push(`Board: ${project.url}`);
  }

  lines.push(
    "",
    `${report.stuck.length} stuck, ${report.active.length} in the report, ${report.missingStatus.length} with no status.`,
    "",
  );

  if (report.skipped.length > 0) {
    const summary = report.skipped.map(({ status, count }) => `${count} ${status}`).join(", ");
    lines.push(`Left out: ${summary}.`, "");
  }

  lines.push("## Stuck", "");
  if (report.stuck.length === 0) {
    lines.push("Nothing is past the stuck threshold.", "");
  } else {
    lines.push(table(report.stuck), "");
  }

  lines.push("## Current work", "");
  if (report.active.length === 0) {
    lines.push("No items in a reported status.", "");
  } else {
    lines.push(table(report.active), "");
  }

  if (report.missingStatus.length > 0) {
    lines.push("## No status", "");
    lines.push("These items have no value in the status field, so they have no day count.", "");
    for (const item of report.missingStatus) {
      lines.push(`- ${itemLabel(item)}`);
    }
    lines.push("");
  }

  lines.push(
    "Days are whole days from the status field's `updatedAt` to the report time.",
    "A change 23 hours ago counts as 0 days. Archived items are left out.",
    "",
  );

  return lines.join("\n");
}

export function warningLines(report) {
  return report.stuck.map((item) => {
    const days = item.days == null ? "an unknown number of" : String(item.days);
    return `${itemLabel(item)} has been ${item.status} for ${days} days`;
  });
}

function table(items) {
  const header = "| Item | Status | Days | In this status since (UTC) | Link |";
  const rule = "| --- | --- | --- | --- | --- |";
  const body = items.map((item) => {
    const days = item.days == null ? "unknown" : String(item.days);
    const since = item.statusUpdatedAt || "";
    const link = item.url || "";
    return `| ${cell(displayTitle(item))} | ${cell(item.status)} | ${days} | ${cell(since)} | ${cell(link)} |`;
  });
  return [header, rule, ...body].join("\n");
}

function displayTitle(item) {
  if (item.number == null) return item.title || "Untitled item";
  return `#${item.number} ${item.title}`;
}

function itemLabel(item) {
  const title = displayTitle(item);
  return item.url ? `${title} (${item.url})` : title;
}

function cell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
}

function numberSetting(value, fallback) {
  if (value == null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error("STUCK_AFTER_DAYS must be a number of days, zero or greater.");
  }
  return parsed;
}
