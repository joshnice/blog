import * as Sentry from "@sentry/react";

/**
 * Tracks site activity using Sentry's metrics API (available in
 * @sentry/react >= 10.25.0). Metrics are aggregated client-side and
 * sent automatically — no extra init configuration needed.
 */

/** Fired once when somebody lands on the site (App mounts). */
export const trackSiteVisit = () => {
  Sentry.metrics.count("site_visit", 1);
};

/** Fired when a blog post page is opened. */
export const trackBlogPostRead = (postId: string) => {
  Sentry.metrics.count("blog_post_read", 1, {
    attributes: { "blog.post.id": postId },
  });
};

/** Fired when a project page is opened. */
export const trackProjectView = (projectId: string) => {
  Sentry.metrics.count("project_view", 1, {
    attributes: { "project.id": projectId },
  });
};