import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { PROJECT_ITEMS_QUERY, fetchProject, mapNode } from "../scripts/days-in-status/query.js";
import { buildReport, parseIgnoreStatuses, wholeDaysBetween } from "../scripts/days-in-status/report.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const now = new Date("2026-12-08T12:00:00.000Z");

test("the GraphQL query reads status name and updatedAt", () => {
  assert.match(PROJECT_ITEMS_QUERY, /fieldValueByName\(name: \$statusField\)/);
  assert.match(PROJECT_ITEMS_QUERY, /updatedAt/);
  assert.match(PROJECT_ITEMS_QUERY, /ProjectV2ItemFieldSingleSelectValue/);
  assert.match(PROJECT_ITEMS_QUERY, /pageInfo/);
});

test("whole days are floored, and a future timestamp counts as zero", () => {
  assert.equal(wholeDaysBetween("2026-12-01T12:00:00.000Z", now), 7);
  assert.equal(wholeDaysBetween("2026-12-06T12:00:00.000Z", now), 2);
  assert.equal(wholeDaysBetween("2026-12-08T06:00:00.000Z", now), 0);
  assert.equal(wholeDaysBetween("2026-12-09T00:00:00.000Z", now), 0);
  assert.equal(wholeDaysBetween("not-a-date", now), null);
});

test("three days is stuck and two days is not", () => {
  const report = buildReport(
    [
      { title: "TICKET-1 Example stuck", status: "In review", statusUpdatedAt: "2026-12-05T12:00:00.000Z" },
      { title: "TICKET-2 Example fresh", status: "In progress", statusUpdatedAt: "2026-12-06T12:00:00.000Z" },
    ],
    { now, stuckAfterDays: 3 },
  );

  assert.deepEqual(
    report.stuck.map((item) => item.title),
    ["TICKET-1 Example stuck"],
  );
  assert.equal(report.active.find((item) => item.title.startsWith("TICKET-2")).days, 2);
  assert.equal(report.active.find((item) => item.title.startsWith("TICKET-2")).stuck, false);
});

test("Done is left out by default and included when ignore is none", () => {
  const items = [
    { title: "TICKET-9 Example done", status: "Done", statusUpdatedAt: "2026-01-01T00:00:00.000Z" },
  ];
  const hidden = buildReport(items, { now });
  assert.equal(hidden.active.length, 0);
  assert.deepEqual(hidden.skipped, [{ status: "Done", count: 1 }]);

  const shown = buildReport(items, { now, ignoreStatuses: parseIgnoreStatuses("none") });
  assert.equal(shown.active.length, 1);
  assert.equal(shown.stuck.length, 1);
});

test("archived items and blank status are not day counts", () => {
  const report = buildReport(
    [
      { title: "TICKET-8 Example archived", status: "In review", statusUpdatedAt: "2026-01-01T00:00:00.000Z", archived: true },
      { title: "TICKET-7 Example blank", status: "  ", statusUpdatedAt: "" },
    ],
    { now, stuckAfterDays: 3 },
  );
  assert.equal(report.active.length, 0);
  assert.equal(report.stuck.length, 0);
  assert.equal(report.missingStatus.length, 1);
  assert.equal(report.missingStatus[0].title, "TICKET-7 Example blank");
});

test("a bad stuck threshold is rejected", () => {
  assert.throws(() => buildReport([], { now, stuckAfterDays: -1 }), /STUCK_AFTER_DAYS/);
});

test("fetchProject follows the cursor and maps issues, drafts, and archives", async () => {
  const calls = [];
  const pages = [
    graphqlPage({
      hasNextPage: true,
      endCursor: "CURSOR_EXAMPLE_2",
      nodes: [
        issueNode({
          id: "PVTI_example_1",
          number: 201,
          title: "TICKET-201 Example collection banner",
          status: "In review",
          updatedAt: "2026-12-01T12:00:00.000Z",
        }),
        {
          id: "PVTI_example_draft",
          isArchived: false,
          type: "DRAFT_ISSUE",
          content: { __typename: "DraftIssue", title: "TICKET-250 Example draft" },
          status: {
            __typename: "ProjectV2ItemFieldSingleSelectValue",
            name: "Backlog",
            updatedAt: "2026-12-07T12:00:00.000Z",
          },
        },
      ],
    }),
    graphqlPage({
      hasNextPage: false,
      endCursor: null,
      nodes: [
        issueNode({
          id: "PVTI_example_archived",
          number: 204,
          title: "TICKET-204 Example archived item",
          status: "In progress",
          updatedAt: "2026-01-01T00:00:00.000Z",
          archived: true,
        }),
      ],
    }),
  ];

  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const payload = pages.shift();
    return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
  };

  const result = await fetchProject({
    projectId: "PVT_example",
    token: "example-token",
    statusField: "Status",
    endpoint: "https://api.github.com/graphql",
    fetchImpl,
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.variables.cursor, null);
  assert.equal(calls[1].body.variables.cursor, "CURSOR_EXAMPLE_2");
  assert.equal(calls[0].body.variables.statusField, "Status");
  assert.equal(calls[0].body.variables.projectId, "PVT_example");
  assert.equal(calls[0].options.headers.Authorization, "Bearer example-token");
  assert.equal(result.project.title, "Example board");
  assert.equal(result.items.length, 3);
  assert.equal(result.items[0].number, 201);
  assert.equal(result.items[0].status, "In review");
  assert.equal(result.items[1].number, null);
  assert.equal(result.items[1].title, "TICKET-250 Example draft");
  assert.equal(result.items[2].archived, true);

  const report = buildReport(result.items, { now, stuckAfterDays: 3 });
  assert.deepEqual(
    report.active.map((item) => item.title),
    ["TICKET-201 Example collection banner", "TICKET-250 Example draft"],
  );
  assert.equal(report.stuck.length, 1);
});

