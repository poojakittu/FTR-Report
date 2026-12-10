
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const axios = require("axios");

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json());

const PORT = Number(process.env.PORT || 3000);

const JIRA_BASE_URL = (process.env.JIRA_BASE_URL || "").replace(/\/+$/, "");
const JIRA_TOKEN = process.env.JIRA_PAT || "";
const PROJECT_KEY = process.env.JIRA_PROJECT_KEY || "PRDHSPOCRDP";

// CONFIRMED JIRA FIELD IDs
const DUE_DATE_TIME_FIELD_ID = process.env.DUE_DATE_TIME_FIELD_ID || "customfield_19101";
const EXPECTED_DELIVERY_FIELD_ID = process.env.EXPECTED_DELIVERY_FIELD_ID || "customfield_18643";
const QA_FIELD_ID = process.env.QA_FIELD_ID || "customfield_18658";
const ASSET_TYPE_FIELD_ID = process.env.ASSET_TYPE_FIELD_ID || "customfield_18684";
const FORMAT_TYPE_FIELD_ID = process.env.FORMAT_TYPE_FIELD_ID || "customfield_18666";
const PRIMARY_DEVELOPER_FIELD_ID = process.env.PRIMARY_DEVELOPER_FIELD_ID || "customfield_16753";
const APPROVED_BY_FIELD_ID = process.env.APPROVED_BY_FIELD_ID || "customfield_11911";

let TASK_TYPE_FIELD_ID = process.env.TASK_TYPE_FIELD_ID || "";

// PERFORMANCE SETTINGS
const ISSUE_CACHE_MS = 2 * 60 * 1000;
const CHANGELOG_CACHE_MS = 10 * 60 * 1000;
const REPORT_CACHE_MS = 2 * 60 * 1000;
const CHANGELOG_CONCURRENCY = 10;

const changelogCache = new Map();
const reportCache = new Map();

let issueCache = {
  key: "",
  expiresAt: 0,
  data: null
};

function getCachedValue(cache, key) {
  const entry = cache.get(key);
  if (!entry) return null;

  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }

  return entry.value;
}

function setCachedValue(cache, key, value, ttl) {
  cache.set(key, {
    value,
    expiresAt: Date.now() + ttl
  });

  if (cache.size > 500) {
    const oldestKey = cache.keys().next().value;
    cache.delete(oldestKey);
  }
}

// JIRA CONNECTION
const jira = axios.create({
  baseURL: `${JIRA_BASE_URL}/rest/api/2`,
  timeout: 60000,
  headers: {
    Authorization: `Bearer ${JIRA_TOKEN}`,
    Accept: "application/json"
  }
});

// CONFIG CHECK
function ensureConfig(req, res, next) {
  if (!JIRA_BASE_URL || !JIRA_TOKEN) {
    return res.status(500).json({
      success: false,
      error: "Jira connection is not configured"
    });
  }

  next();
}

// ERROR HANDLER
function sendJiraError(res, error) {
  console.error(
    "JIRA ERROR:",
    error.response?.data || error.message
  );

  res.status(error.response?.status || 500).json({
    success: false,
    error: "Jira API request failed",
    details: error.response?.data || error.message
  });
}

// FIELD VALUE HELPER
function getJiraFieldDisplayValue(value) {
  if (value == null || value === "") return "";

  if (Array.isArray(value)) {
    return value
      .map(getJiraFieldDisplayValue)
      .filter(Boolean)
      .join(", ");
  }

  if (typeof value === "object") {
    return (
      value.displayName ||
      value.value ||
      value.name ||
      value.emailAddress ||
      value.key ||
      ""
    );
  }

  return String(value).trim();
}

// DATE VALUE HELPER
function getJiraDateFieldValue(value) {
  if (value == null || value === "") return null;

  if (typeof value === "object") {
    value =
      value.value ||
      value.iso8601 ||
      value.date ||
      value.datetime ||
      "";
  }

  return String(value).trim() || null;
}

