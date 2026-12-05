import { Bindings } from "./types";
import { Context } from "hono";

export async function allowRequestRateLimit(ctx: Context<{ Bindings: Bindings }>) {
    const path = ctx.req.path;

    // Table routes are protected by high-entropy API keys, so they are not
    // rate limited. They must also skip the limiter: otherwise they would fall
    // through to the health-check bucket and block legitimate agent calls.
    if (path === "/tables" || path.startsWith("/tables/")) {
        return true;
    }

    const ip = ctx.req.raw.headers.get("CF-Connecting-IP");

    // Cloudflare always sets CF-Connecting-IP in production. Locally (wrangler
    // dev) it is absent, and bucketing every local request under one key would
    // make development unusable, so skip the limiter in that case.
    if (ip == null) {
        return true;
    }

    const limiter = getRateLimiter(path, ctx);

    const { success } = await limiter.limit({ key: ip });

    return success;
}

function getRateLimiter(url: string, ctx: Context<{ Bindings: Bindings }>): RateLimit {
    switch (true) {
        case url === "/health-check":
            return ctx.env.RATE_LIMIT_HEALTH;
        case url === "/projects":
            return ctx.env.RATE_LIMIT_PROJECTS;
        case url.includes("project"):
            return ctx.env.RATE_LIMIT_PROJECT;
        case url.includes("posts"):
            return ctx.env.RATE_LIMIT_POSTS;
        case url.includes("post"):
            return ctx.env.RATE_LIMIT_POST;
        default:
            return ctx.env.RATE_LIMIT_HEALTH;
    }
}
