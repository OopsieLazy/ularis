//! Input rules shared by every shell (desktop commands and HTTP handlers).
//!
//! Validation lives here, not in React or Tauri commands, so a task created
//! from the future phone API is held to the exact same limits as one created
//! on the desktop.
//!
//! Limits are measured in Unicode characters (`char`s), matching SQLite's
//! `length()` function used by the `tasks.title` CHECK constraint.

use crate::error::CoreError;

/// Maximum number of characters allowed in a task title.
pub const TITLE_MAX_CHARS: usize = 200;

/// Maximum number of characters allowed in a task's optional notes.
pub const NOTES_MAX_CHARS: usize = 4000;

/// Maximum number of characters allowed in the optional "waiting on" note.
pub const WAITING_ON_MAX_CHARS: usize = 120;

/// Maximum number of characters allowed in a physical day tag's label.
pub const DAY_TAG_LABEL_MAX_CHARS: usize = 80;

/// Maximum number of characters allowed in a project task's optional assignee.
pub const ASSIGNEE_MAX_CHARS: usize = 80;

/// Maximum length of the optional project currency label (e.g. `$`, `USD`).
pub const CURRENCY_MAX_CHARS: usize = 12;

/// Maximum number of explicit non-working dates stored per project.
pub const PROJECT_NON_WORKING_DATES_MAX: usize = 500;

/// Maximum flat task cost in minor units (cents), to keep sync/UI values safe.
pub const PROJECT_COST_MAX_CENTS: i64 = 1_000_000_000_000;

/// Maximum dependency lag in working days.
pub const PROJECT_LAG_MAX_DAYS: i32 = 3650;

/// Maximum number of characters allowed in one day's free-form daily note.
///
/// Generous enough for a journal paragraph or a long reflection (roughly
/// 1,500–2,000 words) while still bounding request/database size.
pub const DAY_NOTE_MAX_CHARS: usize = 10_000;

/// Validate and normalise a task title.
///
/// Leading and trailing whitespace is removed before checking the length, and
/// the trimmed value is returned so callers store exactly what was validated.
///
/// ```
/// use ularis_core::validation::validate_title;
///
/// assert_eq!(validate_title("  Ship it  ").unwrap(), "Ship it");
/// assert!(validate_title("   ").is_err());
/// ```
pub fn validate_title(raw: &str) -> Result<String, CoreError> {
    let trimmed = raw.trim();

    if trimmed.is_empty() {
        return Err(CoreError::Validation(
            "Task title cannot be empty.".to_owned(),
        ));
    }

    if trimmed.chars().count() > TITLE_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Task title must be {TITLE_MAX_CHARS} characters or fewer."
        )));
    }

    Ok(trimmed.to_owned())
}

/// Validate and normalize a project name (same 1–200 character limit as tasks).
pub fn validate_project_title(raw: &str) -> Result<String, CoreError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(CoreError::Validation(
            "Project name cannot be empty.".to_owned(),
        ));
    }
    if trimmed.chars().count() > TITLE_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Project name must be {TITLE_MAX_CHARS} characters or fewer."
        )));
    }
    Ok(trimmed.to_owned())
}

/// Validate a task's notes without altering their formatting.
///
/// Notes may be empty and may contain line breaks; only an excessive total
/// length is rejected so a misbehaving client cannot bloat the local database.
pub fn validate_notes(raw: &str) -> Result<String, CoreError> {
    if raw.chars().count() > NOTES_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Task notes must be {NOTES_MAX_CHARS} characters or fewer."
        )));
    }

    Ok(raw.to_owned())
}

/// Validate and trim the optional "waiting on / delegated to" note.
///
/// Empty means the task is not waiting on anyone. Surrounding whitespace is
/// removed so chips and exports stay tidy, and overlong text is rejected so a
/// misbehaving client cannot bloat sync snapshots.
pub fn validate_waiting_on(raw: &str) -> Result<String, CoreError> {
    let trimmed = raw.trim();
    if trimmed.chars().count() > WAITING_ON_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Waiting on must be {WAITING_ON_MAX_CHARS} characters or fewer."
        )));
    }
    Ok(trimmed.to_owned())
}

/// Validate and normalise a physical day tag label. Empty labels are allowed
/// (the UI shows a fallback name), but excessive length or control characters
/// are rejected so labels stay printable and safe in QR sheets.
pub fn validate_day_tag_label(raw: &str) -> Result<String, CoreError> {
    let trimmed = raw.trim();
    if trimmed.chars().count() > DAY_TAG_LABEL_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Tag label must be {DAY_TAG_LABEL_MAX_CHARS} characters or fewer."
        )));
    }
    if trimmed.chars().any(|character| character.is_control()) {
        return Err(CoreError::Validation(
            "Tag label cannot contain control characters.".to_owned(),
        ));
    }
    Ok(trimmed.to_owned())
}

/// Validate and trim an optional task assignee label.
pub fn validate_assignee(raw: &str) -> Result<String, CoreError> {
    let trimmed = raw.trim();
    if trimmed.chars().count() > ASSIGNEE_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Assignee must be {ASSIGNEE_MAX_CHARS} characters or fewer."
        )));
    }
    if trimmed.chars().any(|character| character.is_control()) {
        return Err(CoreError::Validation(
            "Assignee cannot contain control characters.".to_owned(),
        ));
    }
    Ok(trimmed.to_owned())
}

/// Validate and trim an optional project currency label.
pub fn validate_currency(raw: &str) -> Result<String, CoreError> {
    let trimmed = raw.trim();
    if trimmed.chars().count() > CURRENCY_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Currency label must be {CURRENCY_MAX_CHARS} characters or fewer."
        )));
    }
    if trimmed.chars().any(|character| character.is_control()) {
        return Err(CoreError::Validation(
            "Currency label cannot contain control characters.".to_owned(),
        ));
    }
    Ok(trimmed.to_owned())
}

