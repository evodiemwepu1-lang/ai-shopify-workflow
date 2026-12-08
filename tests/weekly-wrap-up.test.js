import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseCsv, rowsToObjects, toCsv } from "../scripts/csv.js";
import { auditWorkLog, normalisePullRequestUrl } from "../scripts/weekly-wrap-up/audit.js";
import { fetchEvidence } from "../scripts/weekly-wrap-up/fetch-evidence.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("CSV quoting round-trips commas, quotes, and newlines", () => {
  const headers = ["ticket", "title", "notes"];
  const records = [{ ticket: "TICKET-100", title: 'Example, "quoted"', notes: "line one\nline two" }];
  const parsed = rowsToObjects(toCsv(headers, records));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].ticket, "TICKET-100");
  assert.equal(parsed[0].title, 'Example, "quoted"');
  assert.equal(parsed[0].notes, "line one\nline two");
});

test("an unclosed quote is an error", () => {
  assert.throws(() => parseCsv('ticket,title\nTICKET-1,"Example'), /unclosed quote/);
});

test("pull request URLs are normalised and other hosts are rejected", () => {
  assert.equal(
    normalisePullRequestUrl("https://github.com/OWNER/THEME-REPO/pull/100/"),
    "https://github.com/OWNER/THEME-REPO/pull/100",
  );
  assert.equal(
    normalisePullRequestUrl("https://www.github.com/OWNER/THEME-REPO/pull/100?diff=split"),
    "https://github.com/OWNER/THEME-REPO/pull/100",
  );
  assert.equal(normalisePullRequestUrl("https://example.myshopify.com/pages/example"), "");
  assert.equal(normalisePullRequestUrl("not a url"), "");
});

test("the example work log flags the labelled mismatches and passes the good rows", async () => {
  const rows = rowsToObjects(await readFile(path.join(root, "tests/fixtures/work-log.csv"), "utf8"));
  const pullRequests = JSON.parse(await readFile(path.join(root, "tests/fixtures/pull-requests.json"), "utf8"));
  const pages = JSON.parse(await readFile(path.join(root, "tests/fixtures/pages.json"), "utf8"));
  const audit = auditWorkLog(rows, { pullRequests, pages });

  const byTicket = new Map();
  for (const result of audit.results) {
    const key = result.ticket || `line ${result.line}`;
    byTicket.set(key, (byTicket.get(key)?.concat(result.mismatches.map((item) => item.code)) ?? result.mismatches.map((item) => item.code)));
  }

  assert.deepEqual(byTicket.get("TICKET-100"), ["duplicate_ticket", "duplicate_ticket"]);
  assert.deepEqual(byTicket.get("TICKET-201"), []);
  assert.deepEqual(byTicket.get("TICKET-300"), ["done_but_pull_request_not_merged", "live_url_not_ok"]);
  assert.deepEqual(byTicket.get("TICKET-301"), ["status_lags_merged_pull_request"]);
  assert.deepEqual(byTicket.get("line 6"), ["missing_ticket"]);
  assert.deepEqual(byTicket.get("TICKET-400"), []);
  assert.deepEqual(byTicket.get("TICKET-401"), ["unknown_status"]);
  assert.deepEqual(byTicket.get("TICKET-402"), ["pull_request_closed_unmerged"]);
  assert.deepEqual(byTicket.get("TICKET-403"), ["live_marker_missing"]);
  assert.equal(audit.mismatches.length, 9);
});

test("a single Done example row passes when the pull request is merged and the marker is present", () => {
  const [row] = rowsToObjects(
    [
      "date,ticket,title,status,pull_request,test_theme_url,live_url,live_marker,notes",
      "2026-01-15,TICKET-100,Example announcement bar,Done,https://github.com/OWNER/THEME-REPO/pull/100,https://example.myshopify.com/?preview_theme_id=000,https://example.myshopify.com/pages/example,example-announcement,EXAMPLE DATA",
    ].join("\n"),
  );
  const audit = auditWorkLog([row], {
    pullRequests: {
      "https://github.com/OWNER/THEME-REPO/pull/100": { state: "closed", merged: true },
    },
    pages: {
      "https://example.myshopify.com/pages/example": {
        status: 200,
        body: '<section id="example-announcement"></section>',
      },
    },
  });
  assert.deepEqual(audit.mismatches, []);
});

test("missing evidence is a mismatch, not a pass", () => {
  const [row] = rowsToObjects(
    "ticket,title,status,pull_request,live_url\nTICKET-100,Example,Done,https://github.com/OWNER/THEME-REPO/pull/100,https://example.myshopify.com/pages/example\n",
  );
  const audit = auditWorkLog([row], { pullRequests: {}, pages: {} });
  assert.deepEqual(
    audit.mismatches.map((item) => item.code),
    ["pull_request_not_checked", "live_url_not_checked"],
  );
});

