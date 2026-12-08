import { readFile } from "node:fs/promises";
import { appendFileSync } from "node:fs";
import { fetchProject } from "./query.js";
import { buildReport, parseIgnoreStatuses, renderReport, warningLines } from "./report.js";

const env = process.env;

try {
  const { project, items } = await loadItems(env);
  const report = buildReport(items, {
    now: env.NOW || new Date(),
    stuckAfterDays: env.STUCK_AFTER_DAYS,
    ignoreStatuses: parseIgnoreStatuses(env.IGNORE_STATUSES),
  });
  const markdown = renderReport(report, project);
  process.stdout.write(`${markdown}\n`);

  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  }

  for (const warning of warningLines(report)) {
    process.stderr.write(`::warning title=Stuck in status::${warning.replaceAll("\n", " ")}\n`);
  }

  if (isTrue(env.FAIL_WHEN_STUCK) && report.stuck.length > 0) {
    process.exitCode = 2;
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

async function loadItems(environment) {
  const fixture = environment.DAYS_IN_STATUS_FIXTURE;
  if (fixture) {
    requireSetting(environment.PROJECT_NODE_ID, "Set PROJECT_NODE_ID to the project node id (PVT_...).");
    requireSetting(environment.GITHUB_TOKEN, "Set GITHUB_TOKEN to a token that can read the project.");
    const parsed = JSON.parse(await readFile(fixture, "utf8"));
    return {
      project: {
        title: parsed.project?.title || "Example board",
        url: parsed.project?.url || "",
      },
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  }

  return fetchProject({
    projectId: environment.PROJECT_NODE_ID,
    token: environment.GITHUB_TOKEN,
    statusField: environment.STATUS_FIELD_NAME || "Status",
    endpoint: environment.GITHUB_GRAPHQL_URL || "https://api.github.com/graphql",
  });
}

function requireSetting(value, message) {
  if (!value || !String(value).trim()) {
    throw new Error(message);
  }
}

function isTrue(value) {
  return ["1", "true", "yes"].includes(String(value ?? "").trim().toLowerCase());
}
