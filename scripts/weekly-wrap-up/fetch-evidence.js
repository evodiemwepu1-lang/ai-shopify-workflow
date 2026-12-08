import { normalisePullRequestUrl, pullRequestApiUrl } from "./audit.js";

// Page fetches must not send the GitHub token. Store URLs are not GitHub.
export async function fetchEvidence(rows, { token, fetchImpl }) {
  if (typeof fetchImpl !== "function") {
    throw new Error("No fetch implementation is available.");
  }

  const pullRequests = {};
  const pages = {};
  const pullUrls = unique(rows.map((row) => String(row.pull_request ?? "").trim()).filter(Boolean));
  const pageUrls = unique(
    rows
      .flatMap((row) => [row.test_theme_url, row.live_url])
      .map((value) => String(value ?? "").trim())
      .filter(Boolean),
  );

  await Promise.all(
    pullUrls.map(async (url) => {
      const key = normalisePullRequestUrl(url) || url;
      pullRequests[key] = await fetchPullRequest(url, { token, fetchImpl });
    }),
  );
  await Promise.all(
    pageUrls.map(async (url) => {
      pages[url] = await fetchPage(url, fetchImpl);
    }),
  );

  return { pullRequests, pages };
}

async function fetchPullRequest(url, { token, fetchImpl }) {
  const apiUrl = pullRequestApiUrl(url);
  if (!apiUrl) {
    return { state: "", merged: false, error: "Pull request URL is not a github.com pull link." };
  }
  if (!token) {
    return { state: "", merged: false, error: "Set GITHUB_TOKEN to read pull requests." };
  }

  const response = await fetchImpl(apiUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "ai-shopify-workflow",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    return { state: "", merged: false, error: `GitHub returned a non-JSON response (${response.status}).` };
  }
  if (!response.ok) {
    return { state: "", merged: false, error: payload.message || `HTTP ${response.status}` };
  }
  return { state: String(payload.state ?? ""), merged: Boolean(payload.merged) };
}

async function fetchPage(url, fetchImpl) {
  try {
    const response = await fetchImpl(url, {
      redirect: "follow",
      headers: { "User-Agent": "ai-shopify-workflow" },
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.text();
    return { status: response.status, body };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { status: 0, body: "", error: message };
  }
}

function unique(values) {
  return [...new Set(values)];
}
