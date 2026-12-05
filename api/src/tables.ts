import { Hono } from "hono";
import { Bindings } from "./types";

const TABLE_EXPIRY_DAYS = 7;
const MAX_TITLE_LENGTH = 120;
const MAX_COLUMNS = 30;
const MAX_COLUMN_NAME_LENGTH = 100;
const MAX_ROWS = 500;
const MAX_CELL_LENGTH = 2000;
const MAX_BODY_BYTES = 1_000_000;
const SLUG_RANDOM_LENGTH = 4;
const SLUG_MAX_BASE_LENGTH = 60;
const SLUG_ATTEMPTS = 5;

type CellInput = string | number | boolean | null;

type ParsedTable = {
    title: string;
    columns: string[];
    rows: string[][];
};

type ValidationResult = { table: ParsedTable } | { error: string };

type StoredTable = {
    slug: string;
    title: string;
    columns: string;
    rows: string;
    created_at: string;
    expires_at: string;
};

export const TablesRoute = new Hono<{ Bindings: Bindings }>();

TablesRoute.use("*", async (ctx, next) => {
    if (ctx.req.method === "GET" || ctx.req.method === "HEAD" || ctx.req.method === "OPTIONS") {
        await next();
        return;
    }

    const expectedKey = ctx.env.HERMES_API_KEY;

    if (expectedKey == null || expectedKey.length === 0) {
        console.error("Table API agent key is not configured");
        return ctx.json({ error: "Table API is not configured" }, 500);
    }

    const providedKey = parseBearerToken(ctx.req.header("Authorization"));

    if (providedKey == null || !(await secureEquals(providedKey, expectedKey))) {
        return ctx.json({ error: "Unauthorized" }, 401);
    }

    await next();
});

TablesRoute.post("/", async (ctx) => {
    const viewKey = ctx.env.TABLE_VIEW_KEY;

    if (viewKey == null || viewKey.length === 0) {
        console.error("Table API view key is not configured");
        return ctx.json({ error: "Table API is not configured" }, 500);
    }

    const contentLength = Number(ctx.req.header("Content-Length") ?? "0");

    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        return ctx.json({ error: "Request body is too large" }, 413);
    }

    const rawBody = await ctx.req.text();

    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
        return ctx.json({ error: "Request body is too large" }, 413);
    }

    let body: unknown;

    try {
        body = JSON.parse(rawBody);
    } catch {
        return ctx.json({ error: "Request body must be valid JSON" }, 400);
    }

    const validation = validateCreateTable(body);

    if ("error" in validation) {
        return ctx.json({ error: validation.error }, 400);
    }

    const { title, columns, rows } = validation.table;
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + TABLE_EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const slugBase = slugify(title);

    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
        const slug = `${slugBase}-${randomSuffix(SLUG_RANDOM_LENGTH)}`;

        try {
            await ctx.env.DB.prepare(
                `insert into report_tables (id, slug, title, columns, rows, created_at, expires_at)
                 values (?, ?, ?, ?, ?, ?, ?)`
            )
                .bind(
                    crypto.randomUUID(),
                    slug,
                    title,
                    JSON.stringify(columns),
                    JSON.stringify(rows),
                    createdAt.toISOString(),
                    expiresAt
                )
                .run();

            const webUrl = (ctx.env.PUBLIC_WEB_URL || "https://www.joshliamnice.co.uk").replace(/\/+$/, "");
            const token = await createLinkToken(slug, expiresAt, viewKey);
            const url = `${webUrl}/tables/${slug}#token=${token}`;

            return ctx.json({ slug, url, expiresAt }, 201, {
                "Location": url,
                "Cache-Control": "no-store",
            });
        } catch (error) {
            if (!isUniqueConstraintError(error) || attempt === SLUG_ATTEMPTS - 1) {
                throw error;
            }
        }
    }

    throw new Error("Could not generate a unique table slug");
});

