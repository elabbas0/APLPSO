import { publicConfig } from "./publicConfig";

let analyticsInitialized = false;

export function initAnalytics() {
  const measurementId = publicConfig.gaMeasurementId;
  if (!measurementId || analyticsInitialized || typeof document === "undefined") {
    return;
  }

  analyticsInitialized = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments);
  };

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);

  window.gtag("js", new Date());
  window.gtag("config", measurementId);
}
