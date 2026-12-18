//! The `DayNote` domain model: one free-form note per local calendar day.

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};

/// A note attached to a specific local day (a journal line, a win, a reminder).
///
/// There is at most one **active** note per date. Clearing a note soft-deletes
/// its row (`deleted_at`) and wipes the body; saving again revives that row, so
/// the date's identity stays stable for future sync.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayNote {
    /// Local calendar day the note belongs to (`YYYY-MM-DD`).
    pub date: NaiveDate,
    /// The note text exactly as the user wrote it (never whitespace-only for
    /// an active note; line breaks and leading spaces are preserved).
    pub body: String,
    /// When this date's note row was first created, in UTC.
    pub created_at: DateTime<Utc>,
    /// Last modification time in UTC; bumped on every save or clear.
    pub updated_at: DateTime<Utc>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_uses_camel_case_and_iso_values() {
        let created_at = DateTime::parse_from_rfc3339("2026-12-18T08:00:00Z")
            .expect("valid timestamp")
            .with_timezone(&Utc);
        let note = DayNote {
            date: NaiveDate::from_ymd_opt(2026, 12, 18).expect("valid date"),
            body: "Steady beats perfect.".to_owned(),
            created_at,
            updated_at: created_at,
        };

        let json = serde_json::to_value(&note).expect("serialise note");
        assert_eq!(json["date"], "2026-12-18");
        assert_eq!(json["body"], "Steady beats perfect.");
        assert_eq!(json["createdAt"], "2026-12-18T08:00:00Z");
    }
}