/// Validate an optional flat task cost in minor units (cents).
pub fn validate_cost_cents(raw: Option<i64>) -> Result<Option<i64>, CoreError> {
    if let Some(value) = raw {
        if !(0..=PROJECT_COST_MAX_CENTS).contains(&value) {
            return Err(CoreError::Validation(format!(
                "Cost must be between 0 and {PROJECT_COST_MAX_CENTS} cents."
            )));
        }
    }
    Ok(raw)
}

/// Validate a dependency lag in working days.
pub fn validate_lag_days(raw: i32) -> Result<i32, CoreError> {
    if !(0..=PROJECT_LAG_MAX_DAYS).contains(&raw) {
        return Err(CoreError::Validation(format!(
            "Dependency lag must be between 0 and {PROJECT_LAG_MAX_DAYS} working days."
        )));
    }
    Ok(raw)
}

/// Validate a daily note body, preserving its formatting exactly.
///
/// Empty and whitespace-only bodies are *not* rejected here: they mean "clear
/// this day's note" and are handled by `Database::save_day_note`. This function
/// only enforces the maximum character count so a misbehaving client cannot
/// bloat the database.
pub fn validate_day_note_body(raw: &str) -> Result<String, CoreError> {
    if raw.chars().count() > DAY_NOTE_MAX_CHARS {
        return Err(CoreError::Validation(format!(
            "Daily note must be {DAY_NOTE_MAX_CHARS} characters or fewer."
        )));
    }

    Ok(raw.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn daily_note_limit_is_measured_in_characters_and_formatting_is_kept() {
        let at_limit = "é".repeat(DAY_NOTE_MAX_CHARS);
        assert_eq!(
            validate_day_note_body(&at_limit).expect("limit is allowed"),
            at_limit
        );

        let too_long = "é".repeat(DAY_NOTE_MAX_CHARS + 1);
        let error = validate_day_note_body(&too_long).expect_err("over limit fails");
        assert!(matches!(error, CoreError::Validation(_)));

        let formatted = "  line one\nline two  ";
        assert_eq!(
            validate_day_note_body(formatted).expect("formatting preserved"),
            formatted
        );
    }

    #[test]
    fn title_is_trimmed_before_being_returned() {
        assert_eq!(
            validate_title("  Write the handoff  ").expect("valid title"),
            "Write the handoff"
        );
    }

    #[test]
    fn blank_titles_are_rejected() {
        for blank in ["", "   ", "\t\n", "\u{00a0}"] {
            let error = validate_title(blank).expect_err("blank title must fail");
            assert!(matches!(error, CoreError::Validation(_)));
        }
    }

    #[test]
    fn title_length_is_counted_in_characters_not_bytes() {
        // 201 multi-byte characters: byte length is larger, but character count
        // is what the 200-character rule (and SQLite's CHECK) measures.
        let too_long = "é".repeat(TITLE_MAX_CHARS + 1);
        assert!(validate_title(&too_long).is_err());

        let at_limit = "é".repeat(TITLE_MAX_CHARS);
        assert_eq!(
            validate_title(&at_limit).expect("200 characters is allowed"),
            at_limit
        );
    }

    #[test]
    fn notes_keep_formatting_and_have_their_own_limit() {
        let notes = "line one\nline two";
        assert_eq!(validate_notes(notes).expect("valid notes"), notes);

        let too_long = "x".repeat(NOTES_MAX_CHARS + 1);
        assert!(validate_notes(&too_long).is_err());
    }

    #[test]
    fn project_metadata_is_trimmed_and_bounded() {
        assert_eq!(validate_assignee("  Me  ").expect("assignee"), "Me");
        assert_eq!(validate_currency("  USD  ").expect("currency"), "USD");
        assert!(validate_assignee("").expect("empty assignee").is_empty());
        assert!(validate_currency("").expect("empty currency").is_empty());
        assert!(validate_assignee(&"a".repeat(ASSIGNEE_MAX_CHARS + 1)).is_err());
        assert!(validate_currency(&"c".repeat(CURRENCY_MAX_CHARS + 1)).is_err());
        assert!(validate_assignee("a\nb").is_err());
        assert!(validate_currency("U\nSD").is_err());
        assert_eq!(validate_cost_cents(None).expect("no cost"), None);
        assert_eq!(validate_cost_cents(Some(0)).expect("free"), Some(0));
        assert!(validate_cost_cents(Some(-1)).is_err());
        assert!(validate_cost_cents(Some(PROJECT_COST_MAX_CENTS + 1)).is_err());
        assert_eq!(validate_lag_days(0).expect("zero lag"), 0);
        assert!(validate_lag_days(-1).is_err());
        assert!(validate_lag_days(PROJECT_LAG_MAX_DAYS + 1).is_err());
    }

    #[test]
    fn waiting_on_is_trimmed_and_bounded() {
        assert_eq!(
            validate_waiting_on("  Alex  ").expect("trimmed name"),
            "Alex"
        );
        assert_eq!(validate_waiting_on("   ").expect("empty allowed"), "");
        let at_limit = "x".repeat(WAITING_ON_MAX_CHARS);
        assert_eq!(
            validate_waiting_on(&at_limit).expect("limit allowed"),
            at_limit
        );
        let too_long = "x".repeat(WAITING_ON_MAX_CHARS + 1);
        assert!(matches!(
            validate_waiting_on(&too_long),
            Err(CoreError::Validation(_))
        ));
    }
}
