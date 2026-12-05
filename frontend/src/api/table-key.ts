const TABLE_KEY_STORAGE_KEY = "blog.tables.view-key";

export function getStoredTableKey(): string | null {
    try {
        return window.localStorage.getItem(TABLE_KEY_STORAGE_KEY);
    } catch {
        return null;
    }
}

export function storeTableKey(key: string): void {
    try {
        window.localStorage.setItem(TABLE_KEY_STORAGE_KEY, key);
    } catch {
        // Private browsing or storage disabled: the key still works for this session.
    }
}

export function clearStoredTableKey(): void {
    try {
        window.localStorage.removeItem(TABLE_KEY_STORAGE_KEY);
    } catch {
        // Nothing to clear.
    }
}

export function getLinkToken(): string | null {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = params.get("token")?.trim();

    return token != null && token.length > 0 ? token : null;
}

export function clearLinkToken(): void {
    if (window.location.hash.length === 0) {
        return;
    }

    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
}
