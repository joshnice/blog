import * as Sentry from "@sentry/react";

/**
 * Records a lightweight event as a standalone Sentry transaction.
 *
 * Sentry's custom metrics API (`Sentry.metrics.*`) is deprecated — the
 * metrics beta has ended — so spans are the supported way to count events.
 * These show up in Trace Explorer and can back Sentry dashboards
 * (e.g. counts of "Blog Post Read" over time).
 */
const trackEvent = (
  name: string,
  attributes: Record<string, string | number | boolean> = {}
) => {
  Sentry.startSpan(
    {
      name,
      op: "event",
      forceTransaction: true,
      attributes,
    },
    () => {}
  );
};

/** Fired once when somebody lands on the site (App mounts). */
export const trackSiteVisit = () => trackEvent("Site Visit");

/** Fired when a blog post page is opened. */
export const trackBlogPostRead = (postId: string) =>
  trackEvent("Blog Post Read", { "blog.post.id": postId });

/** Fired when a project page is opened. */
export const trackProjectView = (projectId: string) =>
  trackEvent("Project View", { "project.id": projectId });