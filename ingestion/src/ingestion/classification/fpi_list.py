"""Pipeline step 2 (PRD §6): SEBI FPI reference-list match.

PRD §6, verbatim: "Reference-list match: a periodically-refreshed cached
snapshot of SEBI's registered FPI list (~11,700 names) catches foreign
institutional investors that keyword rules would miss."

The reference set is loaded by the caller (typically from the
`institutional_reference_cache` table, source='sebi_fpi' -- PRD §8) and
passed in at construction time, so this step never touches the database
itself and stays trivially unit-testable.
"""

from __future__ import annotations

from collections.abc import Iterable

from .base import ClassificationResult


class FpiReferenceListStep:
    """Exact match against a set of *normalized* SEBI FPI registry names.

    Matching is exact-normalized-name equality rather than fuzzy/substring
    matching -- the PRD doesn't specify fuzzy matching for this step, and
    PRD §7 establishes exact-normalized-name matching as this project's
    general policy for name identity ("v1 uses exact normalized name
    matching; a manual merge tool is a fast-follow"), so step 2 follows
    the same policy rather than inventing a different one.
    """

    name = "fpi_list"

    def __init__(self, reference_normalized_names: Iterable[str]):
        self._names = frozenset(reference_normalized_names)

    def classify(self, normalized_name: str) -> ClassificationResult | None:
        if normalized_name in self._names:
            return ClassificationResult("institutional", "fpi_list")
        return None
