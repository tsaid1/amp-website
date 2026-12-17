// One GA4 destination. Disable Enhanced Measurement in the web stream so
// automatic history, form and outbound events do not duplicate these events.
const id = "G-M0GVE8CCJP";
const origin = "https://www.ampenergy.ae";
const storageKey = "amp.analytics.v1";
const deniedAds = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
type Choice = "allow" | "decline";
type Preference = Choice | "pending" | "off";
const disableKey = `ga-disable-${id}` as const;
type TagWindow = Window & { dataLayer?: IArguments[]; [disableKey]?: boolean };

let fallback: Choice | undefined;
let started = false;
let active = false;
let previousPath = "";

export function preference(): Preference {
  if (process.env.NODE_ENV !== "production" || window.location.origin !== origin ||
      !/^G-[A-Z0-9]{10}$/.test(id)) return "off";
  if (fallback) return fallback;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "allow" || saved === "decline") return saved;
  } catch { /* Storage unavailable. Consent lasts for this document only. */ }
  return "pending";
}

export function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("amp-consent", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("amp-consent", notify);
  };
}

export function choose(choice: Choice) {
  try {
    localStorage.setItem(storageKey, choice);
    fallback = undefined;
  } catch {
    fallback = choice;
  }
  if (choice === "decline") stop();
  window.dispatchEvent(new Event("amp-consent"));
}

// Google tag reads arguments objects from dataLayer.
const tag: (...args: unknown[]) => void = function () {
  const w = window as TagWindow;
  try {
    (w.dataLayer ??= []).push(arguments);
  } catch { /* Tracking must never interrupt a successful form submission. */ }
};

function stop() {
  active = false;
  previousPath = "";
  if (started) (window as TagWindow)[disableKey] = true;
  if (started) tag("consent", "update", { ...deniedAds, analytics_storage: "denied" });
  for (const name of ["_ga", "_ga_" + id.slice(2)]) {
    document.cookie = name + "=; Max-Age=0; Path=/; Domain=www.ampenergy.ae; Secure; SameSite=Lax";
  }
}

// Use a controlled campaign vocabulary. Never forward arbitrary query values,
// URL fragments, form data, outbound URLs or unrecognized path segments.
const channels = {
  utm_source: /^(linkedin|buzz|amp|newsletter|google|bing|chatgpt|perplexity|partner)$/,
  utm_medium: /^(email|social|organic|organic_social|referral|newsletter|cpc)$/,
  utm_campaign: /^(energy-efficiency|energy-monitoring|base-load|no-bms|hvac|retail|hospitality|facility-management|case-study|newsletter)([-_]20[2-9]\d([-_]?(q[1-4]|0[1-9]|1[0-2]))?)?$/,
};

function pageUrl(path: string) {
  const url = new URL(path, origin);
  const query = new URLSearchParams(window.location.search);
  for (const [key, rule] of Object.entries(channels)) {
    const value = query.get(key);
    if (value && rule.test(value)) url.searchParams.set(key, value);
  }
  return url.href;
}

function referral() {
  try {
    const source = new URL(document.referrer);
    return /^https?:$/.test(source.protocol) ? source.origin + "/" : "";
  } catch {
    return "";
  }
}

export function pageView(pathname: string, slugs: string[]) {
  if (preference() !== "allow") {
    if (active) stop();
    return;
  }
  const known = ["/", "/product", "/contact", "/about", "/privacy", "/blog"].includes(pathname)
    || slugs.some(slug => pathname === "/blog/" + slug && /^[a-z0-9-]+$/.test(slug));
  const path = known ? pathname : "/404";
  if (path === previousPath) return;

  const page = {
    page_location: pageUrl(path),
    page_referrer: previousPath ? origin + previousPath : referral(),
    page_title: path === "/404" ? "Page unavailable" : document.title,
  };
  if (!active) {
    if (!started && (window as TagWindow)[disableKey]) return;
    if (started) (window as TagWindow)[disableKey] = false;
    tag("consent", started ? "update" : "default", { ...deniedAds, analytics_storage: "granted" });
    active = true;
  }
  if (!started) tag("js", new Date());
  tag("set", page);
  if (!started) {
    tag("config", id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: "www.ampenergy.ae",
      cookie_flags: "SameSite=Lax;Secure",
    });
    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
    document.head.appendChild(script);
    started = true;
  }
  previousPath = path;
  tag("event", "page_view", { ...page, send_to: id });
}

export function contactAccepted() {
  if (active && preference() === "allow") {
    tag("event", "generate_lead", { send_to: id, form_id: "contact" });
  }
}

export function trackBookingClick(event: MouseEvent) {
  if (event.defaultPrevented || !(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (link?.origin === "https://calendly.com" && link.pathname === "/tariq-amp/intro-call" &&
      active && preference() === "allow") {
    tag("event", "calendly_click", { send_to: id });
  }
}
