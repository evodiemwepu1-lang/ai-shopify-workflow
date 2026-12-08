export const PROJECT_ITEMS_QUERY = `query ($projectId: ID!, $cursor: String, $statusField: String!) {
  node(id: $projectId) {
    __typename
    ... on ProjectV2 {
      title
      url
      items(first: 50, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          id
          isArchived
          type
          content {
            __typename
            ... on Issue {
              number
              title
              url
            }
            ... on PullRequest {
              number
              title
              url
            }
            ... on DraftIssue {
              title
            }
          }
          status: fieldValueByName(name: $statusField) {
            __typename
            ... on ProjectV2ItemFieldSingleSelectValue {
              name
              updatedAt
            }
          }
        }
      }
    }
  }
}`;

const MAX_PAGES = 40;

export async function fetchProject({
  projectId,
  token,
  statusField = "Status",
  endpoint = "https://api.github.com/graphql",
  fetchImpl = globalThis.fetch,
}) {
  if (!projectId) {
    throw new Error("Set PROJECT_NODE_ID to the project node id (PVT_...).");
  }
  if (!token) {
    throw new Error("Set GITHUB_TOKEN to a token that can read the project.");
  }
  if (typeof fetchImpl !== "function") {
    throw new Error("No fetch implementation is available.");
  }

  const items = [];
  let project = null;
  let cursor = null;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const payload = await request(fetchImpl, endpoint, token, {
      query: PROJECT_ITEMS_QUERY,
      variables: {
        projectId,
        cursor,
        statusField,
      },
    });

    const node = payload?.data?.node;
    if (!node || node.__typename !== "ProjectV2") {
      throw new Error(
        "GitHub did not return a Project. Check PROJECT_NODE_ID and that the token can read it.",
      );
    }

    project = { title: node.title ?? "Untitled project", url: node.url ?? "" };
    const connection = node.items;
    for (const item of connection?.nodes ?? []) {
      if (item) items.push(mapNode(item));
    }

    if (!connection?.pageInfo?.hasNextPage) {
      return { project, items };
    }
    cursor = connection.pageInfo.endCursor;
    if (!cursor) {
      throw new Error("GitHub returned another page without a cursor.");
    }
  }

  throw new Error(`Stopped after ${MAX_PAGES} pages. Narrow the project or raise the page cap.`);
}

export function mapNode(node) {
  const content = node.content ?? {};
  const status = node.status?.__typename === "ProjectV2ItemFieldSingleSelectValue" ? node.status : null;
  const title = content.title?.trim() || "Untitled item";
  const number = Number.isInteger(content.number) ? content.number : null;

  return {
    id: node.id ?? "",
    archived: Boolean(node.isArchived),
    type: content.__typename || node.type || "",
    number,
    title,
    url: content.url || "",
    status: status?.name?.trim() || "",
    statusUpdatedAt: status?.updatedAt || "",
  };
}

async function request(fetchImpl, endpoint, token, body) {
  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "ai-shopify-workflow",
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`GitHub returned a non-JSON response (${response.status}).`);
  }

  if (!response.ok) {
    const message = payload?.message || `GitHub request failed (${response.status}).`;
    throw new Error(message);
  }
  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    throw new Error(payload.errors.map((error) => error.message).filter(Boolean).join("; "));
  }
  return payload;
}
