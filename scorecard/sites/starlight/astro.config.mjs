import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [
    starlight({
      title: { en: "Field weather network", fa: "شبکهٔ ایستگاه‌های هواشناسی" },
      defaultLocale: "en",
      locales: {
        en: { label: "English", lang: "en" },
        fa: { label: "فارسی", lang: "fa", dir: "rtl" },
      },
    }),
  ],
});
