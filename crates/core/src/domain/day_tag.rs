//! Physical day tag (ADR 0015): an opaque unique ID linked to one calendar day.
//!
//! QR labels and NFC NDEF URLs carry only the tag ID (never task text or dates),
//! so a small set of reusable physical tags (for example 7 weekly or 31
//! monthly tags) can be reassigned in the app without rewriting the tags.

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// One physical tag's unique ID + optional label/assigned day.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DayTag {
    pub id: Uuid,
    pub label: String,
    pub assigned_date: Option<NaiveDate>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub deleted_at: Option<DateTime<Utc>>,
}