TablesRoute.get("/:slug", async (ctx) => {
    const slug = ctx.req.param("slug");
    const viewKey = ctx.env.TABLE_VIEW_KEY;

    if (viewKey == null || viewKey.length === 0) {
        console.error("Table API view key is not configured");
        return ctx.json({ error: "Table API is not configured" }, 500);
    }

    const providedKey = parseBearerToken(ctx.req.header("Authorization"));
    let linkTokenExpiry: number | null = null;
    let authorised = false;

    if (providedKey != null) {
        if (await secureEquals(providedKey, viewKey)) {
            authorised = true;
        } else {
            linkTokenExpiry = await verifyLinkToken(providedKey, slug, viewKey);
            authorised = linkTokenExpiry != null;
        }
    }

    if (!authorised) {
        return ctx.json({ error: "Unauthorized" }, 401, { "Cache-Control": "no-store" });
    }

    const row = await ctx.env.DB.prepare(
        `select slug, title, columns, rows, created_at, expires_at
         from report_tables
         where slug = ?`
    )
        .bind(slug)
        .first<StoredTable>();

    if (row == null) {
        return ctx.json({ error: "Table not found" }, 404, { "Cache-Control": "no-store" });
    }

    if (linkTokenExpiry != null && Date.parse(row.expires_at) !== linkTokenExpiry) {
        return ctx.json({ error: "Unauthorized" }, 401, { "Cache-Control": "no-store" });
    }

    const expiresAt = Date.parse(row.expires_at);

    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        return ctx.json({ error: "Table has expired" }, 410, { "Cache-Control": "no-store" });
    }

    return ctx.json(
        {
            slug: row.slug,
            title: row.title,
            columns: JSON.parse(row.columns),
            rows: JSON.parse(row.rows),
            createdAt: row.created_at,
            expiresAt: row.expires_at,
        },
        200,
        { "Cache-Control": "no-store" }
    );
});

function validateCreateTable(value: unknown): ValidationResult {
    if (!isPlainObject(value)) {
        return { error: "Request body must be a JSON object" };
    }

    if (typeof value.title !== "string") {
        return { error: "title must be a string" };
    }

    const title = value.title.trim();

    if (title.length === 0) {
        return { error: "title must not be empty" };
    }

    if (title.length > MAX_TITLE_LENGTH) {
        return { error: `title must be ${MAX_TITLE_LENGTH} characters or fewer` };
    }

    if (!Array.isArray(value.columns)) {
        return { error: "columns must be an array" };
    }

    if (value.columns.length === 0) {
        return { error: "columns must contain at least one column" };
    }

    if (value.columns.length > MAX_COLUMNS) {
        return { error: `columns must contain ${MAX_COLUMNS} columns or fewer` };
    }

    const columns: string[] = [];
    const fingerprints = new Set<string>();

    for (let index = 0; index < value.columns.length; index++) {
        const column = value.columns[index];

        if (typeof column !== "string") {
            return { error: `columns[${index}] must be a string` };
        }

        const name = column.trim();

        if (name.length === 0) {
            return { error: `columns[${index}] must not be empty` };
        }

        if (name.length > MAX_COLUMN_NAME_LENGTH) {
            return { error: `columns[${index}] must be ${MAX_COLUMN_NAME_LENGTH} characters or fewer` };
        }

        const fingerprint = name.toLowerCase();

        if (fingerprints.has(fingerprint)) {
            return { error: `columns[${index}] duplicates "${name}"` };
        }

        fingerprints.add(fingerprint);
        columns.push(name);
    }

    if (!Array.isArray(value.rows)) {
        return { error: "rows must be an array" };
    }

    if (value.rows.length > MAX_ROWS) {
        return { error: `rows must contain ${MAX_ROWS} rows or fewer` };
    }

    const rows: string[][] = [];

    for (let index = 0; index < value.rows.length; index++) {
        const row = value.rows[index];

        if (Array.isArray(row)) {
            const parsedRow = parseArrayRow(row, columns, index);

            if ("error" in parsedRow) {
                return parsedRow;
            }

            rows.push(parsedRow.cells);
            continue;
        }

        if (isPlainObject(row)) {
            const parsedRow = parseObjectRow(row, columns, index);

            if ("error" in parsedRow) {
                return parsedRow;
            }

            rows.push(parsedRow.cells);
            continue;
        }

        return { error: `rows[${index}] must be an array or an object` };
    }

    return { table: { title, columns, rows } };
}

