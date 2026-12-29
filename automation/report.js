
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const DASHBOARD_URL =
  "https://taupe-belekoy-7a075a.netlify.app/";

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function getLastWeekDates() {
  const now = new Date();
  const monday = new Date(now);
  const day = (now.getUTCDay() + 6) % 7;

  monday.setUTCDate(monday.getUTCDate() - day - 7);

  const friday = new Date(monday);
  friday.setUTCDate(monday.getUTCDate() + 4);

  return {
    from: isoDate(monday),
    to: isoDate(friday)
  };
}

// Convert important CSS properties into inline styles
async function makeOutlookCompatible(browser, html) {
  const emailPage = await browser.newPage();

  try {
    await emailPage.setContent(html, {
      waitUntil: "load",
      timeout: 60000
    });

    const emailHtml = await emailPage.evaluate(() => {
      const properties = [
        "color",
        "background-color",
        "font-family",
        "font-size",
        "font-weight",
        "font-style",
        "text-align",
        "text-decoration",
        "line-height",
        "padding",
        "padding-top",
        "padding-right",
        "padding-bottom",
        "padding-left",
        "margin",
        "border",
        "border-top",
        "border-right",
        "border-bottom",
        "border-left",
        "border-collapse",
        "border-spacing",
        "border-radius",
        "vertical-align",
        "width",
        "max-width",
        "min-width",
        "height",
        "white-space"
      ];

      const elements = document.querySelectorAll("*");

      elements.forEach(element => {
        const computed = window.getComputedStyle(element);

        properties.forEach(property => {
          const value = computed.getPropertyValue(property);

          if (
            value &&
            value !== "initial" &&
            value !== "unset"
          ) {
            if (
              property === "background-color" &&
              (
                value === "rgba(0, 0, 0, 0)" ||
                value === "transparent"
              )
            ) {
              return;
            }

            element.style.setProperty(property, value);
          }
        });

        // Add legacy background attributes for Outlook
        const tag = element.tagName.toLowerCase();

        if (
          ["body", "table", "td", "th"].includes(tag)
        ) {
          const bg = computed.backgroundColor;

          if (
            bg &&
            bg !== "rgba(0, 0, 0, 0)" &&
            bg !== "transparent"
          ) {
            element.setAttribute("bgcolor", bg);
          }
        }
      });

      return "<!DOCTYPE html>\n" +
        document.documentElement.outerHTML;
    });

    return emailHtml;

  } finally {
    await emailPage.close();
  }
}

async function main() {
  const { from, to } = getLastWeekDates();

  console.log(`Generating report: ${from} to ${to}`);

  const browser = await chromium.launch({
    headless: true
  });

  const page = await browser.newPage({
    acceptDownloads: true
  });

  try {
    page.on("pageerror", error => {
      console.error("Dashboard page error:", error.message);
    });

    await page.goto(DASHBOARD_URL, {
      waitUntil: "domcontentloaded",
      timeout: 60000
    });

    await page.locator("#startDate").fill(from);
    await page.locator("#endDate").fill(to);

    console.log("Loading dashboard data...");

    await page.locator("#processBtn").click();

    await page.waitForFunction(() => {
      const btn = document.querySelector("#processBtn");

      const totalTasks =
        document.querySelector("#totalTasks")?.innerText.trim() || "";

      const ftrPercent =
        document.querySelector("#ftrPercent")?.innerText.trim() || "";

      const bugRounds =
        document.querySelector("#bugRounds")?.innerText.trim() || "";

      const weeklyRows =
        document.querySelectorAll("#weeklyRows tr").length;

      const assetRows =
        document.querySelectorAll("#assetRows tr").length;

      const validNumber = value =>
        /^\d[\d,]*$/.test(value);

      return (
        btn &&
        !btn.disabled &&
        btn.textContent.includes("Load Report") &&
        validNumber(totalTasks) &&
        ftrPercent.includes("%") &&
        validNumber(bugRounds) &&
        (weeklyRows > 0 || assetRows > 0)
      );
    }, { timeout: 180000 });

    console.log("Dashboard data verified.");

    const kpis = await page.evaluate(() => ({
      totalTasks:
        document.querySelector("#totalTasks")?.innerText.trim(),

      ftrPercent:
        document.querySelector("#ftrPercent")?.innerText.trim(),

      bugRounds:
        document.querySelector("#bugRounds")?.innerText.trim()
    }));

    console.log("Report KPIs:", kpis);

    const downloadPromise = page.waitForEvent("download", {
      timeout: 60000
    });

    await page.locator("#exportBtn").click();

    const download = await downloadPromise;

    const reportDir = path.join(process.cwd(), "reports");

    fs.mkdirSync(reportDir, { recursive: true });

    const reportPath = path.join(
      reportDir,
      `Roche_QA_Report_${from}_to_${to}.html`
    );

    await download.saveAs(reportPath);

    // Validate original downloaded report
    const html = fs.readFileSync(reportPath, "utf8");

    if (!html || html.length < 1000) {
      throw new Error("Exported HTML is empty or incomplete.");
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!value || !html.includes(value)) {
        throw new Error(
          `Export validation failed: ${key} is missing.`
        );
      }
    }

    if (
      html.includes("Select a date range and load the report.")
    ) {
      throw new Error("Blank report detected. Export cancelled.");
    }

    console.log("Original report validated successfully.");

    // Create Outlook-compatible HTML
    const outlookHtml = await makeOutlookCompatible(
      browser,
      html
    );

    if (!outlookHtml || outlookHtml.length < 1000) {
      throw new Error("Outlook HTML conversion failed.");
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!outlookHtml.includes(value)) {
        throw new Error(
          `Outlook report validation failed: ${key} missing.`
        );
      }
    }

    console.log("Outlook-compatible styling applied.");

    // Save email-compatible report as latest report
    const latestReportPath = path.join(
      reportDir,
      "latest-report.html"
    );

    fs.writeFileSync(
      latestReportPath,
      outlookHtml,
      "utf8"
    );

    const latestHtml = fs.readFileSync(
      latestReportPath,
      "utf8"
    );

    if (latestHtml !== outlookHtml) {
      throw new Error("Latest report verification failed.");
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!latestHtml.includes(value)) {
        throw new Error(
          `Latest report validation failed: ${key} missing.`
        );
      }
    }

    console.log("Latest report updated successfully.");
    console.log(`Original report: ${reportPath}`);
    console.log(`Email report: ${latestReportPath}`);
    console.log(`Report size: ${latestHtml.length} characters`);

  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error("Report generation failed:", error);
  process.exit(1);
});
