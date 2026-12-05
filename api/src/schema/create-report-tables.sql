create table if not exists report_tables (
    id text primary key,
    slug text not null unique,
    title text not null,
    columns text not null,
    rows text not null,
    created_at text not null,
    expires_at text not null
);

create index if not exists report_tables_expires_at on report_tables (expires_at);