// AUTO DETECT TASK TYPE FIELD
async function autoDetectTaskTypeField() {
  if (TASK_TYPE_FIELD_ID) return TASK_TYPE_FIELD_ID;

  try {
    const response = await jira.get("/field");

    const match = (response.data || []).find(field =>
      /^task\s*type$/i.test(String(field.name || "").trim())
    );

    if (match) {
      TASK_TYPE_FIELD_ID = match.id;
      console.log("Task Type field detected:", TASK_TYPE_FIELD_ID);
    }
  } catch (error) {
    console.warn("Task Type detection:", error.message);
  }

  return TASK_TYPE_FIELD_ID;
}

// JQL ESCAPE
function escapeJql(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
}

// BUILD JQL
function buildJql(query = {}) {
  const clauses = [
    `project = "${escapeJql(PROJECT_KEY)}"`
  ];

  if (query.from) {
    clauses.push(`created >= "${escapeJql(query.from)}"`);
  }

  if (query.to) {
    clauses.push(`created < "${escapeJql(query.to)}"`);
  }

  if (query.status) {
    clauses.push(`status = "${escapeJql(query.status)}"`);
  }

  if (query.issueType) {
    clauses.push(`issuetype = "${escapeJql(query.issueType)}"`);
  }

  if (query.priority) {
    clauses.push(`priority = "${escapeJql(query.priority)}"`);
  }

  if (query.assignee) {
    clauses.push(`assignee = "${escapeJql(query.assignee)}"`);
  }

  if (query.search) {
    clauses.push(`text ~ "${escapeJql(query.search)}"`);
  }

  return clauses.join(" AND ") + " ORDER BY created DESC";
}

// FETCH ALL JIRA ISSUES
async function getAllIssues(jql) {
  await autoDetectTaskTypeField();

  const allIssues = [];
  let startAt = 0;
  const maxResults = 100;

  const selectedFields = [...new Set([
    "summary",
    "issuetype",
    "status",
    "priority",
    "assignee",
    "reporter",
    "created",
    "updated",
    "resolutiondate",
    "duedate",
    DUE_DATE_TIME_FIELD_ID,
    EXPECTED_DELIVERY_FIELD_ID,
    QA_FIELD_ID,
    ASSET_TYPE_FIELD_ID,
    FORMAT_TYPE_FIELD_ID,
    PRIMARY_DEVELOPER_FIELD_ID,
    APPROVED_BY_FIELD_ID,
    TASK_TYPE_FIELD_ID
  ].filter(Boolean))].join(",");

  while (true) {
    const response = await jira.get("/search", {
      params: {
        jql,
        startAt,
        maxResults,
        fields: selectedFields
      }
    });

    const data = response.data || {};
    const issues = data.issues || [];

    allIssues.push(...issues);
    startAt += issues.length;

    if (issues.length === 0 || startAt >= (data.total || 0)) {
      break;
    }
  }

  return allIssues;
}

