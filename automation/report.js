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

    return await emailPage.evaluate(() => {
      const NAVY = "#17365D";
      const DARK_BLUE = "#24476B";
      const WHITE = "#FFFFFF";
      const TEXT = "#26364A";
      const PALE = "#EEF3F8";

      // Remove dashboard controls and scripts
      document.querySelectorAll(
        "button, input, select, textarea, .loading-overlay, .modal"
      ).forEach(el => el.remove());

      document.querySelectorAll(
        "script, style, link[rel='stylesheet']"
      ).forEach(el => el.remove());

      const set = (el, styles) => {
        Object.entries(styles).forEach(([key, value]) => {
          el.style.setProperty(key, value, "important");
        });
      };

      // Main email background
      set(document.documentElement, {
        "background-color": PALE
      });

      set(document.body, {
        margin: "0",
        padding: "0",
        width: "100%",
        "background-color": PALE,
        color: TEXT,
        "font-family": "Arial, Helvetica, sans-serif"
      });

      document.body.setAttribute("bgcolor", PALE);

      const report =
        document.querySelector(".report") || document.body;

      set(report, {
        width: "100%",
        "max-width": "760px",
        margin: "0 auto",
        padding: "0",
        "background-color": WHITE,
        color: TEXT,
        "font-family": "Arial, Helvetica, sans-serif"
      });

      report.setAttribute("bgcolor", WHITE);

      // Wrap important sections in presentation tables
      // Outlook supports TD backgrounds more reliably than DIV backgrounds.
      const wrapWithTableCell = (
        element,
        background,
        foreground,
        padding
      ) => {
        if (!element || !element.parentNode) return;

        const table = document.createElement("table");
        table.setAttribute("role", "presentation");
        table.setAttribute("width", "100%");
        table.setAttribute("border", "0");
        table.setAttribute("cellpadding", "0");
        table.setAttribute("cellspacing", "0");

        table.style.cssText =
          "width:100%;border-collapse:collapse;" +
          "mso-table-lspace:0pt;mso-table-rspace:0pt;";

        const tr = document.createElement("tr");
        const td = document.createElement("td");

        td.setAttribute("bgcolor", background);

        td.style.cssText =
          `background-color:${background};` +
          `color:${foreground};` +
          `padding:${padding};` +
          "font-family:Arial,Helvetica,sans-serif;";

        element.parentNode.insertBefore(table, element);
        table.appendChild(tr);
        tr.appendChild(td);
        td.appendChild(element);

        set(element, {
          "background-color": background,
          color: foreground,
          margin: "0"
        });
      };

      // Header
      const hero = document.querySelector(".hero");

      if (hero) {
        wrapWithTableCell(
          hero,
          NAVY,
          WHITE,
          "28px 30px 26px"
        );

        hero.setAttribute("bgcolor", NAVY);

        set(hero, {
          "background-color": NAVY,
          color: WHITE,
          padding: "0",
          margin: "0"
        });

        hero.querySelectorAll(
          "h1, p, span, strong, div"
        ).forEach(el => {
          if (
            !el.classList.contains("kicker") &&
            !el.classList.contains("period")
          ) {
            set(el, { color: WHITE });
          }
        });
      }

      // Header badge
      const kicker = document.querySelector(".kicker");

      if (kicker) {
        set(kicker, {
          display: "inline-block",
          "background-color": DARK_BLUE,
          color: WHITE,
          padding: "9px 16px",
          border: "1px solid #38C3FB",
          "border-radius": "22px",
          "font-size": "13px",
          "font-weight": "700"
        });

        kicker.setAttribute("bgcolor", DARK_BLUE);
      }

      // Review Period: dark background + white text
      const period = document.querySelector(".period");

      if (period) {
        set(period, {
          display: "block",
          "background-color": NAVY,
          color: WHITE,
          padding: "12px 14px",
          "font-size": "16px",
          "font-weight": "700",
          "line-height": "1.5",
          margin: "16px 0 0"
        });

        period.setAttribute("bgcolor", NAVY);

        period.querySelectorAll("*").forEach(el => {
          set(el, { color: WHITE });
          el.setAttribute("color", WHITE);
        });
      }

      // Main content
      const content = document.querySelector(".content");

      if (content) {
        set(content, {
          "background-color": WHITE,
          color: TEXT,
          padding: "24px 30px"
        });
      }

      document.querySelectorAll(
        ".intro, .hint, .trend-note, .footer, .empty"
      ).forEach(el => {
        set(el, {
          color: TEXT,
          "font-family": "Arial,Helvetica,sans-serif"
        });
      });

      // KPI cards
      const metricColors = {
        blue: [
          "#E4F3FF",
          "#123F66",
          "#8AC9F0"
        ],
        green: [
          "#E2F7E9",
          "#126B35",
          "#8DD7A5"
        ],
        orange: [
          "#FFF0DB",
          "#914000",
          "#F5BD7B"
        ]
      };

      document.querySelectorAll(".metric").forEach(el => {
        const key =
          Object.keys(metricColors).find(k =>
            el.classList.contains(k)
          ) || "blue";

        const [bg, fg, border] = metricColors[key];

        el.setAttribute("bgcolor", bg);

        set(el, {
          "background-color": bg,
          color: fg,
          border: `1px solid ${border}`,
          padding: "16px",
          "text-align": "center"
        });

        el.querySelectorAll(
          ".label, .value, .note, span, strong"
        ).forEach(child => {
          set(child, { color: fg });
        });
      });

      // Section headings
      document.querySelectorAll(
        ".section h2, .panel h3"
      ).forEach(el => {
        set(el, {
          color: NAVY,
          "background-color": "#EAF2F9",
          padding: "10px",
          "font-family": "Arial,Helvetica,sans-serif"
        });

        el.setAttribute("bgcolor", "#EAF2F9");
      });

      // Outlook-friendly tables
      document.querySelectorAll("table").forEach(table => {
        table.setAttribute("cellspacing", "0");
        table.setAttribute("cellpadding", "7");

        table.style.borderCollapse = "collapse";
        table.style.width = "100%";
        table.style.fontFamily =
          "Arial,Helvetica,sans-serif";
        table.style.msoTableLspace = "0pt";
        table.style.msoTableRspace = "0pt";
      });

      // Table headers
      document.querySelectorAll("thead th").forEach(th => {
        th.setAttribute("bgcolor", NAVY);

        set(th, {
          "background-color": NAVY,
          color: WHITE,
          border: "1px solid #46637C",
          padding: "9px 7px",
          "font-size": "12px",
          "font-weight": "700",
          "text-align": "left"
        });
      });

      // Table data cells
      document.querySelectorAll("tbody td").forEach(td => {
        set(td, {
          color: TEXT,
          "background-color": WHITE,
          border: "1px solid #D8E2EC",
          padding: "8px",
          "font-size": "13px"
        });

        td.setAttribute("bgcolor", WHITE);
      });

      // Alternate row background
      document.querySelectorAll(
        "tbody tr:nth-child(even) td"
      ).forEach(td => {
        td.setAttribute("bgcolor", "#F1F5F9");

        set(td, {
          "background-color": "#F1F5F9",
          color: TEXT
        });
      });

      // Performance status colours
      const status = {
        good: [
          "#D9F5E3",
          "#075C2B",
          "#75C995"
        ],
        mid: [
          "#FFF0CC",
          "#814500",
          "#E9B95C"
        ],
        bad: [
          "#FFE2E2",
          "#A71919",
          "#E99A9A"
        ]
      };

      Object.entries(status).forEach(([name, values]) => {
        document.querySelectorAll(`.${name}`).forEach(el => {
          const [bg, fg, border] = values;

          el.setAttribute("bgcolor", bg);

          set(el, {
            "background-color": bg,
            color: fg,
            border: `1px solid ${border}`
          });
        });
      });

      // Final white text override for Review Period
      document.querySelectorAll(
        ".period, .period *"
      ).forEach(el => {
        el.style.setProperty(
          "color",
          WHITE,
          "important"
        );

        el.setAttribute("color", WHITE);
      });

      // Remove unsupported visual effects
      document.querySelectorAll("*").forEach(el => {
        el.style.removeProperty("box-shadow");
        el.style.removeProperty("position");
        el.style.removeProperty("transform");
        el.style.removeProperty("animation");
        el.style.removeProperty("transition");
      });

      return (
        "<!DOCTYPE html>\n" +
        document.documentElement.outerHTML
      );
    });

  } finally {
    await emailPage.close();
  }
}

