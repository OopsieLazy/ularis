//! Shared SQLite text encoding for storage repositories.
//!
//! SQLite has no dedicated date/time type, so Tabular stores:
//! - **calendar days** (`task_date`, `day_notes.date`) as `YYYY-MM-DD` text;
//! - **instants** (`*_at`) as UTC RFC 3339 text with millisecond precision and
//!   a trailing `Z`, e.g. `2026-12-18T08:00:00.000Z`.
//!
//! Both task and note repositories use these helpers so their formats can
//! never drift apart (which would confuse future sync).

use chrono::{DateTime, NaiveDate, SecondsFormat, SubsecRound, Utc};

use crate::error::CoreError;

/// Format a local calendar day the way SQLite stores it (`YYYY-MM-DD`).
pub(super) fn format_date(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

/// Format a UTC instant consistently: `2026-12-18T08:00:00.000Z`.
pub(super) fn format_timestamp(timestamp: DateTime<Utc>) -> String {
    timestamp.to_rfc3339_opts(SecondsFormat::Millis, true)
}

/// Current UTC time truncated to milliseconds.
///
/// SQLite stores timestamps with millisecond precision (see
/// `format_timestamp`). Truncating *before* building the value we return means
/// the value held in memory is identical to what is read back later, so
/// timestamp assertions in the UI and future sync comparisons don't see phantom
/// differences in sub-millisecond digits.
pub(super) fn now_utc() -> DateTime<Utc> {
    Utc::now().trunc_subsecs(3)
}

/// Parse a stored `YYYY-MM-DD` calendar day. Invalid text becomes
/// `CoreError::CorruptData` instead of silently dropping the row.
pub(super) fn parse_stored_date(value: &str) -> Result<NaiveDate, CoreError> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d")
        .map_err(|_| CoreError::CorruptData(format!("invalid stored date '{value}'")))
}

/// Parse a stored RFC 3339 timestamp into UTC. `column` is only used in the
/// corruption message so a hand-edited row is easy to diagnose.
pub(super) fn parse_stored_timestamp(
    value: &str,
    column: &str,
) -> Result<DateTime<Utc>, CoreError> {
    DateTime::parse_from_rfc3339(value)
        .map(|parsed| parsed.with_timezone(&Utc))
        .map_err(|_| CoreError::CorruptData(format!("invalid {column} timestamp '{value}'")))
}
