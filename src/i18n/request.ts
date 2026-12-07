import { getRequestConfig } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { defaultLocale, hasLocale } from "./routing";

/**
 * Messages for the current request. The language comes from the root segment app/[locale]
 * (next/root-params), so pages stay static with Cache Components: no headers or cookies are read.
 */
export default getRequestConfig(async () => {
  const value = await rootLocale();
  const locale = hasLocale(value) ? value : defaultLocale;
  return {
    locale,
    timeZone: "UTC",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
