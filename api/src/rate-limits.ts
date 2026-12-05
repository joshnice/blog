import { Bindings } from "./types";
import { Context } from "hono";

export async function allowRequestRateLimit(ctx: Context<{ Bindings: Bindings }>) {
    const ip = ctx.req.raw.headers.get("CF-Connecting-IP");

    if (ip == null) {
        return false;
    }

    const limiter = getRateLimiter(ctx.req.path, ctx);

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
