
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
    await page.goto(DASHBOARD_URL, {
      waitUntil: "domcontentloaded",
      timeout: 60000
    });

    await page.locator("#startDate").fill(from);
    await page.locator("#endDate").fill(to);

    // Confirm dashboard is ready for processing
    await page.locator("#processBtn").click();

    // Wait until the dashboard has finished loading data
    await page.waitForFunction(() => {
      const btn = document.querySelector("#processBtn");
      const body = document.body.innerText;

      return (
        btn &&
        !btn.disabled &&
        btn.textContent.includes("Load Report") &&
        !body.includes("Select a date range and load the report.")
      );
    }, { timeout: 180000 });

    console.log("Dashboard data loading completed.");

    // Export only after dashboard data is loaded
    const downloadPromise = page.waitForEvent("download");

    await page.locator("#exportBtn").click();

    const download = await downloadPromise;

    const reportDir = path.join(process.cwd(), "reports");
    fs.mkdirSync(reportDir, { recursive: true });

    const reportPath = path.join(
      reportDir,
      `Roche_QA_Report_${from}_to_${to}.html`
    );

    await download.saveAs(reportPath);

    // Validate exported report
    const html = fs.readFileSync(reportPath, "utf8");

    if (
      html.includes("Select a date range and load the report.")
    ) {
      throw new Error(
        "Report exported without data. Dashboard data was not populated."
      );
    }

    console.log(`Report saved successfully: ${reportPath}`);

  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error("Report generation failed:", error);
  process.exit(1);
});