// NORMALIZE ISSUE
function normalizeIssue(issue) {
  const f = issue.fields || {};

  const dueDateTime = getJiraDateFieldValue(
    f[DUE_DATE_TIME_FIELD_ID]
  );

  const cleanDueDate = getJiraDateFieldValue(f.duedate);

  const expectedDeliveryDate = getJiraDateFieldValue(
    f[EXPECTED_DELIVERY_FIELD_ID]
  );

  const primaryDeveloper =
    getJiraFieldDisplayValue(f[PRIMARY_DEVELOPER_FIELD_ID]) || "Not Set";

  const qa =
    getJiraFieldDisplayValue(f[QA_FIELD_ID]) || "Not Set";

  const assetType =
    getJiraFieldDisplayValue(f[ASSET_TYPE_FIELD_ID]) || "Not Set";

  const formatType =
    getJiraFieldDisplayValue(f[FORMAT_TYPE_FIELD_ID]) || "Not Set";

  const taskType =
    getJiraFieldDisplayValue(f[TASK_TYPE_FIELD_ID]) || "Not Set";

  const approvedBy =
    getJiraFieldDisplayValue(f[APPROVED_BY_FIELD_ID]) || "Not Set";

  return {
    id: issue.id,
    key: issue.key,
    summary: f.summary || "",
    issueType: f.issuetype?.name || "",
    taskType,
    status: f.status?.name || "",
    priority: f.priority?.name || "",
    resolution: f.resolution?.name || "",

    assignee: f.assignee?.displayName || "Unassigned",

    assigneeAccount:
      f.assignee?.accountId ||
      f.assignee?.name ||
      "",

    reporter: f.reporter?.displayName || "Not Set",

    qa,
    primaryDeveloper,
    approvedBy,
    assetType,
    formatType,

    created: f.created || null,
    updated: f.updated || null,
    resolved: f.resolutiondate || null,

    dueDateTime,
    dueDate: cleanDueDate,
    expectedDeliveryDate,
    proposedDeliveryDate: expectedDeliveryDate,

    timeSpentSeconds: f.timespent || 0,
    originalEstimateSeconds: f.timeoriginalestimate || 0,

    url: `${JIRA_BASE_URL}/browse/${issue.key}`,

    fields: f
  };
}

// HEALTH API
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    service: "Jira QA Dashboard API",
    project: PROJECT_KEY,
    jiraConfigured: Boolean(JIRA_BASE_URL && JIRA_TOKEN),
    dueDateTimeFieldId: DUE_DATE_TIME_FIELD_ID,
    proposedDeliveryFieldId: EXPECTED_DELIVERY_FIELD_ID,
    formatTypeFieldId: FORMAT_TYPE_FIELD_ID,
    primaryDeveloperFieldId: PRIMARY_DEVELOPER_FIELD_ID,
    assetTypeFieldId: ASSET_TYPE_FIELD_ID,
    qaFieldId: QA_FIELD_ID,
    taskTypeFieldId: TASK_TYPE_FIELD_ID,
    approvedByFieldId: APPROVED_BY_FIELD_ID
  });
});

// ALL JIRA FIELDS API
app.get("/api/fields", ensureConfig, async (req, res) => {
  try {
    const response = await jira.get("/field");

    const fields = (response.data || []).map(field => ({
      id: field.id,
      name: field.name,
      custom: Boolean(field.custom),
      schema: field.schema || null
    }));

    res.json({
      success: true,

      dueDateTimeField: fields.find(
        f => f.id === DUE_DATE_TIME_FIELD_ID
      ) || null,

      proposedDeliveryField: fields.find(
        f => f.id === EXPECTED_DELIVERY_FIELD_ID
      ) || null,

      primaryDeveloperField: fields.find(
        f => f.id === PRIMARY_DEVELOPER_FIELD_ID
      ) || null,

      formatTypeField: fields.find(
        f => f.id === FORMAT_TYPE_FIELD_ID
      ) || null,

      approvedByField: fields.find(
        f => f.id === APPROVED_BY_FIELD_ID
      ) || null,

      taskTypeField: fields.find(
        f => f.id === TASK_TYPE_FIELD_ID
      ) || null,

      dateFields: fields.filter(f =>
        /date|time|delivery|due/i.test(f.name || "")
      ),

      fields
    });
  } catch (error) {
    sendJiraError(res, error);
  }
});

// ALL ISSUES API
app.get("/api/issues", ensureConfig, async (req, res) => {
  try {
    const jql = buildJql(req.query);

    const forceRefresh =
      String(req.query.refresh || "").toLowerCase() === "true";

    let rawIssues;

    if (
      !forceRefresh &&
      issueCache.key === jql &&
      issueCache.expiresAt > Date.now()
    ) {
      rawIssues = issueCache.data;
    } else {
      rawIssues = await getAllIssues(jql);

      issueCache = {
        key: jql,
        expiresAt: Date.now() + ISSUE_CACHE_MS,
        data: rawIssues
      };
    }

    const issues = rawIssues.map(normalizeIssue);

    res.json({
      success: true,
      project: PROJECT_KEY,
      count: issues.length,
      jql,
      dueDateTimeFieldId: DUE_DATE_TIME_FIELD_ID,
      proposedDeliveryFieldId: EXPECTED_DELIVERY_FIELD_ID,

      primaryDeveloperStats: {
        populated: issues.filter(
          x => x.primaryDeveloper !== "Not Set"
        ).length,

        notSet: issues.filter(
          x => x.primaryDeveloper === "Not Set"
        ).length
      },

      issues
    });
  } catch (error) {
    sendJiraError(res, error);
  }
});

