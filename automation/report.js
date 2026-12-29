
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

  monday.setUTCDate(now.getUTCDate() - day - 7);

  const friday = new Date(monday);
  friday.setUTCDate(monday.getUTCDate() + 4);

  return {
    from: isoDate(monday),
    to: isoDate(friday)
  };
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

    // Wait until actual dashboard data is populated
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

    // Capture dashboard KPI values
    const kpis = await page.evaluate(() => ({
      totalTasks:
        document.querySelector("#totalTasks")?.innerText.trim(),

      ftrPercent:
        document.querySelector("#ftrPercent")?.innerText.trim(),

      bugRounds:
        document.querySelector("#bugRounds")?.innerText.trim()
    }));

    console.log("Report KPIs:", kpis);

    // Download populated HTML report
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

    // Validate downloaded HTML
    const html = fs.readFileSync(reportPath, "utf8");

    if (!html || html.length < 1000) {
      throw new Error(
        "Exported HTML is empty or incomplete."
      );
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!value || !html.includes(value)) {
        throw new Error(
          `Export validation failed: ${key} is missing from HTML.`
        );
      }
    }

    if (
      html.includes("Select a date range and load the report.")
    ) {
      throw new Error(
        "Blank report detected. Export cancelled."
      );
    }

    console.log("Populated report validated successfully.");

    // Copy the exact downloaded report to latest-report.html
    const latestReportPath = path.join(
      reportDir,
      "latest-report.html"
    );

    fs.copyFileSync(reportPath, latestReportPath);

    // Verify both reports have identical content
    const latestHtml = fs.readFileSync(
      latestReportPath,
      "utf8"
    );

    if (latestHtml !== html) {
      throw new Error(
        "Latest report copy verification failed."
      );
    }

    // Final KPI verification in latest report
    for (const [key, value] of Object.entries(kpis)) {
      if (!latestHtml.includes(value)) {
        throw new Error(
          `Latest report validation failed: ${key} missing.`
        );
      }
    }

    console.log("Latest report updated successfully.");
    console.log(`Report saved: ${reportPath}`);
    console.log(`Latest report: ${latestReportPath}`);
    console.log(`Report size: ${latestHtml.length} characters`);

  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error("Report generation failed:", error);
  process.exit(1);
});
