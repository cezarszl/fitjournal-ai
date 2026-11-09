import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HomePage from "./page";

describe("homepage", () => {
  it("shows the product name as the primary heading", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toMatch(/<h1\b[^>]*>FitJournal AI<\/h1>/);
  });
});