// CHANGELOG HELPER WITH CACHE
async function getAllIssueChangelog(issueKey) {
  const cached = getCachedValue(changelogCache, issueKey);
  if (cached) return cached;

  const response = await jira.get(
    `/issue/${encodeURIComponent(issueKey)}`,
    {
      params: {
        expand: "changelog",
        fields: "summary,status"
      }
    }
  );

  const changelog = response.data?.changelog || {};
  const histories = changelog.histories || [];

  setCachedValue(
    changelogCache,
    issueKey,
    histories,
    CHANGELOG_CACHE_MS
  );

  return histories;
}

// DATE RANGE HELPER
function isDateInRange(value, from, to) {
  const date = String(value || "").slice(0, 10);
  return Boolean(date && date >= from && date <= to);
}

// DATE VALIDATION
function validateDateRange(from, to) {
  const validDate = /^\d{4}-\d{2}-\d{2}$/;

  if (!validDate.test(from) || !validDate.test(to)) {
    return "Please provide valid Start Date and End Date in YYYY-MM-DD format.";
  }

  if (from > to) {
    return "Start Date cannot be after End Date.";
  }

  return null;
}

// FTR TRANSITION REPORT API
app.get("/api/ftr-transition-report", ensureConfig, async (req, res) => {
  try {
    const from = String(req.query.from || "").trim();
    const to = String(req.query.to || "").trim();

    const validationError = validateDateRange(from, to);

    if (validationError) {
      return res.status(400).json({
        success: false,
        error: validationError
      });
    }

    const reportCacheKey = `ftr:${from}:${to}`;
    const cachedReport = getCachedValue(reportCache, reportCacheKey);

    if (cachedReport) {
      return res.json({ ...cachedReport, cached: true });
    }

    const jql =
      `project = "${escapeJql(PROJECT_KEY)}" ` +
      `AND status CHANGED FROM "In Production" TO "Ready for Internal Review" ` +
      `DURING ("${from}", "${to}") ORDER BY updated DESC`;

    const candidateIssues = await getAllIssues(jql);

    const results = [];
    let nextIndex = 0;

    async function worker() {
      while (nextIndex < candidateIssues.length) {
        const issue = candidateIssues[nextIndex++];
        const histories = await getAllIssueChangelog(issue.key);
        const normalized = normalizeIssue(issue);

        for (const history of histories) {
          const created = history.created || null;

          if (!created || !isDateInRange(created, from, to)) {
            continue;
          }

          for (const item of history.items || []) {
            if (
              String(item.field || "").toLowerCase() === "status" &&
              String(item.fromString || "").trim().toLowerCase() === "in production" &&
              String(item.toString || "").trim().toLowerCase() === "ready for internal review"
            ) {
              results.push({
                ...normalized,
                transitionDate: created,
                fromStatus: item.fromString,
                toStatus: item.toString,

                transitionedBy:
                  history.author?.displayName ||
                  history.author?.name ||
                  "Not available"
              });
            }
          }
        }
      }
    }

    await Promise.all(
      Array.from(
        {
          length: Math.min(
            CHANGELOG_CONCURRENCY,
            candidateIssues.length
          )
        },
        () => worker()
      )
    );

    results.sort(
      (a, b) => new Date(a.transitionDate) - new Date(b.transitionDate)
    );

    const payload = {
      success: true,
      project: PROJECT_KEY,
      from,
      to,
      fromStatus: "In Production",
      toStatus: "Ready for Internal Review",
      count: results.length,
      uniqueIssueCount: new Set(results.map(x => x.key)).size,
      issues: results
    };

    setCachedValue(
      reportCache,
      reportCacheKey,
      payload,
      REPORT_CACHE_MS
    );

    res.json(payload);
  } catch (error) {
    sendJiraError(res, error);
  }
});

