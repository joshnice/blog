export type Bindings = {
    DB: D1Database;
    AWS_S3_ACCESS_KEY: string;
    AWS_S3_SECRET_ACCESS_KEY: string;
    AWS_S3_REGION: string;
    RATE_LIMIT_HEALTH: RateLimit;
    RATE_LIMIT_POSTS: RateLimit;
    RATE_LIMIT_POST: RateLimit;
    RATE_LIMIT_PROJECTS: RateLimit;
    RATE_LIMIT_PROJECT: RateLimit;
    HERMES_API_KEY: string;
    TABLE_VIEW_KEY: string;
    PUBLIC_WEB_URL: string;
}
  