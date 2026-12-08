import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { rowsToObjects } from "../scripts/csv.js";
import { STATUSES } from "../scripts/statuses.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const textExtensions = new Set([".md", ".yml", ".yaml", ".json", ".csv", ".js", ".txt", ".example"]);

test("pull request templates match and the example work log row is shared", async () => {
  const github = await readFile(path.join(root, ".github/PULL_REQUEST_TEMPLATE.md"), "utf8");
  const template = await readFile(path.join(root, "templates/pull_request_template.md"), "utf8");
  assert.equal(github, template);

  const csv = await readFile(path.join(root, "templates/work-log.csv"), "utf8");
  const markdown = await readFile(path.join(root, "templates/work-log.md"), "utf8");
  const [row] = rowsToObjects(csv);
  assert.equal(row.ticket, "TICKET-100");
  assert.equal(row.status, "Done");
  assert.match(row.notes, /EXAMPLE DATA/);
  assert.match(markdown, /TICKET-100/);
  assert.match(markdown, /example\.myshopify\.com\/pages\/example/);
  assert.match(markdown, /EXAMPLE DATA/);
  assert.deepEqual(csv.split("\n")[0].split(","), [
    "date",
    "ticket",
    "title",
    "status",
    "pull_request",
    "test_theme_url",
    "live_url",
    "live_marker",
    "notes",
  ]);
});

test("skills, docs, and workflows agree on names and setup", async () => {
  for (const name of ["ticket-pickup", "weekly-wrap-up"]) {
    const skill = await readFile(path.join(root, "skills", name, "SKILL.md"), "utf8");
    assert.match(skill, new RegExp(`^---\\nname: ${name}\\n`, "m"));
    assert.match(skill, /^description:/m);
  }

  const processDoc = await readFile(path.join(root, "docs/process.md"), "utf8");
  const setupDoc = await readFile(path.join(root, "docs/setup-github-action.md"), "utf8");
  const readme = await readFile(path.join(root, "README.md"), "utf8");
  const hourly = await readFile(path.join(root, ".github/workflows/days-in-status.yml"), "utf8");
  const themeCheck = await readFile(path.join(root, ".github/workflows/theme-check.yml"), "utf8");

  for (const status of STATUSES) {
    assert.match(processDoc, new RegExp(escapeRegExp(status)));
    assert.match(readme, new RegExp(escapeRegExp(status)));
  }

  for (const secret of ["PROJECTS_READ_TOKEN", "PROJECT_NODE_ID"]) {
    assert.match(hourly, new RegExp(secret));
    assert.match(setupDoc, new RegExp(secret));
  }

  assert.match(hourly, /cron: "0 \* \* \* \*"/);
  assert.match(hourly, /scripts\/days-in-status\/cli\.js/);
  assert.match(hourly, /STUCK_AFTER_DAYS/);
  assert.match(setupDoc, /updatedAt/);
  assert.match(setupDoc, /graphql/i);
  assert.match(themeCheck, /shopify\/theme-check-action@v2/);
  assert.match(themeCheck, /pull_request:/);
  assert.match(readme, /docs\/process\.md/);
  assert.match(readme, /docs\/setup-github-action\.md/);
});

test("the kit does not contain client names, store URLs, board ids, or emails", async () => {
  const files = await listTextFiles(root);
  // Words are split so this test file does not itself contain the names it forbids.
  const names = [
    ["leonards", "lee"],
    ["ben", "guela"],
    ["yvon", "ne"],
    ["i", "store"],
    ["klav", "iyo"],
    ["v", "tiger"],
    ["wine", "hub"],
    ["maver", "ick"],
    ["evodie", "business"],
    ["garden", "shop"],
    ["wine-", "club"],
  ];
  const forbidden = [
    ...names.map(([left, right]) => new RegExp(`${left}${right}`, "i")),
    /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i,
    /\bPVT_[A-Za-z0-9]{8,}/,
  ];

  const offenders = [];
  for (const file of files) {
    const text = await readFile(file, "utf8");
    for (const pattern of forbidden) {
      if (pattern.test(text)) {
        offenders.push(`${path.relative(root, file)} matches ${pattern}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

async function listTextFiles(directory) {
  const found = [];
  const entries = await readdir(directory);
  for (const entry of entries) {
    if (entry === ".git" || entry === "node_modules" || entry === "reports") continue;
    const full = path.join(directory, entry);
    const info = await stat(full);
    if (info.isDirectory()) {
      found.push(...(await listTextFiles(full)));
    } else if (textExtensions.has(path.extname(entry)) || path.extname(entry) === "" || entry.startsWith(".env")) {
      found.push(full);
    }
  }
  return found;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
