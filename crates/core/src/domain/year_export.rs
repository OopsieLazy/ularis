//! Read-only snapshot of one calendar year's tasks and daily notes.
//!
//! Used by M3.8 exports: the desktop shell and the hosted server both return
//! this shape so a year-end overview built in the browser/PWA is identical to
//! one built in the Tauri app. Only active (non-deleted) rows are included.

use serde::{Deserialize, Serialize};

use super::{DayNote, Task};

/// All non-deleted tasks and active daily notes whose local date falls in
/// `year`, ordered chronologically for exports.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YearExport {
    /// Calendar year represented by the export.
    pub year: i32,
    /// Active tasks in the year ordered by `task_date`, then creation order.
    pub tasks: Vec<Task>,
    /// Active day notes in the year ordered by date.
    pub notes: Vec<DayNote>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn year_export_json_uses_camel_case_and_empty_lists() {
        let snapshot = YearExport {
            year: 2026,
            tasks: Vec::new(),
            notes: Vec::new(),
        };
        let json = serde_json::to_value(&snapshot).expect("serialise export");
        assert_eq!(json["year"], 2026);
        assert_eq!(json["tasks"], serde_json::json!([]));
        assert_eq!(json["notes"], serde_json::json!([]));
    }
}
