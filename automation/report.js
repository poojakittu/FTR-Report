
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
  const day = (monday.getUTCDay() + 6) % 7;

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

    return await emailPage.evaluate(() => {
      const GREY = "#5B6573";
      const NAVY = "#103B5D";

      const styles = {
        body: {
          "background-color": "#EEF3F8",
          color: "#26364A",
          "font-family": "Arial, Helvetica, sans-serif"
        },

        ".report": {
          "background-color": "#FFFFFF",
          color: "#26364A",
          border: "2px solid #AAB7C5"
        },

        ".hero": {
          "background-color": NAVY,
          color: GREY,
          padding: "28px 42px 25px",
          border: "2px solid #71869A"
        },

        ".hero h1": {
          "background-color": NAVY,
          color: GREY
        },

        ".kicker": {
          "background-color": "#0B456A",
          color: GREY,
          border: "2px solid #38C3FB"
        },

        ".period": {
          "background-color": NAVY,
          color: GREY,
          "font-size": "16px",
          "font-weight": "700"
        },

        ".period strong": {
          color: GREY
        },

        ".content": {
          "background-color": "#FFFFFF",
          color: "#26364A"
        },

        ".intro": {
          color: "#26364A",
          "background-color": "#FFFFFF"
        },

        ".metric": {
          border: "2px solid #AAB7C5",
          "text-align": "center"
        },

        ".metric.blue": {
          "background-color": "#E4F3FF",
          color: "#123F66",
          border: "2px solid #72B8E5"
        },

        ".metric.green": {
          "background-color": "#E2F7E9",
          color: "#126B35",
          border: "2px solid #75C995"
        },

        ".metric.orange": {
          "background-color": "#FFF0DB",
          color: "#914000",
          border: "2px solid #E9B16B"
        },

        ".metric .label": {
          color: "inherit",
          "font-weight": "800"
        },

        ".metric .value": {
          color: "inherit",
          "font-weight": "800"
        },

        ".metric .note": {
          color: "inherit"
        },

        ".section h2": {
          color: NAVY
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
          "background-color": "#FFFFFF",
          color: "#26364A",
          "border-collapse": "collapse"
        },

        "thead th": {
          "background-color": NAVY,
          color: GREY,
          border: "2px solid #71869A",
          "font-weight": "700"
        },

        "tbody td": {
          color: "#26364A",
          "background-color": "#FFFFFF",
          border: "1.5px solid #C5CFDA"
        },

        "tbody tr:nth-child(even) td": {
          "background-color": "#F1F5F9",
          color: "#26364A"
        },

        ".good": {
          "background-color": "#D9F5E3",
          color: "#075C2B",
          border: "2px solid #75C995"
        },

        ".mid": {
          "background-color": "#FFF0CC",
          color: "#814500",
          border: "2px solid #E9B95C"
        },

        ".bad": {
          "background-color": "#FFE2E2",
          color: "#A71919",
          border: "2px solid #E99A9A"
        },

        ".panel": {
          "background-color": "#FFFFFF",
          border: "2px solid #AAB7C5"
        },

        ".panel h3": {
          "background-color": "#EAF2F9",
          color: NAVY,
          border: "1.5px solid #AAB7C5"
        },

        ".performer": {
          "background-color": "#FFFFFF",
          color: "#26364A"
        },

        ".footer": {
          "background-color": "#FFFFFF",
          color: "#53677D"
        }
      };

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

      // Change white/light text to grey.
      const greyTextSelectors = [
        ".hero",
        ".hero h1",
        ".hero .kicker",
        ".hero .period",
        ".hero .period strong",
        "thead th"
      ];

      greyTextSelectors.forEach(selector => {
        document.querySelectorAll(selector).forEach(element => {
          element.style.setProperty(
            "color",
            GREY,
            "important"
          );
        });
      });

      document.querySelectorAll(
        ".hero *, thead th *"
      ).forEach(element => {
        element.style.setProperty(
          "color",
          GREY,
          "important"
        );
      });

      // Inline styles for Outlook.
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

      document.querySelectorAll("*").forEach(element => {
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

      // Make table backgrounds and borders more visible.
      document.querySelectorAll("th, td").forEach(cell => {
        const background = getComputedStyle(cell).backgroundColor;

        if (
          background &&
          background !== "rgba(0, 0, 0, 0)"
        ) {
          cell.setAttribute("bgcolor", background);

          cell.style.setProperty(
            "background-color",
            background,
            "important"
          );
        }

        cell.style.setProperty(
          "border-width",
          "1.5px",
          "important"
        );

        cell.style.setProperty(
          "border-style",
          "solid",
          "important"
        );

        cell.style.setProperty(
          "border-color",
          "#AAB7C5",
          "important"
        );
      });

      // Remove dashboard controls.
      document.querySelectorAll(
        "button, input, select, textarea, " +
        ".loading-overlay, .modal"
      ).forEach(element => element.remove());

      // Remove scripts.
      document.querySelectorAll("script").forEach(
        element => element.remove()
      );

      return "<!DOCTYPE html>\n" +
        document.documentElement.outerHTML;
    });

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
      console.error(
        "Dashboard page error:",
        error.message
      );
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

    const reportDir = path.join(
      process.cwd(),
      "reports"
    );

    fs.mkdirSync(reportDir, {
      recursive: true
    });

    const reportPath = path.join(
      reportDir,
      `Roche_QA_Report_${from}_to_${to}.html`
    );

    await download.saveAs(reportPath);

    // Validate original report.
    const html = fs.readFileSync(
      reportPath,
      "utf8"
    );

    if (!html || html.length < 1000) {
      throw new Error(
        "Exported HTML is empty or incomplete."
      );
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!value || !html.includes(value)) {
        throw new Error(
          `Export validation failed: ${key} missing.`
        );
      }
    }

    if (
      html.includes(
        "Select a date range and load the report."
      )
    ) {
      throw new Error("Blank report detected.");
    }

    console.log("Original report validated.");

    // Generate Outlook-friendly HTML.
    const outlookHtml = await createOutlookHtml(
      browser,
      html
    );

    if (!outlookHtml || outlookHtml.length < 1000) {
      throw new Error(
        "Outlook HTML generation failed."
      );
    }

    for (const [key, value] of Object.entries(kpis)) {
      if (!outlookHtml.includes(value)) {
        throw new Error(
          `Outlook report missing KPI: ${key}`
        );
      }
    }

    // Save updated email report.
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
      throw new Error(
        "Latest report verification failed."
      );
    }

    console.log("Outlook colours applied successfully.");
    console.log("Latest report updated successfully.");
    console.log(`Original report: ${reportPath}`);
    console.log(`Email report: ${latestReportPath}`);
    console.log(
      `Report size: ${latestHtml.length} characters`
    );

  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(
    "Report generation failed:",
    error
  );

  process.exit(1);
});