// BUG ST TRANSITION REPORT API
app.get("/api/bugst-transition-report", ensureConfig, async (req, res) => {
  try {
    await autoDetectTaskTypeField();

    if (!TASK_TYPE_FIELD_ID) {
      return res.status(400).json({
        success: false,
        error: "Task Type field ID is missing. Please configure TASK_TYPE_FIELD_ID."
      });
    }

    const from = String(req.query.from || "").trim();
    const to = String(req.query.to || "").trim();

    const validationError = validateDateRange(from, to);

    if (validationError) {
      return res.status(400).json({
        success: false,
        error: validationError
      });
    }

    const reportCacheKey = `bugst:${from}:${to}`;
    const cachedReport = getCachedValue(reportCache, reportCacheKey);

    if (cachedReport) {
      return res.json({ ...cachedReport, cached: true });
    }

    const jql =
      `project = "${escapeJql(PROJECT_KEY)}" ` +
      `AND status CHANGED FROM "In Progress" TO "In Review" ` +
      `DURING ("${from}", "${to}") ORDER BY updated DESC`;

    const candidateIssues = await getAllIssues(jql);

    const results = [];
    let nextIndex = 0;

    async function worker() {
      while (nextIndex < candidateIssues.length) {
        const issue = candidateIssues[nextIndex++];
        const normalized = normalizeIssue(issue);

        if (
          String(normalized.issueType || "").trim().toLowerCase() !== "bug st"
        ) {
          continue;
        }

        const histories = await getAllIssueChangelog(issue.key);

        for (const history of histories) {
          const created = history.created || null;

          if (!created || !isDateInRange(created, from, to)) {
            continue;
          }

          for (const item of history.items || []) {
            const isCorrectTransition =
              String(item.field || "").toLowerCase() === "status" &&
              String(item.fromString || "").trim().toLowerCase() === "in progress" &&
              String(item.toString || "").trim().toLowerCase() === "in review";

            if (!isCorrectTransition) continue;

            results.push({
              ...normalized,
              fromStatus: item.fromString,
              toStatus: item.toString,
              transitionDate: created,

              transitionedBy:
                history.author?.displayName ||
                history.author?.name ||
                "Not available",

              approvedBy: normalized.approvedBy || "Not Set"
            });
          }
        }
      }
    }

    await Promise.all(
      Array.from(
        {
          length: Math.min(
            CHANGELOG_CONCURRENCY,
            candidateIssues.length
          )
        },
        () => worker()
      )
    );

    results.sort(
      (a, b) => new Date(a.transitionDate) - new Date(b.transitionDate)
    );

    const personWiseCount = {};

    results.forEach(issue => {
      const person = issue.approvedBy || "Not Set";
      personWiseCount[person] = (personWiseCount[person] || 0) + 1;
    });

    const payload = {
      success: true,
      project: PROJECT_KEY,
      report: "Bug ST In Progress to In Review",
      from,
      to,
      taskType: "Bug ST",
      taskTypeFieldId: TASK_TYPE_FIELD_ID,
      approvedByFieldId: APPROVED_BY_FIELD_ID,
      fromStatus: "In Progress",
      toStatus: "In Review",
      totalTransitions: results.length,
      uniqueTasks: new Set(results.map(x => x.key)).size,
      personWiseCount,
      issues: results
    };

    setCachedValue(
      reportCache,
      reportCacheKey,
      payload,
      REPORT_CACHE_MS
    );

    res.json(payload);
  } catch (error) {
    sendJiraError(res, error);
  }
});