test("fetchProject surfaces GraphQL errors and refuses a non-project id", async () => {
  const errorFetch = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ errors: [{ message: "Example project denied" }] }),
  });
  await assert.rejects(
    () => fetchProject({ projectId: "PVT_example", token: "example-token", fetchImpl: errorFetch }),
    /Example project denied/,
  );

  const wrongType = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ data: { node: { __typename: "Issue" } } }),
  });
  await assert.rejects(
    () => fetchProject({ projectId: "PVT_example", token: "example-token", fetchImpl: wrongType }),
    /did not return a Project/,
  );

  await assert.rejects(() => fetchProject({ projectId: "", token: "x", fetchImpl: errorFetch }), /PROJECT_NODE_ID/);
  await assert.rejects(() => fetchProject({ projectId: "PVT_example", token: "", fetchImpl: errorFetch }), /GITHUB_TOKEN/);
});

test("mapNode ignores a status value that is not a single select", () => {
  const mapped = mapNode({
    id: "PVTI_example_text",
    isArchived: false,
    content: { __typename: "Issue", number: 1, title: "TICKET-1 Example", url: "https://github.com/OWNER/THEME-REPO/issues/1" },
    status: { __typename: "ProjectV2ItemFieldTextValue", text: "In review" },
  });
  assert.equal(mapped.status, "");
});

test("the fixture CLI reports the stuck example and skips Done and archived items", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "days-in-status-"));
  const summary = path.join(directory, "summary.md");
  try {
    const result = runDays({
      GITHUB_TOKEN: "example-token",
      PROJECT_NODE_ID: "PVT_example",
      DAYS_IN_STATUS_FIXTURE: "tests/fixtures/project-items.json",
      NOW: "2026-12-08T12:00:00.000Z",
      STUCK_AFTER_DAYS: "3",
      IGNORE_STATUSES: "Done",
      FAIL_WHEN_STUCK: "false",
      GITHUB_STEP_SUMMARY: summary,
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Example board/);
    assert.match(result.stdout, /1 stuck, 2 in the report, 1 with no status/);
    assert.match(result.stdout, /#201 TICKET-201 Example collection banner/);
    assert.match(result.stdout, /\| 7 \|/);
    assert.match(result.stdout, /TICKET-203 Example missing status/);
    assert.match(result.stdout, /Left out: 1 Done/);
    assert.doesNotMatch(result.stdout, /TICKET-204/);
    assert.doesNotMatch(result.stdout, /announcement bar/);
    assert.match(result.stderr, /::warning title=Stuck in status::/);
    assert.match(await readFile(summary, "utf8"), /Days in status: Example board/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("the fixture CLI fails closed without a token and can fail when stuck", () => {
  const missing = runDays({
    PROJECT_NODE_ID: "PVT_example",
    DAYS_IN_STATUS_FIXTURE: "tests/fixtures/project-items.json",
  });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /GITHUB_TOKEN/);

  const stuck = runDays({
    GITHUB_TOKEN: "example-token",
    PROJECT_NODE_ID: "PVT_example",
    DAYS_IN_STATUS_FIXTURE: "tests/fixtures/project-items.json",
    NOW: "2026-12-08T12:00:00.000Z",
    FAIL_WHEN_STUCK: "true",
  });
  assert.equal(stuck.status, 2);
  assert.match(stuck.stdout, /TICKET-201/);
});

function runDays(env) {
  return spawnSync(process.execPath, ["scripts/days-in-status/cli.js"], {
    cwd: root,
    env: { PATH: process.env.PATH, ...env },
    encoding: "utf8",
  });
}

function graphqlPage({ nodes, hasNextPage, endCursor }) {
  return {
    data: {
      node: {
        __typename: "ProjectV2",
        title: "Example board",
        url: "https://github.com/users/OWNER/projects/1",
        items: {
          pageInfo: { hasNextPage, endCursor },
          nodes,
        },
      },
    },
  };
}

function issueNode({ id, number, title, status, updatedAt, archived = false }) {
  return {
    id,
    isArchived: archived,
    type: "ISSUE",
    content: {
      __typename: "Issue",
      number,
      title,
      url: `https://github.com/OWNER/THEME-REPO/issues/${number}`,
    },
    status: {
      __typename: "ProjectV2ItemFieldSingleSelectValue",
      name: status,
      updatedAt,
    },
  };
}
