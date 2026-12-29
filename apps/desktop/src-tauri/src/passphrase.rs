//! Human-friendly Phone access passphrases (owner request 2026-12-29).
//!
//! A passphrase is 7 lowercase words from a 256-word list joined by `-`
//! (e.g. `amber-cabin-drift-ember-frost-grove-honey`). Seven 8-bit choices
//! give 56 bits of entropy, far beyond what the server's 10-attempts/minute
//! rate limit can guess, while staying short enough to read and type on a
//! phone. Random bytes come from the OS-backed UUIDv4 generator already in
//! the desktop crate (no new dependency).

use uuid::Uuid;

/// 256 simple lowercase words (3–5 letters), each one byte wide for uniform
/// selection from a random byte. Tests enforce length, uniqueness, and ASCII.
const WORDS: [&str; 256] = [
    "able", "ache", "acid", "actor", "adapt", "add", "after", "again", "age", "agent", "baby",
    "back", "bacon", "badge", "bag", "bake", "ball", "band", "bank", "bar", "cabin", "cable",
    "cage", "cake", "calf", "call", "calm", "camp", "can", "canal", "daily", "dairy", "daisy",
    "dance", "dark", "dart", "dash", "data", "date", "dawn", "each", "eager", "eagle", "ear",
    "early", "earn", "earth", "ease", "east", "easy", "fable", "face", "fact", "fade", "fail",
    "fair", "faith", "fall", "false", "fame", "gain", "game", "gap", "gas", "gate", "gauge",
    "gaze", "gear", "gem", "gift", "habit", "hail", "hair", "half", "hall", "hand", "handy",
    "hang", "happy", "hard", "ice", "icon", "idea", "idle", "image", "inch", "index", "ink",
    "inner", "input", "jam", "jar", "jaw", "jazz", "jeans", "jelly", "jewel", "job", "join",
    "joke", "keen", "keep", "key", "kick", "kid", "kind", "king", "kiss", "kit", "kite", "label",
    "labor", "lace", "lady", "lake", "lamb", "lamp", "land", "lane", "large", "magic", "maid",
    "mail", "main", "major", "make", "man", "mango", "manor", "many", "nail", "name", "navy",
    "near", "neat", "neck", "need", "nerve", "nest", "net", "oak", "obey", "ocean", "offer",
    "often", "oil", "old", "olive", "onion", "only", "pace", "pack", "page", "paint", "pair",
    "palm", "pan", "panda", "panel", "panic", "queen", "quick", "quiet", "quilt", "quit", "quote",
    "race", "rack", "radar", "radio", "raft", "rail", "rain", "raise", "rally", "ramp", "sad",
    "safe", "sail", "salad", "salt", "same", "sand", "sandy", "sauce", "save", "table", "tail",
    "take", "tale", "talk", "tall", "tank", "tap", "tape", "task", "ugly", "uncle", "under",
    "undo", "unit", "until", "upon", "upper", "upset", "urban", "value", "van", "vapor", "vast",
    "vault", "verb", "very", "via", "vibe", "video", "wage", "wagon", "wait", "wake", "walk",
    "wall", "want", "war", "warm", "warn", "yard", "yarn", "year", "yes", "yet", "yield", "yoga",
    "young", "youth", "zebra", "zero", "zone", "zoo", "agile", "bark", "candy", "day", "eat",
    "fan", "girl", "harm", "iron", "joy", "kiwi", "laser", "map", "never", "open", "pants", "ran",
];

/// Map seven random bytes to a hyphen-joined passphrase. Pure helper for tests.
fn phrase_from_bytes(bytes: [u8; 7]) -> String {
    bytes
        .into_iter()
        .map(|byte| WORDS[byte as usize])
        .collect::<Vec<_>>()
        .join("-")
}

/// Build seven fully random bytes from two UUIDv4 values. Each UUIDv4 has 122
/// random bits; bytes 6 and 8 carry fixed version/variant bits, so skip those
/// positions and draw from the remaining 28 uniform bytes.
fn random_seven_bytes() -> [u8; 7] {
    let first = *Uuid::new_v4().as_bytes();
    let second = *Uuid::new_v4().as_bytes();
    let mut out = [0u8; 7];
    let mut filled = 0;
    for (index, byte) in first.iter().chain(second.iter()).enumerate() {
        let within_uuid = index % 16;
        if within_uuid == 6 || within_uuid == 8 {
            continue;
        }
        if filled < out.len() {
            out[filled] = *byte;
            filled += 1;
        }
    }
    out
}

/// Generate a new friendly Phone access passphrase.
pub fn generate_passphrase() -> String {
    phrase_from_bytes(random_seven_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn word_list_is_256_short_unique_ascii_words() {
        let mut seen = std::collections::HashSet::new();
        for word in WORDS {
            assert!((3..=5).contains(&word.len()), "unexpected length: {word}");
            assert!(
                word.bytes().all(|byte| byte.is_ascii_lowercase()),
                "word must be lowercase ASCII: {word}"
            );
            assert!(seen.insert(word), "duplicate word: {word}");
        }
        assert_eq!(seen.len(), 256);
    }

    #[test]
    fn passphrase_has_seven_words_and_enough_length() {
        let phrase = generate_passphrase();
        let words: Vec<&str> = phrase.split('-').collect();
        assert_eq!(words.len(), 7);
        assert!(phrase.len() >= 16, "server requires at least 16 chars");
        for word in words {
            assert!(
                WORDS.contains(&word),
                "word came from the fixed word list: {word}"
            );
        }
    }

    #[test]
    fn phrase_mapping_is_deterministic_and_generation_varies() {
        assert_eq!(
            phrase_from_bytes([0, 1, 2, 3, 4, 5, 6]),
            "able-ache-acid-actor-adapt-add-after"
        );
        assert_ne!(generate_passphrase(), generate_passphrase());
    }
}
