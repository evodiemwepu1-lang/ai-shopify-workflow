import { readFile, writeFile } from "node:fs/promises";
import { rowsToObjects } from "../csv.js";
import { auditWorkLog, normalisePullRequestUrl, renderAudit } from "./audit.js";
import { fetchEvidence } from "./fetch-evidence.js";

try {
  const options = parseArgs(process.argv.slice(2));
  if (!options.log) {
    throw new Error("Pass --log path/to/work-log.csv");
  }

  const rows = rowsToObjects(await readFile(options.log, "utf8"));
  const evidence = options.fetch
    ? await fetchEvidence(rows, {
        token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "",
        fetchImpl: globalThis.fetch,
      })
    : {
        pullRequests: options.pullRequests ? indexPullRequests(JSON.parse(await readFile(options.pullRequests, "utf8"))) : {},
        pages: options.pages ? JSON.parse(await readFile(options.pages, "utf8")) : {},
      };

  const audit = auditWorkLog(rows, evidence);
  const markdown = renderAudit(audit, {
    logPath: options.log,
    checkedAt: process.env.NOW || new Date().toISOString(),
  });
  process.stdout.write(`${markdown}\n`);

  if (options.out) {
    await writeFile(options.out, `${markdown}\n`);
  }
  if (options.failOnMismatch && audit.mismatches.length > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}

function indexPullRequests(raw) {
  const indexed = {};
  for (const [url, record] of Object.entries(raw)) {
    indexed[url] = record;
    const key = normalisePullRequestUrl(url);
    if (key) indexed[key] = record;
  }
  return indexed;
}

function parseArgs(argv) {
  const options = {
    log: "",
    pullRequests: "",
    pages: "",
    out: "",
    fetch: false,
    failOnMismatch: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--fetch") {
      options.fetch = true;
    } else if (arg === "--fail-on-mismatch") {
      options.failOnMismatch = true;
    } else if (arg === "--log") {
      options.log = requiredValue(argv, (i += 1), arg);
    } else if (arg === "--pull-requests") {
      options.pullRequests = requiredValue(argv, (i += 1), arg);
    } else if (arg === "--pages") {
      options.pages = requiredValue(argv, (i += 1), arg);
    } else if (arg === "--out") {
      options.out = requiredValue(argv, (i += 1), arg);
    } else {
      throw new Error(`Unknown argument ${arg}`);
    }
  }

  return options;
}

function requiredValue(argv, index, flag) {
  const value = argv[index];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} needs a value.`);
  }
  return value;
}
