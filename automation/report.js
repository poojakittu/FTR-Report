
async function createOutlookHtml(browser, html) {
  const emailPage = await browser.newPage();

  try {
    await emailPage.setContent(html, {
      waitUntil: "load",
      timeout: 60000
    });

    return await emailPage.evaluate(() => {
      const NAVY = "#17365D";
      const WHITE = "#FFFFFF";

      const styles = {
        body: {
          "background-color": "#EEF3F8",
          color: "#26364A",
          "font-family": "Arial, Helvetica, sans-serif"
        },
        ".report": {
          "background-color": "#FFFFFF",
          color: "#26364A",
          border: "1px solid #D6E0E9"
        },
        ".hero": {
          "background-color": NAVY,
          color: WHITE
        },
        ".hero h1": {
          "background-color": NAVY,
          color: WHITE
        },
        ".kicker": {
          "background-color": "#24476B",
          color: WHITE,
          border: "1px solid #38C3FB"
        },
        ".period": {
          "background-color": NAVY,
          color: WHITE
        },
        ".period strong": {
          color: WHITE
        },
        ".content": {
          "background-color": "#FFFFFF",
          color: "#26364A"
        },
        ".metric.blue": {
          "background-color": "#E4F3FF",
          color: "#123F66",
          border: "1px solid #8AC9F0"
        },
        ".metric.green": {
          "background-color": "#E2F7E9",
          color: "#126B35",
          border: "1px solid #8DD7A5"
        },
        ".metric.orange": {
          "background-color": "#FFF0DB",
          color: "#914000",
          border: "1px solid #F5BD7B"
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
        "table": {
          "background-color": "#FFFFFF",
          color: "#26364A",
          "border-collapse": "collapse"
        },
        "thead th": {
          "background-color": NAVY,
          color: WHITE,
          border: "1px solid #46637C"
        },
        "tbody td": {
          "background-color": "#FFFFFF",
          color: "#26364A",
          border: "1px solid #D8E2EC"
        },
        "tbody tr:nth-child(even) td": {
          "background-color": "#F1F5F9",
          color: "#26364A"
        },
        ".good": {
          "background-color": "#D9F5E3",
          color: "#075C2B",
          border: "1px solid #75C995"
        },
        ".mid": {
          "background-color": "#FFF0CC",
          color: "#814500",
          border: "1px solid #E9B95C"
        },
        ".bad": {
          "background-color": "#FFE2E2",
          color: "#A71919",
          border: "1px solid #E99A9A"
        },
        ".panel": {
          "background-color": "#FFFFFF",
          border: "1px solid #D8E2EC"
        },
        ".panel h3": {
          "background-color": "#EAF2F9",
          color: NAVY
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

      // Apply report styles
      const styleTag = document.createElement("style");

      styleTag.textContent = Object.entries(styles)
        .map(([selector, properties]) => {
          const css = Object.entries(properties)
            .map(([key, value]) =>
              `${key}:${value} !important;`
            ).join("");

          return `${selector}{${css}}`;
        }).join("\n");

      document.head.appendChild(styleTag);

      // Inline styles for Outlook
      const inlineProperties = [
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

      document.querySelectorAll("*").forEach(el => {
        const computed = getComputedStyle(el);

        inlineProperties.forEach(property => {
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

      // Force Outlook-compatible backgrounds on table cells
      document.querySelectorAll("th, td").forEach(cell => {
        const bg = getComputedStyle(cell).backgroundColor;

        if (bg && bg !== "rgba(0, 0, 0, 0)") {
          cell.setAttribute("bgcolor", bg);
          cell.style.setProperty("background-color", bg, "important");
        }
      });

      // Header and review period
      document.querySelectorAll(
        ".hero, .hero h1, .period"
      ).forEach(el => {
        el.style.setProperty(
          "background-color", NAVY, "important"
        );
        el.style.setProperty("color", WHITE, "important");
        el.setAttribute("bgcolor", NAVY);
      });

      document.querySelectorAll(
        ".hero *, .period *"
      ).forEach(el => {
        el.style.setProperty("color", WHITE, "important");
      });

      // Table header
      document.querySelectorAll("thead th").forEach(el => {
        el.style.setProperty(
          "background-color", NAVY, "important"
        );
        el.style.setProperty("color", WHITE, "important");
        el.setAttribute("bgcolor", NAVY);
      });

      // Remove dashboard controls
      document.querySelectorAll(
        "button, input, select, textarea, " +
        ".loading-overlay, .modal"
      ).forEach(el => el.remove());

      // Remove scripts
      document.querySelectorAll("script").forEach(
        el => el.remove()
      );

      return "<!DOCTYPE html>\n" +
        document.documentElement.outerHTML;
    });

  } finally {
    await emailPage.close();
  }
}