// DEVELOPER CHECK API
app.get("/api/developer-check", ensureConfig, async (req, res) => {
  try {
    const rawIssues = await getAllIssues(buildJql(req.query));

    const issues = rawIssues.map(issue => {
      const fields = issue.fields || {};

      return {
        key: issue.key,
        summary: fields.summary || "",

        primaryDeveloper:
          getJiraFieldDisplayValue(
            fields[PRIMARY_DEVELOPER_FIELD_ID]
          ) || "Not Set"
      };
    });

    res.json({
      success: true,
      fieldId: PRIMARY_DEVELOPER_FIELD_ID,
      totalIssues: issues.length,
      issues
    });
  } catch (error) {
    sendJiraError(res, error);
  }
});

// DUE DATE DEBUG API
app.get(
  "/api/due-date-debug/:issueKey",
  ensureConfig,
  async (req, res) => {
    try {
      const issueKey = req.params.issueKey;

      const [issueResponse, fieldResponse] = await Promise.all([
        jira.get(
          `/issue/${encodeURIComponent(issueKey)}`,
          { params: { fields: "*all" } }
        ),

        jira.get("/field")
      ]);

      const fields = issueResponse.data.fields || {};
      const allFields = fieldResponse.data || [];

      const dateRelatedFields = allFields
        .filter(field =>
          /due|delivery|date|time/i.test(String(field.name || ""))
        )
        .map(field => ({
          id: field.id,
          name: field.name,
          value: fields[field.id] ?? null,
          schema: field.schema || null
        }))
        .filter(field =>
          field.value !== null && field.value !== ""
        );

      res.json({
        success: true,
        issueKey,
        summary: fields.summary || "",
        status: fields.status?.name || "",
        selectedDueDateFieldId: DUE_DATE_TIME_FIELD_ID,
        selectedDueDateValue: fields[DUE_DATE_TIME_FIELD_ID] ?? null,
        standardDueDate: fields.duedate ?? null,
        proposedDeliveryDate: fields[EXPECTED_DELIVERY_FIELD_ID] ?? null,
        dateRelatedFields
      });
    } catch (error) {
      sendJiraError(res, error);
    }
  }
);

// DUE TASKS API
app.get("/api/due-tasks", ensureConfig, async (req, res) => {
  try {
    const rawIssues = await getAllIssues(buildJql(req.query));

    const issues = rawIssues
      .map(normalizeIssue)
      .filter(issue => issue.dueDateTime);

    res.json({
      success: true,
      count: issues.length,
      dueDateField: DUE_DATE_TIME_FIELD_ID,
      issues
    });
  } catch (error) {
    sendJiraError(res, error);
  }
});

// BUG ST API - EXISTING
app.get("/api/bugst-check", ensureConfig, async (req, res) => {
  try {
    const rawIssues = await getAllIssues(buildJql(req.query));

    const issues = rawIssues
      .map(normalizeIssue)
      .filter(issue =>
        String(issue.taskType || "").trim().toLowerCase() === "bug st"
      );

    const developerWiseCount = {};

    issues.forEach(issue => {
      const developer = issue.approvedBy || "Not Set";

      developerWiseCount[developer] =
        (developerWiseCount[developer] || 0) + 1;
    });

    res.json({
      success: true,
      totalProjectIssues: rawIssues.length,
      bugStCount: issues.length,
      developerWiseCount,
      issues
    });
  } catch (error) {
    sendJiraError(res, error);
  }
});

// START SERVER
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Jira QA Dashboard API running on port ${PORT}`);
  console.log(`Project: ${PROJECT_KEY}`);
  console.log(`Actual Due Date/Time field: ${DUE_DATE_TIME_FIELD_ID}`);
  console.log(`Proposed Delivery Date field: ${EXPECTED_DELIVERY_FIELD_ID}`);
  console.log(`Format Type field: ${FORMAT_TYPE_FIELD_ID}`);
  console.log(`Approved By field: ${APPROVED_BY_FIELD_ID}`);
  console.log(`Task Type field: ${TASK_TYPE_FIELD_ID || "Auto Detect"}`);
});
