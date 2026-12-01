import { createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { sitemapPathForLocation, sitemapStaticPaths, sitemapXML } from "../lib/sitemap";

function inventory() {
  const root = createRootRoute({ staticData: { sitemap: false } });
  const home = createRoute({ getParentRoute: () => root, path: "/", staticData: { sitemap: true } });
  const auth = createRoute({ getParentRoute: () => root, path: "auth", staticData: { sitemap: false } });
  const reset = createRoute({ getParentRoute: () => root, path: "reset-password", staticData: { sitemap: false } });
  const privateLayout = createRoute({ getParentRoute: () => root, id: "_authenticated", staticData: { sitemap: "exclude-subtree" } });
  // A child cannot override its private ancestor, even if included accidentally.
  const dashboard = createRoute({ getParentRoute: () => privateLayout, path: "dashboard", staticData: { sitemap: true } });
  const campaign = createRoute({ getParentRoute: () => privateLayout, path: "campaigns/$campaignId", staticData: { sitemap: true } });
  return createRouter({ routeTree: root.addChildren([home, auth, reset, privateLayout.addChildren([dashboard, campaign])]), history: createMemoryHistory() });
}

describe("Public sitemap", () => {
  it("includes the homepage without auth, recovery or private pages", () => {
    expect(sitemapStaticPaths(inventory())).toEqual(["/"]);
  });
  it("cannot include an explicit private campaign URL", () => {
    const router = inventory();
    const location = router.buildLocation({ to: "/campaigns/$campaignId", params: { campaignId: "private-campaign" } });
    expect(sitemapPathForLocation(router, location, "/_authenticated/campaigns/$campaignId")).toBeUndefined();
  });
  it("uses the public domain, deduplicates entries and omits fabricated timestamps", () => {
    expect(sitemapXML("https://allpost.dev", [{ path: "/" }, { path: "/" }])).toBe('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://allpost.dev/</loc></url></urlset>');
  });
  it.each(["//other.test/", "/?secret=1", "/#token", "/../private", "https://other.test/"])("rejects unsafe paths: %s", (path) => {
    expect(() => sitemapXML("https://allpost.dev", [{ path }])).toThrow("Invalid sitemap path");
  });
});