-- Physical day tags (ADR 0015): opaque unique IDs mapped to calendar days for
-- QR/NFC wall-calendar scanning. Tags carry only their ID URL, never task
-- content; a small set of physical tags can be reassigned to different days
-- without rewriting QR/NFC payloads.
CREATE TABLE day_tags (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL DEFAULT '' CHECK (length(label) <= 80),
    assigned_date TEXT NULL CHECK (
        assigned_date IS NULL OR assigned_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    ),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT NULL
);

CREATE INDEX idx_day_tags_assigned_date
    ON day_tags(assigned_date) WHERE deleted_at IS NULL;
