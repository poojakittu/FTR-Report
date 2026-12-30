
async function createOutlookHtml(browser, html) {
  const emailPage = await browser.newPage();

  try {
    await emailPage.setContent(html, {
      waitUntil: "load",
      timeout: 60000
    });

    return await emailPage.evaluate(() => {
      const NAVY = "#103B5D";
      const WHITE = "#FFFFFF";

      // Remove dashboard-only elements.
      document.querySelectorAll(
        ".filters, button, input, select, textarea, " +
        ".loading-overlay, .modal, script"
      ).forEach(el => el.remove());

      // Convert the main header into an Outlook-safe table.
      const hero = document.querySelector(".hero");

      if (hero) {
        const table = document.createElement("table");
        table.setAttribute("role", "presentation");
        table.setAttribute("width", "100%");
        table.setAttribute("cellpadding", "0");
        table.setAttribute("cellspacing", "0");
        table.setAttribute("border", "0");

        table.style.width = "100%";
        table.style.borderCollapse = "collapse";

        const tr = document.createElement("tr");
        const td = document.createElement("td");

        td.setAttribute("bgcolor", NAVY);
        td.style.backgroundColor = NAVY;
        td.style.padding = "28px 42px 25px";
        td.style.color = WHITE;
        td.style.fontFamily = "Arial, Helvetica, sans-serif";

        while (hero.firstChild) {
          td.appendChild(hero.firstChild);
        }

        td.querySelectorAll("*").forEach(el => {
          el.style.setProperty("color", WHITE, "important");
        });

        td.querySelector(".kicker")?.style.setProperty(
          "background-color", "#0B456A", "important"
        );

        const kicker = td.querySelector(".kicker");
        if (kicker) {
          kicker.style.color = "#38C3FB";
          kicker.style.border = "1px solid #00A8E8";
        }

        const period = td.querySelector(".period");
        if (period) {
          period.style.color = "#A8D0F7";
        }

        tr.appendChild(td);
        table.appendChild(tr);
        hero.replaceWith(table);
      }

      // Convert three KPI cards into one table row.
      const metrics = document.querySelector(".metrics");

      if (metrics) {
        const cards = Array.from(
          metrics.querySelectorAll(".metric")
        );

        const table = document.createElement("table");
        table.setAttribute("role", "presentation");
        table.setAttribute("width", "100%");
        table.setAttribute("cellpadding", "0");
        table.setAttribute("cellspacing", "0");
        table.setAttribute("border", "0");

        table.style.width = "100%";
        table.style.borderCollapse = "separate";
        table.style.borderSpacing = "10px 0";
        table.style.margin = "0 0 28px";

        const tr = document.createElement("tr");

        cards.forEach(card => {
          const td = document.createElement("td");
          const computed = getComputedStyle(card);

          td.setAttribute(
            "bgcolor",
            computed.backgroundColor
          );

          td.style.backgroundColor = computed.backgroundColor;
          td.style.border = computed.border;
          td.style.borderRadius = "12px";
          td.style.padding = "18px 10px";
          td.style.textAlign = "center";
          td.style.verticalAlign = "middle";
          td.style.width = "33.33%";

          while (card.firstChild) {
            td.appendChild(card.firstChild);
          }

          td.querySelectorAll("*").forEach(el => {
            const style = getComputedStyle(el);

            el.style.color = style.color;
            el.style.fontFamily = "Arial, Helvetica, sans-serif";
            el.style.fontWeight = style.fontWeight;
            el.style.fontSize = style.fontSize;
            el.style.textAlign = "center";
            el.style.margin = "4px 0";
          });

          tr.appendChild(td);
        });

        table.appendChild(tr);
        metrics.replaceWith(table);
      }

      // Apply explicit Outlook-friendly styles.
      const rules = {
        body: {
          color: "#26364A",
          "background-color": "#EEF3F8",
          "font-family": "Arial, Helvetica, sans-serif"
        },
        ".report": {
          "background-color": "#FFFFFF",
          color: "#26364A"
        },
        ".content": {
          "background-color": "#FFFFFF",
          color: "#26364A"
        },
        ".intro": {
          color: "#3C4C63"
        },
        "thead th": {
          "background-color": NAVY,
          color: WHITE
        },
        "tbody td": {
          "background-color": "#FFFFFF",
          color: "#26364A"
        },
        ".good": {
          "background-color": "#D9F5E3",
          color: "#075C2B"
        },
        ".mid": {
          "background-color": "#FFF0CC",
          color: "#814500"
        },
        ".bad": {
          "background-color": "#FFE2E2",
          color: "#A71919"
        },
        ".panel": {
          "background-color": "#FFFFFF"
        },
        ".panel h3": {
          "background-color": "#EAF2F9",
          color: NAVY
        },
        ".footer": {
          "background-color": "#FFFFFF",
          color: "#53677D"
        }
      };

      Object.entries(rules).forEach(([selector, styles]) => {
        document.querySelectorAll(selector).forEach(el => {
          Object.entries(styles).forEach(([property, value]) => {
            el.style.setProperty(property, value, "important");
          });
        });
      });

      // Inline styles for Outlook.
      document.querySelectorAll("*").forEach(el => {
        const computed = getComputedStyle(el);

        [
          "color",
          "background-color",
          "font-family",
          "font-size",
          "font-weight",
          "text-align",
          "line-height",
          "padding",
          "border",
          "vertical-align"
        ].forEach(property => {
          const value = computed.getPropertyValue(property);

          if (value) {
            el.style.setProperty(property, value);
          }
        });

        const background = computed.backgroundColor;

        if (background && background !== "rgba(0, 0, 0, 0)") {
          el.setAttribute("bgcolor", background);
        }
      });

      // Force dark header cells and white text.
      document.querySelectorAll("thead th").forEach(el => {
        el.setAttribute("bgcolor", NAVY);
        el.style.setProperty(
          "background-color", NAVY, "important"
        );
        el.style.setProperty(
          "color", WHITE, "important"
        );
      });

      // Preserve report tables.
      document.querySelectorAll("table").forEach(table => {
        table.style.borderCollapse = "collapse";
      });

      return "<!DOCTYPE html>\n" +
        document.documentElement.outerHTML;
    });

  } finally {
    await emailPage.close();
  }
}
