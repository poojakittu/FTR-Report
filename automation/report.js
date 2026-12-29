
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

      // Convert the header DIV into a real HTML table cell.
      // Outlook supports table-cell background colours more reliably.
      const hero = document.querySelector(".hero");

      if (hero) {
        const table = document.createElement("table");
        table.setAttribute("role", "presentation");
        table.setAttribute("width", "100%");
        table.setAttribute("border", "0");
        table.setAttribute("cellpadding", "0");
        table.setAttribute("cellspacing", "0");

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

        tr.appendChild(td);
        table.appendChild(tr);
        hero.replaceWith(table);

        td.querySelectorAll("*").forEach(el => {
          el.style.setProperty("color", WHITE, "important");
        });
      }

      // Make review period readable.
      document.querySelectorAll(".period").forEach(el => {
        el.style.setProperty("color", WHITE, "important");
        el.style.setProperty("background-color", NAVY, "important");
      });

      document.querySelectorAll(".period strong").forEach(el => {
        el.style.setProperty("color", WHITE, "important");
      });

      // Apply Outlook-friendly inline styles and bgcolor attributes.
      const rules = {
        body: {
          color: "#26364A",
          "font-family": "Arial, Helvetica, sans-serif",
          "background-color": "#EEF3F8"
        },
        ".report": {
          color: "#26364A",
          "background-color": "#FFFFFF"
        },
        ".content": {
          color: "#26364A",
          "background-color": "#FFFFFF"
        },
        ".intro": {
          color: "#26364A",
          "background-color": "#FFFFFF"
        },
        ".metric.blue": {
          color: "#123F66",
          "background-color": "#E4F3FF"
        },
        ".metric.green": {
          color: "#126B35",
          "background-color": "#E2F7E9"
        },
        ".metric.orange": {
          color: "#914000",
          "background-color": "#FFF0DB"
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
        "thead th": {
          color: WHITE,
          "background-color": NAVY
        },
        "tbody td": {
          color: "#26364A",
          "background-color": "#FFFFFF"
        },
        "tbody tr:nth-child(even) td": {
          color: "#26364A",
          "background-color": "#F1F5F9"
        },
        ".good": {
          color: "#075C2B",
          "background-color": "#D9F5E3"
        },
        ".mid": {
          color: "#814500",
          "background-color": "#FFF0CC"
        },
        ".bad": {
          color: "#A71919",
          "background-color": "#FFE2E2"
        },
        ".panel": {
          color: "#26364A",
          "background-color": "#FFFFFF"
        },
        ".panel h3": {
          color: NAVY,
          "background-color": "#EAF2F9"
        },
        ".footer": {
          color: "#53677D",
          "background-color": "#FFFFFF"
        }
      };

      Object.entries(rules).forEach(([selector, styles]) => {
        document.querySelectorAll(selector).forEach(el => {
          Object.entries(styles).forEach(([property, value]) => {
            el.style.setProperty(property, value, "important");
          });
        });
      });

      // Inline computed styles.
      const properties = [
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
      ];

      document.querySelectorAll("*").forEach(el => {
        const computed = getComputedStyle(el);

        properties.forEach(property => {
          const value = computed.getPropertyValue(property);
          if (value) {
            el.style.setProperty(property, value);
          }
        });

        const bg = computed.backgroundColor;

        if (bg && bg !== "rgba(0, 0, 0, 0)") {
          el.setAttribute("bgcolor", bg);
        }
      });

      // Explicit table header colours.
      document.querySelectorAll("thead th").forEach(el => {
        el.setAttribute("bgcolor", NAVY);
        el.style.setProperty("background-color", NAVY, "important");
        el.style.setProperty("color", WHITE, "important");
      });

      // Remove interactive controls and scripts.
      document.querySelectorAll(
        "button, input, select, textarea, .loading-overlay, .modal, script"
      ).forEach(el => el.remove());

      return "<!DOCTYPE html>\n" +
        document.documentElement.outerHTML;
    });

  } finally {
    await emailPage.close();
  }
}
