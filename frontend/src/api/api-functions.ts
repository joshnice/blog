import { Post, PostList, Project, ProjectList } from "@joshnice/types";
import { AgentTable } from "../constants-and-types/table-types";
import { apiUrl } from "./api";

export async function getPosts(): Promise<PostList[]> {
    const response = await fetch(`${apiUrl}/posts/8`, { method: "get" });
    const posts = await response.json();
    return posts;
} 

export async function getPost(postId: string): Promise<Post> {
    const response = await fetch(`${apiUrl}/post/${postId}`, { method: "get" });
    const post = await response.json();
    return post;
}

export async function getProjects(): Promise<ProjectList[]> {
    const response = await fetch(`${apiUrl}/projects`, { method: "get" });
    const projects = await response.json();
    return projects;
}

export async function getProject(id?: string): Promise<Project> {
    const response = await fetch(`${apiUrl}/project/${id}`, { method: "get" });
    const project = await response.json();
    return project;
}

export class TableApiError extends Error {
    public readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = "TableApiError";
        this.status = status;
    }
}

export async function getTable(slug: string, viewKey: string): Promise<AgentTable> {
    const response = await fetch(`${apiUrl}/tables/${encodeURIComponent(slug)}`, {
        method: "get",
        headers: { "Authorization": `Bearer ${viewKey}` },
        cache: "no-store",
    });

    if (!response.ok) {
        let message = `Table request failed (${response.status})`;

        try {
            const body = await response.json() as { error?: unknown };

            if (typeof body.error === "string") {
                message = body.error;
            }
        } catch {
            // Some errors are plain text, so keep the status-based message.
        }

        throw new TableApiError(response.status, message);
    }

    return await response.json() as AgentTable;
}