function parseArrayRow(
    row: unknown[],
    columns: string[],
    rowIndex: number
): { cells: string[] } | { error: string } {
    if (row.length !== columns.length) {
        return { error: `rows[${rowIndex}] has ${row.length} values, expected ${columns.length}` };
    }

    const cells: string[] = [];

    for (let columnIndex = 0; columnIndex < row.length; columnIndex++) {
        const cell = normalizeCell(row[columnIndex], `rows[${rowIndex}][${columnIndex}]`);

        if ("error" in cell) {
            return cell;
        }

        cells.push(cell.value);
    }

    return { cells };
}

function parseObjectRow(
    row: Record<string, unknown>,
    columns: string[],
    rowIndex: number
): { cells: string[] } | { error: string } {
    for (const key of Object.keys(row)) {
        if (!columns.includes(key)) {
            return { error: `rows[${rowIndex}] has unknown column "${key}"` };
        }
    }

    const cells: string[] = [];

    for (const column of columns) {
        if (!Object.prototype.hasOwnProperty.call(row, column)) {
            return { error: `rows[${rowIndex}] is missing column "${column}"` };
        }

        const cell = normalizeCell(row[column], `rows[${rowIndex}]["${column}"]`);

        if ("error" in cell) {
            return cell;
        }

        cells.push(cell.value);
    }

    return { cells };
}

function normalizeCell(value: unknown, path: string): { value: string } | { error: string } {
    if (value == null) {
        return { value: "" };
    }

    if (typeof value === "string") {
        if (value.length > MAX_CELL_LENGTH) {
            return { error: `${path} must be ${MAX_CELL_LENGTH} characters or fewer` };
        }

        return { value };
    }

    if (typeof value === "number" || typeof value === "boolean") {
        const normalised = String(value);

        if (normalised.length > MAX_CELL_LENGTH) {
            return { error: `${path} must be ${MAX_CELL_LENGTH} characters or fewer` };
        }

        return { value: normalised };
    }

    return { error: `${path} must be a string, number, boolean or null` };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function slugify(title: string): string {
    const slug = title
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, SLUG_MAX_BASE_LENGTH)
        .replace(/-+$/g, "");

    return slug.length > 0 ? slug : "table";
}

function randomSuffix(length: number): string {
    const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
    const bytes = crypto.getRandomValues(new Uint8Array(length));

    return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join("");
}

function parseBearerToken(header: string | undefined): string | null {
    if (header == null) {
        return null;
    }

    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    const token = match?.[1]?.trim();

    return token != null && token.length > 0 ? token : null;
}

async function secureEquals(provided: string, expected: string): Promise<boolean> {
    const encoder = new TextEncoder();
    const [providedHash, expectedHash] = await Promise.all([
        crypto.subtle.digest("SHA-256", encoder.encode(provided)),
        crypto.subtle.digest("SHA-256", encoder.encode(expected)),
    ]);

    const providedBytes = new Uint8Array(providedHash);
    const expectedBytes = new Uint8Array(expectedHash);

    let difference = 0;

    for (let index = 0; index < providedBytes.length; index++) {
        difference |= providedBytes[index] ^ expectedBytes[index];
    }

    return difference === 0;
}

async function createLinkToken(slug: string, expiresAt: string, secret: string): Promise<string> {
    const expiresAtMs = Date.parse(expiresAt);

    if (!Number.isFinite(expiresAtMs)) {
        throw new Error("Cannot create a link token with an invalid expiry");
    }

    const signature = await signLink(`${slug}.${expiresAtMs}`, secret);

    return `${expiresAtMs}.${signature}`;
}

async function verifyLinkToken(token: string, slug: string, secret: string): Promise<number | null> {
    const separator = token.indexOf(".");

    if (separator <= 0) {
        return null;
    }

    const expiresAtText = token.slice(0, separator);
    const signature = token.slice(separator + 1).toLowerCase();

    if (!/^\d+$/.test(expiresAtText) || !/^[0-9a-f]{64}$/.test(signature)) {
        return null;
    }

    const expiresAtMs = Number(expiresAtText);

    if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= 0) {
        return null;
    }

    const expectedSignature = await signLink(`${slug}.${expiresAtMs}`, secret);

    return await secureEquals(expectedSignature, signature) ? expiresAtMs : null;
}

async function signLink(message: string, secret: string): Promise<string> {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
    );
    const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));

    return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
}

function isUniqueConstraintError(error: unknown): boolean {
    return error instanceof Error && /unique constraint/i.test(error.message);
}
