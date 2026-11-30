import { h, type ComponentChildren } from "preact";
import type { Chrome } from "@velella/mizzen/contracts";
import { Moon, Sun, X } from "lucide";
import { t } from "../../i18n/index.ts";
import { icon } from "../../src/icon.ts";
import { resolveNetworkOptions } from "../../src/options.ts";
import { mobileSelectors } from "../mobile-selectors/index.ts";
import { sidebarNav } from "../sidebar/index.ts";

/**
 * The mobile navigation drawer: one `<dialog>` with one layer, holding the sidebar's own navigation in
 * its flat form, opened by the header's menu button below 768 px. The close button and the dialog wait
 * for `client.ts`: the dialog is closed until it opens, and `hidden` controls stay hidden for a visitor
 * without JavaScript. That visitor gets no dialog: the stylesheet keeps it out of the page and shows the
 * sidebar column above the article on narrow screens instead.
 */
const drawer: Chrome = (props) => {
  const nav = sidebarNav(props, { flat: true });
  if (nav == null) return null;
  const lang = props.page.lang;
  const menu = t(lang, "menu");
  const network = resolveNetworkOptions(props.site.config.theme.options);
  const selectors = mobileSelectors(props, {
    projects: props.site.network !== undefined && network.switcher,
  });
  return h(
    "dialog",
    { class: "drawer", "data-drawer": true, "aria-label": menu },
    h(
      "div",
      { class: "drawer-header" },
      h("span", null, menu),
      h(
        "button",
        { type: "button", class: "drawer-close iconbtn", "aria-label": t(lang, "close_menu"), hidden: true, "data-drawer-close": true },
        icon({ node: X }),
      ),
    ),
    selectors,
    // The bar below 768 px keeps only search and the menu, so the theme control lives here. The script
    // forwards a press to the header's own toggle, which owns the stored choice.
    h(
      "button",
      { type: "button", class: "drawer-theme", "data-drawer-theme": true, hidden: true },
      icon({ node: Sun, class: "theme-toggle-icon theme-toggle-icon-light" }),
      icon({ node: Moon, class: "theme-toggle-icon theme-toggle-icon-dark" }),
      h("span", null, t(lang, "theme")),
    ),
    nav as ComponentChildren,
  );
};

export default drawer;