async function main() {
  const { from, to } = getLastWeekDates();

  console.log(
    `Generating report: ${from} to ${to}`
  );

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
      const btn =
        document.querySelector("#processBtn");

      const totalTasks =
        document.querySelector("#totalTasks")
          ?.innerText.trim() || "";

      const ftrPercent =
        document.querySelector("#ftrPercent")
          ?.innerText.trim() || "";

      const bugRounds =
        document.querySelector("#bugRounds")
          ?.innerText.trim() || "";

      const weeklyRows =
        document.querySelectorAll(
          "#weeklyRows tr"
        ).length;

      const assetRows =
        document.querySelectorAll(
          "#assetRows tr"
        ).length;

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
    }, {
      timeout: 180000
    });

    console.log("Dashboard data verified.");

    const kpis = await page.evaluate(() => ({
      totalTasks:
        document.querySelector("#totalTasks")
          ?.innerText.trim(),

      ftrPercent:
        document.querySelector("#ftrPercent")
          ?.innerText.trim(),

      bugRounds:
        document.querySelector("#bugRounds")
          ?.innerText.trim()
    }));

    console.log("Report KPIs:", kpis);

    const downloadPromise =
      page.waitForEvent("download", {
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

    // Validate original report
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

    // Generate Outlook-friendly HTML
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

    // Save Outlook-safe HTML to dated report
    fs.writeFileSync(
      reportPath,
      outlookHtml,
      "utf8"
    );

    // Save latest report for Power Automate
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

    console.log(
      "Outlook colours applied successfully."
    );

    console.log(
      "Latest report updated successfully."
    );

    console.log(
      `Original report: ${reportPath}`
    );

    console.log(
      `Email report: ${latestReportPath}`
    );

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
