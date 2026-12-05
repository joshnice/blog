import { Hono } from 'hono'
import { cors } from 'hono/cors';
import { Bindings } from "./types";
import { PostsRoute } from './posts';
import { PostRoute } from './post';
import { ProjectsRoute } from './projects';
import { ProjectRoute } from './project';
import { HealthCheckRoute } from './health-check';
import { allowRequestRateLimit } from './rate-limits';

const app = new Hono<{ Bindings: Bindings }>();

app.use(cors());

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

export default app
