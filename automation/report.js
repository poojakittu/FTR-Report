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

async function createOutlookHtml(browser, html) {
  const emailPage = await browser.newPage();

  try {
    await emailPage.setContent(html, {
      waitUntil: "load",
      timeout: 60000
    });

    const result = await emailPage.evaluate(() => {
      // Apply explicit Outlook-friendly colours
      const styles = {
        body: {
          backgroundColor: "#EEF3F8",
          color: "#26364A",
          fontFamily: "Arial, Helvetica, sans-serif"
        },

        ".report": {
          backgroundColor: "#FFFFFF",
          color: "#26364A",
          border: "1px solid #D6E0E9"
        },

        ".hero": {
          backgroundColor: "#17365D",
          color: "#FFFFFF",
          padding: "28px 42px 25px"
        },

        ".hero h1": {
          color: "#FFFFFF",
          backgroundColor: "#17365D"
        },

        ".kicker": {
          backgroundColor: "#24476B",
          color: "#FFFFFF",
          border: "1px solid #38C3FB"
        },

        ".period": {
          backgroundColor: "#17365D",
          color: "#D9ECFF",
          fontSize: "16px",
          fontWeight: "700"
        },

        ".period strong": {
          color: "#FFFFFF"
        },

        ".content": {
          backgroundColor: "#FFFFFF",
          color: "#26364A"
        },

        ".intro": {
          color: "#26364A",
          backgroundColor: "#FFFFFF"
        },

        ".metric": {
          border: "1px solid #D8E2EC",
          textAlign: "center"
        },

        ".metric.blue": {
          backgroundColor: "#E4F3FF",
          color: "#123F66",
          border: "1px solid #8AC9F0"
        },

        ".metric.green": {
          backgroundColor: "#E2F7E9",
          color: "#126B35",
          border: "1px solid #8DD7A5"
        },

        ".metric.orange": {
          backgroundColor: "#FFF0DB",
          color: "#914000",
          border: "1px solid #F5BD7B"
        },

        ".metric .label": {
          color: "inherit",
          fontWeight: "800"
        },

        ".metric .value": {
          color: "inherit",
          fontWeight: "800"
        },

        ".metric .note": {
          color: "inherit"
        },

        ".section h2": {
          color: "#17365D"
        },

        ".section.green h2": {
          color: "#126B35"
        },

        ".section.orange h2": {
          color: "#914000"
        },

        ".hint": {
          color: "#42566B"
        },

        "table": {
          backgroundColor: "#FFFFFF",
          color: "#26364A",
          borderCollapse: "collapse"
        },

        "thead th": {
          backgroundColor: "#17365D",
          color: "#FFFFFF",
          border: "1px solid #46637C",
          fontWeight: "700"
        },

        "tbody td": {
          color: "#26364A",
          backgroundColor: "#FFFFFF",
          borderBottom: "1px solid #D8E2EC"
        },

        "tbody tr:nth-child(even) td": {
          backgroundColor: "#F1F5F9",
          color: "#26364A"
        },

        ".good": {
          backgroundColor: "#D9F5E3",
          color: "#075C2B",
          border: "1px solid #75C995"
        },

        ".mid": {
          backgroundColor: "#FFF0CC",
          color: "#814500",
          border: "1px solid #E9B95C"
        },

        ".bad": {
          backgroundColor: "#FFE2E2",
          color: "#A71919",
          border: "1px solid #E99A9A"
        },

        ".panel": {
          backgroundColor: "#FFFFFF",
          border: "1px solid #D8E2EC"
        },

        ".panel h3": {
          backgroundColor: "#EAF2F9",
          color: "#17365D"
        },

        ".performer": {
          backgroundColor: "#FFFFFF",
          color: "#26364A"
        },

        ".footer": {
          backgroundColor: "#FFFFFF",
          color: "#53677D"
        }
      };

      // Apply CSS rules and convert them into inline styles
      const styleTag = document.createElement("style");

      styleTag.textContent = Object.entries(styles)
        .map(([selector, properties]) => {
          const css = Object.entries(properties)
            .map(([key, value]) => {
              const property = key.replace(
                /[A-Z]/g,
                letter => "-" + letter.toLowerCase()
              );

              return `${property}:${value} !important;`;
            })
            .join("");

          return `${selector}{${css}}`;
        })
        .join("\n");

      document.head.appendChild(styleTag);

      // Capture computed styles and make them inline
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
        "margin",
        "border",
        "border-collapse",
        "vertical-align",
        "width",
        "max-width"
      ];

      document.querySelectorAll(
        "body, .report, .hero, .hero *, .content, .content *, table, tr, th, td, .footer"
      ).forEach(element => {
        const computed = getComputedStyle(element);

        properties.forEach(property => {
          const value = computed.getPropertyValue(property);

          if (value) {
            element.style.setProperty(property, value);
          }
        });

        const background = computed.backgroundColor;

        if (
          background &&
          background !== "rgba(0, 0, 0, 0)"
        ) {
          element.setAttribute("bgcolor", background);
        }
      });

      // Explicit final colours for important sections
      const setStyle = (selector, values) => {
        document.querySelectorAll(selector).forEach(element => {
          Object.entries(values).forEach(([key, value]) => {
            element.style.setProperty(key, value, "important");
          });
        });
      };

      setStyle(".hero", {
        "background-color": "#17365D",
        color: "#FFFFFF"
      });

      setStyle(".hero h1", {
        color: "#FFFFFF",
        "background-color": "#17365D"
      });

      setStyle(".period", {
        color: "#D9ECFF",
        "background-color": "#17365D"
      });

      setStyle(".period strong", {
        color: "#FFFFFF"
      });

      setStyle(".metric.blue", {
        "background-color": "#E4F3FF",
        color: "#123F66"
      });

      setStyle(".metric.green", {
        "background-color": "#E2F7E9",
        color: "#126B35"
      });

      setStyle(".metric.orange", {
        "background-color": "#FFF0DB",
        color: "#914000"
      });

      setStyle("thead th", {
        "background-color": "#17365D",
        color: "#FFFFFF"
      });

      setStyle(".good", {
        "background-color": "#D9F5E3",
        color: "#075C2B"
      });

      setStyle(".mid", {
        "background-color": "#FFF0CC",
        color: "#814500"
      });

      setStyle(".bad", {
        "background-color": "#FFE2E2",
        color: "#A71919"
      });

      // Remove interactive dashboard controls from email
      document.querySelectorAll(
        "button, input, select, textarea, .loading-overlay, .modal"
      ).forEach(element => element.remove());

      // Remove scripts so email remains static
      document.querySelectorAll("script").forEach(
        element => element.remove()
      );

      return "<!DOCTYPE html>\n" +
        document.documentElement.outerHTML;
    });

    return result;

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

    // Validate original report
    const html = fs.readFileSync(reportPath, "utf8");

    if (!html || html.length < 1000) {
      throw new Error("Exported HTML is empty or incomplete.");
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!value || !html.includes(value)) {
        throw new Error(
          `Export validation failed: ${key} missing.`
        );
      }
    }

    if (
      html.includes("Select a date range and load the report.")
    ) {
      throw new Error("Blank report detected.");
    }

    console.log("Original report validated.");

    // Generate Outlook-friendly coloured HTML
    const outlookHtml = await createOutlookHtml(
      browser,
      html
    );

    if (!outlookHtml || outlookHtml.length < 1000) {
      throw new Error("Outlook HTML generation failed.");
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!outlookHtml.includes(value)) {
        throw new Error(
          `Outlook report missing KPI: ${key}`
        );
      }
    }

    // Save Outlook-styled HTML to the dated report too.
    // GitHub workflow copies this file to latest-report.html afterward.
    fs.writeFileSync(reportPath, outlookHtml, "utf8");

    // Save updated email report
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

    console.log("Outlook colours applied successfully.");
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
