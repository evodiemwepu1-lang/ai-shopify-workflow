import { canonicalStatus, isKnownStatus } from "../statuses.js";

const REQUIRED_FIELDS = {
  Backlog: ["ticket"],
  "In progress": ["ticket"],
  "In review": ["ticket", "pull_request"],
  "On test theme": ["ticket", "pull_request", "test_theme_url"],
  Done: ["ticket", "pull_request", "live_url"],
};

const FIELD_LABELS = {
  ticket: "ticket",
  pull_request: "pull request",
  test_theme_url: "test theme URL",
  live_url: "live URL",
};

export function auditWorkLog(rows, evidence = {}) {
  const pullRequests = evidence.pullRequests ?? {};
  const pages = evidence.pages ?? {};
  const counts = new Map();

  for (const row of rows) {
    const ticket = cell(row, "ticket");
    if (!ticket) continue;
    counts.set(ticket, (counts.get(ticket) ?? 0) + 1);
  }

  const results = rows.map((row) => auditRow(row, { pullRequests, pages, counts }));
  const mismatches = results.flatMap((result) => result.mismatches);

  return { results, mismatches };
}

export function renderAudit(audit, meta = {}) {
  const lines = [
    "# Weekly wrap-up",
    "",
    `Work log: ${meta.logPath || "work log"}`,
    `Checked: ${meta.checkedAt || new Date().toISOString()}`,
    `Rows: ${audit.results.length}`,
    `Mismatches: ${audit.mismatches.length}`,
    "",
  ];

  lines.push("## Mismatches", "");
  if (audit.mismatches.length === 0) {
    lines.push("The work log matches the pull requests and URLs that were checked.", "");
  } else {
    for (const mismatch of audit.mismatches) {
      const who = mismatch.ticket || `line ${mismatch.line}`;
      lines.push(`- **${who}** \`${mismatch.code}\` — ${mismatch.message}`);
    }
    lines.push("");
  }

  lines.push("## Rows", "");
  if (audit.results.length === 0) {
    lines.push("The work log has no rows.", "");
  } else {
    for (const result of audit.results) {
      const count = result.mismatches.length;
      const mark = count === 0 ? "ok" : `${count} ${count === 1 ? "mismatch" : "mismatches"}`;
      const label = result.ticket || "(no ticket)";
      lines.push(`- ${label}: ${result.title || "Untitled"} — ${result.status || "no status"} — ${mark}`);
    }
    lines.push("");
  }

  lines.push(
    "A live URL check is the HTTP status, plus the live marker when the row has one.",
    "It does not prove the newest section code is on the store.",
    "",
  );

  return lines.join("\n");
}

function auditRow(row, context) {
  const ticket = cell(row, "ticket");
  const title = cell(row, "title");
  const rawStatus = cell(row, "status");
  const status = canonicalStatus(rawStatus);
  const line = row._line ?? "";
  const mismatches = [];

  const add = (code, message) => {
    mismatches.push({ code, message, ticket, line, title });
  };

  if (!rawStatus) {
    add("missing_status", "Status is empty.");
  } else if (!isKnownStatus(rawStatus)) {
    add(
      "unknown_status",
      `Status "${rawStatus}" is not one of Backlog, In progress, In review, On test theme, Done.`,
    );
  }

  if (ticket && context.counts.get(ticket) > 1) {
    add("duplicate_ticket", `Ticket ${ticket} appears more than once in the work log.`);
  }

  const requirements = REQUIRED_FIELDS[status] ?? ["ticket"];
  for (const field of requirements) {
    if (!cell(row, field)) {
      const who = status ? `This ${status} row` : "This row";
      add(`missing_${field}`, `${who} needs a ${FIELD_LABELS[field]}.`);
    }
  }

  const pullRequest = cell(row, "pull_request");
  if (pullRequest) {
    checkPullRequest(add, status, pullRequest, context.pullRequests);
  }

  if (status === "On test theme") {
    checkPage(add, cell(row, "test_theme_url"), "test_theme_url", "", context.pages);
  }
  if (status === "Done") {
    checkPage(add, cell(row, "live_url"), "live_url", cell(row, "live_marker"), context.pages);
  }

  return { line, ticket, title, status, mismatches };
}

function checkPullRequest(add, status, url, pullRequests) {
  const key = normalisePullRequestUrl(url);
  if (!key) {
    add("pull_request_url_unrecognised", `Pull request URL is not a github.com pull link: ${url}`);
    return;
  }

  if (!Object.hasOwn(pullRequests, key) && !Object.hasOwn(pullRequests, url)) {
    add("pull_request_not_checked", `No pull request data for ${url}. Run with --fetch or pass a fixture.`);
    return;
  }

  const record = pullRequests[key] ?? pullRequests[url];
  if (record.error) {
    add("pull_request_not_checked", `Pull request ${url} was not checked: ${record.error}`);
    return;
  }

  const merged = Boolean(record.merged);
  const state = String(record.state ?? "").toLowerCase();
  const closedUnmerged = !merged && (state === "closed" || state === "close");

  if (closedUnmerged) {
    add("pull_request_closed_unmerged", `Pull request ${url} is closed and not merged.`);
    return;
  }

  if (status === "Done" && !merged) {
    add("done_but_pull_request_not_merged", `Status is Done and ${url} is not merged.`);
  }

  if (status !== "Done" && status !== "On test theme" && merged) {
    add(
      "status_lags_merged_pull_request",
      `Status is ${status || "empty"} but ${url} is already merged.`,
    );
  }
}

function checkPage(add, url, field, marker, pages) {
  if (!url) return;

  if (!pages || !Object.hasOwn(pages, url)) {
    const label = field === "live_url" ? "Live URL" : "Test theme URL";
    add(`${field}_not_checked`, `${label} was not checked: ${url}`);
    return;
  }

  const record = pages[url];
  const status = Number(record.status);
  if (record.error || status === 0) {
    const label = field === "live_url" ? "Live URL" : "Test theme URL";
    add(`${field}_not_checked`, `${label} ${url} was not checked: ${record.error || "no response"}`);
    return;
  }
  if (!Number.isInteger(status) || status < 200 || status > 299) {
    const label = field === "live_url" ? "Live URL" : "Test theme URL";
    const shown = Number.isInteger(status) ? status : "no status";
    add(`${field}_not_ok`, `${label} ${url} returned ${shown}.`);
    return;
  }

  if (marker) {
    if (typeof record.body !== "string") {
      add("live_marker_not_checked", `Live marker "${marker}" was not checked because the page body was not loaded.`);
      return;
    }
    if (!record.body.includes(marker)) {
      add("live_marker_missing", `Live page ${url} does not contain the marker "${marker}".`);
    }
  }
}

export function normalisePullRequestUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" || (url.hostname !== "github.com" && url.hostname !== "www.github.com")) {
    return "";
  }
  const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)\/?$/);
  if (!match) return "";
  return `https://github.com/${match[1]}/${match[2]}/pull/${match[3]}`;
}

export function pullRequestApiUrl(value) {
  const normalised = normalisePullRequestUrl(value);
  const match = normalised.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)$/);
  if (!match) return "";
  return `https://api.github.com/repos/${match[1]}/${match[2]}/pulls/${match[3]}`;
}

function cell(row, name) {
  return String(row[name] ?? "").trim();
}
