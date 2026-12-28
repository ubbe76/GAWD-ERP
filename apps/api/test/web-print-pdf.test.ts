import { describe, expect, it } from "vitest";
import { previewHref } from "../../web/lib/documentPreview.js";
import { printStrategy, showsPdfInline } from "../../web/lib/printPdf.js";

const EDGE = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
const CHROME = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0";
const SAFARI_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const CHROME_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA = SAFARI_MAC;
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";

describe("printStrategy", () => {
  it("prints in an iframe in Chromium, Edge and Firefox on the desktop", () => {
    expect(printStrategy(EDGE, 0)).toBe("iframe");
    expect(printStrategy(EDGE, 0, true)).toBe("iframe");
    expect(printStrategy(CHROME, 0)).toBe("iframe");
    expect(printStrategy(FIREFOX, 0, true)).toBe("iframe");
  });
  it("opens a tab when the browser cannot show a PDF inline", () => {
    expect(printStrategy(EDGE, 0, false)).toBe("tab");
    expect(printStrategy(CHROME, 0, false)).toBe("tab");
  });
  it("opens a tab on Android, whatever it says about the viewer", () => {
    expect(printStrategy(CHROME_ANDROID, 5)).toBe("tab");
    expect(printStrategy(CHROME_ANDROID, 5, true)).toBe("tab");
  });
  it("opens a tab in desktop Safari", () => {
    expect(printStrategy(SAFARI_MAC, 0)).toBe("tab");
  });
  it("opens a tab on iPhone, also in other browsers (all WebKit)", () => {
    expect(printStrategy(SAFARI_IPHONE, 5)).toBe("tab");
    expect(printStrategy(CHROME_IPHONE, 5)).toBe("tab");
  });
  it("opens a tab on an iPad that reports a Mac user agent", () => {
    expect(printStrategy(IPAD_DESKTOP_UA, 5)).toBe("tab");
  });
});

// Fliken Förhandsvisning.
describe("showsPdfInline", () => {
  it("shows the PDF on the page on a desktop, Safari included", () => {
    for (const agent of [EDGE, CHROME, FIREFOX, SAFARI_MAC]) expect(showsPdfInline(agent, 0, true)).toBe(true);
    expect(showsPdfInline(SAFARI_MAC, 0)).toBe(true);
  });
  it("does not on a phone or tablet, or when the browser has no PDF viewer", () => {
    for (const agent of [SAFARI_IPHONE, CHROME_IPHONE, IPAD_DESKTOP_UA, CHROME_ANDROID]) {
      expect(showsPdfInline(agent, 5, true)).toBe(false);
    }
    expect(showsPdfInline(CHROME, 0, false)).toBe(false);
  });
});

describe("previewHref", () => {
  it("leaves out the articles' files, which the mail attaches one by one", () => {
    expect(previewHref("/api/v1/purchase-orders/1/pdf", null)).toBe("/api/v1/purchase-orders/1/pdf?files=none");
  });
  it("carries Visa tilläggspriser on an order with configured rows", () => {
    expect(previewHref("/api/v1/sales-orders/1/pdf?variant=quote", false)).toBe(
      "/api/v1/sales-orders/1/pdf?variant=quote&showConfigurationPrices=false&files=none"
    );
  });
});
