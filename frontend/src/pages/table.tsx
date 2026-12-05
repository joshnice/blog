import { FormEvent, Fragment, ReactNode, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getTable, TableApiError } from "../api/api-functions";
import { clearLinkToken, clearStoredTableKey, getLinkToken, getStoredTableKey, storeTableKey } from "../api/table-key";
import { LoadingBarComponent } from "../components/loading-bar";
import { PageContainer } from "../components/page-container";
import { AgentTable } from "../constants-and-types/table-types";

type TableErrorKind = "expired" | "not-found" | "unknown";

type TableErrorState = {
    kind: TableErrorKind;
    message: string;
};

const URL_PATTERN = /(https?:\/\/[^\s]+)/g;
const NUMERIC_PATTERN = /^[-+]?[$€£]?\s?\d[\d,]*(\.\d+)?\s?%?$/;

export const TablePage = () => {
    const { slug } = useParams<{ slug: string }>();
    const [viewKey, setViewKey] = useState<string | null>(() => getStoredTableKey());
    const [linkToken, setLinkToken] = useState<string | null>(() => getLinkToken());
    const [keyInput, setKeyInput] = useState("");
    const [keyError, setKeyError] = useState<string | null>(null);
    const [table, setTable] = useState<AgentTable | null>(null);
    const [error, setError] = useState<TableErrorState | null>(null);
    const [reloadToken, setReloadToken] = useState(0);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (slug == null) {
            return;
        }

        const credential = linkToken ?? viewKey;

        if (credential == null) {
            return;
        }

        const usingLinkToken = linkToken != null;
        let cancelled = false;

        setTable(null);
        setError(null);

        getTable(slug, credential)
            .then(result => {
                if (!cancelled) {
                    setTable(result);
                }
            })
            .catch((caught: unknown) => {
                if (cancelled) {
                    return;
                }

                if (caught instanceof TableApiError) {
                    if (caught.status === 401) {
                        if (usingLinkToken) {
                            clearLinkToken();
                            setLinkToken(null);
                            setKeyError("This link is no longer valid. Enter the view key to view the table.");
                            return;
                        }

                        clearStoredTableKey();
                        setViewKey(null);
                        setKeyError("That key wasn't accepted. Check it and try again.");
                        return;
                    }

                    if (caught.status === 410) {
                        setError({ kind: "expired", message: "This table has expired." });
                        return;
                    }

                    if (caught.status === 404) {
                        setError({ kind: "not-found", message: "This table doesn't exist. The link may be wrong or the table may have been removed." });
                        return;
                    }

                    setError({ kind: "unknown", message: caught.message });
                    return;
                }

                setError({ kind: "unknown", message: "Could not load the table. Check your connection and try again." });
            });

        return () => {
            cancelled = true;
        };
    }, [slug, linkToken, viewKey, reloadToken]);

    useEffect(() => {
        if (!copied) {
            return;
        }

        const timer = window.setTimeout(() => setCopied(false), 2000);

        return () => window.clearTimeout(timer);
    }, [copied]);

    const handleKeySubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const key = keyInput.trim();

        if (key.length === 0) {
            setKeyError("Enter the view key.");
            return;
        }

        setKeyError(null);
        setKeyInput("");
        clearLinkToken();
        setLinkToken(null);
        storeTableKey(key);
        setViewKey(key);
    };

    const handleForgetKey = () => {
        clearStoredTableKey();
        clearLinkToken();
        setViewKey(null);
        setLinkToken(null);
        setTable(null);
        setError(null);
        setKeyError(null);
    };

    const handleCopyLink = async () => {
        setCopied(await copyToClipboard(window.location.href));
    };

    if (slug == null) {
        return (
            <ErrorState
                kind="not-found"
                message="No table was specified."
                onRetry={() => setReloadToken(token => token + 1)}
                onForget={handleForgetKey}
            />
        );
    }

    if (viewKey == null && linkToken == null) {
        return (
            <KeyGate
                value={keyInput}
                error={keyError}
                onChange={setKeyInput}
                onSubmit={handleKeySubmit}
            />
        );
    }

    if (error != null) {
        return (
            <ErrorState
                kind={error.kind}
                message={error.message}
                onRetry={() => setReloadToken(token => token + 1)}
                onForget={handleForgetKey}
            />
        );
    }

    if (table == null) {
        return (
            <PageContainer>
                <div className="flex flex-1 flex-col items-center justify-center gap-4 py-16">
                    <p className="text-sm text-slate-400">Loading table...</p>
                    <div className="w-full max-w-sm">
                        <LoadingBarComponent />
                    </div>
                </div>
            </PageContainer>
        );
    }

    const numericColumns = table.columns.map((_, index) => isNumericColumn(table.rows, index));
    const rowLabel = `${table.rows.length} ${table.rows.length === 1 ? "row" : "rows"}`;
    const expiryLabel = formatExpiry(table.expiresAt);

    return (
        <PageContainer>
            <div className="flex flex-col gap-5 py-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                        <h1 data-testid="table-title" className="break-words text-2xl font-semibold text-white sm:text-3xl">
                            {table.title}
                        </h1>
                        <p className="mt-1 text-sm text-slate-400">
                            {rowLabel} · Created {formatDate(table.createdAt)} · Expires {formatDate(table.expiresAt)}
                            {expiryLabel.length > 0 && ` (${expiryLabel})`}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <ActionButton onClick={handleCopyLink} testId="table-copy-link">
                            {copied ? "Copied" : "Copy link"}
                        </ActionButton>
                        <ActionButton onClick={() => setReloadToken(token => token + 1)}>
                            Refresh
                        </ActionButton>
                        <ActionButton onClick={handleForgetKey} testId="table-forget-key">
                            Forget key
                        </ActionButton>
                    </div>
                </div>

                {table.rows.length === 0 ? (
                    <p className="rounded-lg border border-slate-700 bg-[#22272e] p-6 text-center text-slate-400">
                        This table has no rows.
                    </p>
                ) : (
                    <>
                        <div className="hidden max-h-[70vh] overflow-auto rounded-lg border border-slate-700 sm:block">
                            <table data-testid="table-view" className="w-full border-collapse text-left text-sm">
                                <caption className="sr-only">{table.title}</caption>
                                <thead className="sticky top-0 z-10 bg-[#22272e]">
                                    <tr className="border-b border-slate-600">
                                        {table.columns.map((column, index) => (
                                            <th
                                                key={column}
                                                scope="col"
                                                className={`whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400 ${numericColumns[index] ? "text-right" : "text-left"}`}
                                            >
                                                {column}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {table.rows.map((row, rowIndex) => (
                                        <tr
                                            key={rowIndex}
                                            data-testid="table-row"
                                            className="border-b border-slate-700/70 last:border-0 odd:bg-slate-800/30"
                                        >
                                            {table.columns.map((column, columnIndex) => (
                                                <td
                                                    key={`${rowIndex}-${column}`}
                                                    className={`px-3 py-2.5 align-top text-slate-100 ${numericColumns[columnIndex] ? "whitespace-nowrap text-right" : "whitespace-pre-wrap break-words text-left"}`}
                                                >
                                                    <CellContent value={row[columnIndex]} />
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div data-testid="table-mobile-list" className="flex flex-col gap-3 sm:hidden">
                            {table.rows.map((row, rowIndex) => (
                                <article
                                    key={rowIndex}
                                    data-testid="table-mobile-card"
                                    className="rounded-lg border border-slate-700 bg-[#22272e] p-4"
                                >
                                    <dl className="grid grid-cols-[minmax(5.5rem,auto)_1fr] gap-x-3 gap-y-2">
                                        {table.columns.map((column, columnIndex) => (
                                            <Fragment key={column}>
                                                <dt className="text-[11px] uppercase tracking-wide text-slate-400">{column}</dt>
                                                <dd className="whitespace-pre-wrap break-words text-sm text-slate-100">
                                                    <CellContent value={row[columnIndex]} />
                                                </dd>
                                            </Fragment>
                                        ))}
                                    </dl>
                                </article>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </PageContainer>
    );
};

const KeyGate = ({
    value,
    error,
    onChange,
    onSubmit,
}: {
    value: string;
    error: string | null;
    onChange: (value: string) => void;
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) => (
    <PageContainer>
        <div className="flex flex-1 items-center justify-center py-10">
            <form
                onSubmit={onSubmit}
                data-testid="table-key-gate"
                className="w-full max-w-md rounded-xl border border-slate-700 bg-[#22272e] p-6 shadow-lg"
            >
                <h1 className="text-2xl font-semibold text-white">Protected table</h1>
                <p className="mt-2 text-sm text-slate-400">
                    Enter the view key to open this table. It is stored in this browser only.
                </p>

                <label htmlFor="table-view-key" className="mt-5 block text-sm font-medium text-slate-200">
                    View key
                </label>
                <input
                    id="table-view-key"
                    data-testid="table-key-input"
                    data-sentry-mask
                    type="password"
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={value}
                    onChange={event => onChange(event.target.value)}
                    className="mt-2 w-full rounded-md border border-slate-600 bg-[#2d333b] px-3 py-2 text-white outline-none transition-colors focus:border-sky-500 focus:ring-2 focus:ring-sky-500/40"
                />

                {error != null && (
                    <p role="alert" className="mt-2 text-sm text-red-400">
                        {error}
                    </p>
                )}

                <button
                    data-testid="table-key-submit"
                    type="submit"
                    className="mt-5 w-full rounded-md bg-sky-600 px-4 py-2 font-medium text-white transition-colors hover:bg-sky-500"
                >
                    Open table
                </button>
            </form>
        </div>
    </PageContainer>
);

const ErrorState = ({
    kind,
    message,
    onRetry,
    onForget,
}: {
    kind: TableErrorKind;
    message: string;
    onRetry: () => void;
    onForget: () => void;
}) => {
    const title = kind === "expired"
        ? "This table has expired"
        : kind === "not-found"
            ? "Table not found"
            : "Could not load table";

    return (
        <PageContainer>
            <div
                data-testid={kind === "expired" ? "table-expired" : "table-error"}
                className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center"
            >
                <h1 className="text-2xl font-semibold text-white">{title}</h1>
                <p className="max-w-md text-slate-400">
                    {kind === "expired"
                        ? "Tables are kept for 7 days. Ask Hermes to create a new one."
                        : message}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                    {kind === "unknown" && (
                        <ActionButton onClick={onRetry}>Try again</ActionButton>
                    )}
                    <ActionButton onClick={onForget}>Forget key</ActionButton>
                </div>
            </div>
        </PageContainer>
    );
};

const ActionButton = ({
    children,
    onClick,
    testId,
}: {
    children: ReactNode;
    onClick: () => void;
    testId?: string;
}) => (
    <button
        type="button"
        onClick={onClick}
        data-testid={testId}
        className="rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-200 transition-colors hover:bg-slate-700"
    >
        {children}
    </button>
);

const CellContent = ({ value }: { value: string | undefined }) => {
    if (value == null || value.length === 0) {
        return <span className="text-slate-600">—</span>;
    }

    const parts = value.split(URL_PATTERN);

    return (
        <>
            {parts.map((part, index) =>
                part.startsWith("http://") || part.startsWith("https://") ? (
                    <a
                        key={index}
                        href={part}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="break-all text-sky-400 hover:underline"
                    >
                        {part}
                    </a>
                ) : (
                    <span key={index}>{part}</span>
                )
            )}
        </>
    );
};

function isNumericColumn(rows: string[][], columnIndex: number): boolean {
    let sawValue = false;

    for (const row of rows) {
        const value = (row[columnIndex] ?? "").trim();

        if (value.length === 0) {
            continue;
        }

        if (!NUMERIC_PATTERN.test(value)) {
            return false;
        }

        sawValue = true;
    }

    return sawValue;
}

function formatDate(value: string): string {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "unknown";
    }

    return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatExpiry(value: string): string {
    const expiry = Date.parse(value);

    if (!Number.isFinite(expiry)) {
        return "";
    }

    const days = Math.ceil((expiry - Date.now()) / 86_400_000);

    if (days <= 0) {
        return "today";
    }

    if (days === 1) {
        return "tomorrow";
    }

    return `in ${days} days`;
}

async function copyToClipboard(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        try {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            textArea.style.position = "fixed";
            textArea.style.opacity = "0";
            document.body.appendChild(textArea);
            textArea.select();
            const copied = document.execCommand("copy");
            document.body.removeChild(textArea);
            return copied;
        } catch {
            return false;
        }
    }
}
