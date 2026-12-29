
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const DASHBOARD_URL =
  "https://taupe-belekoy-7a075a.netlify.app/";

function getLastWeekDates() {
  const now = new Date();
  const monday = new Date(now);
  const day = (now.getUTCDay() + 6) % 7;

  monday.setUTCDate(monday.getUTCDate() - day - 7);

  const friday = new Date(monday);
  friday.setUTCDate(monday.getUTCDate() + 4);

  return {
    from: monday.toISOString().slice(0, 10),
    to: friday.toISOString().slice(0, 10)
  };
}

async function main() {
  const { from, to } = getLastWeekDates();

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
    await page.locator("#processBtn").click();

    await page.waitForFunction(() => {
      const total = document.querySelector("#totalTasks")?.innerText.trim();
      const ftr = document.querySelector("#ftrPercent")?.innerText.trim();
      const bugs = document.querySelector("#bugRounds")?.innerText.trim();

      return (
        total &&
        /^\d/.test(total) &&
        ftr &&
        ftr.includes("%") &&
        bugs &&
        /^\d/.test(bugs)
      );
    }, { timeout: 180000 });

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

    let html = fs.readFileSync(reportPath, "utf8");

    if (!html || html.length < 1000) {
      throw new Error("Report is empty.");
    }

    // Outlook-compatible colour and formatting
    const outlookCss = `
      <style>
        body {
          background-color: #EEF3F8 !important;
          color: #26364A !important;
          font-family: Arial, Helvetica, sans-serif !important;
        }

        .report {
          background-color: #FFFFFF !important;
          color: #26364A !important;
          border: 1px solid #D6E0E9 !important;
        }

        .hero {
          background-color: #17365D !important;
          color: #FFFFFF !important;
        }

        .hero h1 {
          background-color: #17365D !important;
          color: #FFFFFF !important;
        }

        .kicker {
          background-color: #24476B !important;
          color: #FFFFFF !important;
        }

        .period {
          background-color: #17365D !important;
          color: #FFFFFF !important;
        }

        .period strong {
          color: #FFFFFF !important;
        }

        .section h2 {
          color: #17365D !important;
        }

        thead th {
          background-color: #17365D !important;
          color: #FFFFFF !important;
          border: 1px solid #46637C !important;
        }

        tbody td {
          background-color: #FFFFFF !important;
          color: #26364A !important;
          border-bottom: 1px solid #D8E2EC !important;
        }

        tbody tr:nth-child(even) td {
          background-color: #F1F5F9 !important;
          color: #26364A !important;
        }

        .metric.blue {
          background-color: #E4F3FF !important;
          color: #123F66 !important;
          border: 1px solid #8AC9F0 !important;
        }

        .metric.green {
          background-color: #E2F7E9 !important;
          color: #126B35 !important;
          border: 1px solid #8DD7A5 !important;
        }

        .metric.orange {
          background-color: #FFF0DB !important;
          color: #914000 !important;
          border: 1px solid #F5BD7B !important;
        }

        .good {
          background-color: #D9F5E3 !important;
          color: #075C2B !important;
        }

        .mid {
          background-color: #FFF0CC !important;
          color: #814500 !important;
        }

        .bad {
          background-color: #FFE2E2 !important;
          color: #A71919 !important;
        }

        .panel {
          background-color: #FFFFFF !important;
          border: 1px solid #D8E2EC !important;
        }

        .panel h3 {
          background-color: #EAF2F9 !important;
          color: #17365D !important;
        }

        .footer {
          background-color: #FFFFFF !important;
          color: #53677D !important;
        }
      </style>
    `;

    // Replace previous colour values in the complete report
    html = html
      .replace(/#103B5D/gi, "#17365D")
      .replace(/#0B456A/gi, "#24476B");

    // Insert CSS before the closing head tag
    if (/<\/head>/i.test(html)) {
      html = html.replace(
        /<\/head>/i,
        outlookCss + "</head>"
      );
    } else {
      html = outlookCss + html;
    }

    // Add inline styles and bgcolor attributes for Outlook
    const outlookPage = await browser.newPage();

    try {
      await outlookPage.setContent(html, {
        waitUntil: "load",
        timeout: 60000
      });

      html = await outlookPage.evaluate(() => {
        const rules = [
          [".hero", "#17365D", "#FFFFFF"],
          [".hero h1", "#17365D", "#FFFFFF"],
          [".kicker", "#24476B", "#FFFFFF"],
          [".period", "#17365D", "#FFFFFF"],
          ["thead th", "#17365D", "#FFFFFF"],
          [".metric.blue", "#E4F3FF", "#123F66"],
          [".metric.green", "#E2F7E9", "#126B35"],
          [".metric.orange", "#FFF0DB", "#914000"],
          [".good", "#D9F5E3", "#075C2B"],
          [".mid", "#FFF0CC", "#814500"],
          [".bad", "#FFE2E2", "#A71919"],
          [".panel h3", "#EAF2F9", "#17365D"]
        ];

        rules.forEach(([selector, bg, color]) => {
          document.querySelectorAll(selector).forEach(el => {
            el.setAttribute("bgcolor", bg);
            el.style.setProperty("background-color", bg, "important");
            el.style.setProperty("color", color, "important");
          });
        });

        document.querySelectorAll("thead th").forEach(el => {
          el.setAttribute("bgcolor", "#17365D");
          el.style.backgroundColor = "#17365D";
          el.style.color = "#FFFFFF";
        });

        document.querySelectorAll("tbody td").forEach(el => {
          el.style.color = "#26364A";
        });

        // Remove interactive elements from email
        document.querySelectorAll(
          "script, button, input, select, textarea"
        ).forEach(el => el.remove());

        return "<!DOCTYPE html>\n" +
          document.documentElement.outerHTML;
      });
    } finally {
      await outlookPage.close();
    }

    // Save both dated and latest reports with same styling
    fs.writeFileSync(reportPath, html, "utf8");

    const latestPath = path.join(
      reportDir,
      "latest-report.html"
    );

    fs.writeFileSync(latestPath, html, "utf8");

    console.log("Report generated successfully.");
    console.log("Period:", from, "to", to);
    console.log("Latest report:", latestPath);

  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error("Report generation failed:", error);
  process.exit(1);
});