test("On test theme requires a preview URL and accepts an open pull request", () => {
  const rows = rowsToObjects(
    [
      "ticket,title,status,pull_request,test_theme_url",
      "TICKET-500,Example missing preview,On test theme,https://github.com/OWNER/THEME-REPO/pull/500,",
      "TICKET-501,Example preview,On test theme,https://github.com/OWNER/THEME-REPO/pull/501,https://example.myshopify.com/?preview_theme_id=501",
    ].join("\n"),
  );
  const audit = auditWorkLog(rows, {
    pullRequests: {
      "https://github.com/OWNER/THEME-REPO/pull/500": { state: "open", merged: false },
      "https://github.com/OWNER/THEME-REPO/pull/501": { state: "open", merged: false },
    },
    pages: {
      "https://example.myshopify.com/?preview_theme_id=501": { status: 200, body: "ok" },
    },
  });
  assert.deepEqual(
    audit.results.map((result) => result.mismatches.map((item) => item.code)),
    [["missing_test_theme_url"], []],
  );
});

test("fetch sends the token to GitHub and not to the store URL", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, headers: options.headers ?? {} });
    if (String(url).startsWith("https://api.github.com/")) {
      return { ok: true, status: 200, text: async () => JSON.stringify({ state: "closed", merged: true }) };
    }
    return { ok: true, status: 200, text: async () => '<section id="example-announcement"></section>' };
  };

  const rows = [
    {
      pull_request: "https://github.com/OWNER/THEME-REPO/pull/100",
      live_url: "https://example.myshopify.com/pages/example",
      test_theme_url: "",
    },
  ];
  const evidence = await fetchEvidence(rows, { token: "example-token", fetchImpl });
  const githubCall = calls.find((call) => call.url.startsWith("https://api.github.com/"));
  const pageCall = calls.find((call) => call.url.startsWith("https://example.myshopify.com/"));

  assert.equal(githubCall.url, "https://api.github.com/repos/OWNER/THEME-REPO/pulls/100");
  assert.equal(githubCall.headers.Authorization, "Bearer example-token");
  assert.equal(pageCall.headers.Authorization, undefined);
  assert.equal(evidence.pullRequests["https://github.com/OWNER/THEME-REPO/pull/100"].merged, true);
  assert.equal(evidence.pages["https://example.myshopify.com/pages/example"].status, 200);

  const withoutToken = await fetchEvidence(rows, { token: "", fetchImpl });
  const audited = auditWorkLog(
    [
      {
        _line: 2,
        ticket: "TICKET-100",
        title: "Example",
        status: "Done",
        pull_request: "https://github.com/OWNER/THEME-REPO/pull/100",
        live_url: "https://example.myshopify.com/pages/example",
        live_marker: "example-announcement",
      },
    ],
    withoutToken,
  );
  assert.deepEqual(
    audited.mismatches.map((item) => item.code),
    ["pull_request_not_checked"],
  );
});

test("the wrap-up CLI exits 1 for the example mismatches and 0 for a clean log", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "weekly-wrap-up-"));
  const report = path.join(directory, "wrap-up.md");
  const cleanLog = path.join(directory, "clean.csv");
  await writeFile(
    cleanLog,
    [
      "date,ticket,title,status,pull_request,test_theme_url,live_url,live_marker,notes",
      "2026-01-15,TICKET-100,Example announcement bar,Done,https://github.com/OWNER/THEME-REPO/pull/100,,https://example.myshopify.com/pages/example,example-announcement,EXAMPLE DATA",
      "",
    ].join("\n"),
  );

  try {
    const messy = runWrap([
      "--log",
      "tests/fixtures/work-log.csv",
      "--pull-requests",
      "tests/fixtures/pull-requests.json",
      "--pages",
      "tests/fixtures/pages.json",
      "--out",
      report,
      "--fail-on-mismatch",
    ]);
    assert.equal(messy.status, 1, messy.stderr);
    assert.match(messy.stdout, /Mismatches: 9/);
    assert.match(messy.stdout, /duplicate_ticket/);
    assert.match(await readFile(report, "utf8"), /Weekly wrap-up/);

    const clean = runWrap([
      "--log",
      cleanLog,
      "--pull-requests",
      "tests/fixtures/pull-requests.json",
      "--pages",
      "tests/fixtures/pages.json",
      "--fail-on-mismatch",
    ]);
    assert.equal(clean.status, 0, clean.stderr);
    assert.match(clean.stdout, /Mismatches: 0/);

    const unknown = runWrap(["--log", cleanLog, "--nope"]);
    assert.equal(unknown.status, 1);
    assert.match(unknown.stderr, /Unknown argument/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

function runWrap(args) {
  return spawnSync(process.execPath, ["scripts/weekly-wrap-up/cli.js", ...args], {
    cwd: root,
    env: { PATH: process.env.PATH, NOW: "2026-12-08T12:00:00.000Z" },
    encoding: "utf8",
  });
}
