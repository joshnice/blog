import { Hono } from 'hono'
import { cors } from 'hono/cors';
import { Bindings } from "./types";
import { PostsRoute } from './posts';
import { PostRoute } from './post';
import { ProjectsRoute } from './projects';
import { ProjectRoute } from './project';
import { HealthCheckRoute } from './health-check';
import { TablesRoute } from './tables';
import { allowRequestRateLimit } from './rate-limits';

const app = new Hono<{ Bindings: Bindings }>();

const allowedOrigins = new Set([
    "https://www.joshliamnice.co.uk",
    "https://joshliamnice.co.uk",
    "http://localhost:5173",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:4173",
]);

app.use("*", cors({
    origin: origin => allowedOrigins.has(origin) ? origin : undefined,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400,
}));

app.use(async (ctx, next) => {
    try {
        const rateLimit = await allowRequestRateLimit(ctx);

        if (!rateLimit) {
            return ctx.text("Rate limit hit", 429);
        }
    } catch (error) {
        // Don't let a rate limiter failure take the whole API down.
        console.error(`Rate limit check failed for ${ctx.req.path}`, error);
    }

    await next();
});

app.onError((error, ctx) => {
    console.error(`Unhandled error for ${ctx.req.method} ${ctx.req.path}`, error);

    return ctx.text("Internal Server Error", 500);
});

app.route("/health-check", HealthCheckRoute);
app.route("/posts", PostsRoute);
app.route("/post", PostRoute);
app.route("/projects", ProjectsRoute);
app.route("/project", ProjectRoute);
app.route("/tables", TablesRoute);

export default {
    fetch: app.fetch,
    async scheduled(_controller: ScheduledController, env: Bindings, _ctx: ExecutionContext): Promise<void> {
        const now = new Date().toISOString();

        await env.DB.prepare("delete from report_tables where expires_at <= ?").bind(now).run();
    },
} satisfies ExportedHandler<Bindings>;
