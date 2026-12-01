// Static configuration; see adapter.ts for the reasons behind every option.
module.exports = {
  title: "Field weather network",
  tagline: "A small community network of weather stations.",
  url: "https://example.com",
  baseUrl: "/",
  i18n: {
    defaultLocale: "en",
    locales: ["en", "fa"],
    localeConfigs: { en: { label: "English" }, fa: { label: "فارسی", direction: "rtl" } },
  },
  presets: [
    [
      "classic",
      {
        // One docs folder per locale; see adapter.ts for why the i18n folder is not used.
        // The config module is loaded once, but Docusaurus sets DOCUSAURUS_CURRENT_LOCALE before it
        // reads the preset options for each locale, so `path` is a getter.
        docs: {
          routeBasePath: "/",
          get path() {
            const locale = process.env.DOCUSAURUS_CURRENT_LOCALE ?? "en";
            return locale === "en" ? "docs" : `docs-${locale}`;
          },
        },
        blog: false,
      },
    ],
  ],
  themeConfig: {
    navbar: {
      title: "Field weather network",
      items: [{ type: "localeDropdown", position: "right" }],
    },
  },
};
