"""Shared types for the classification pipeline (PRD §6)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

# Must match the `investor_classification` enum in
# infra/db/migrations/0001_init.sql exactly.
Classification = str  # 'individual' | 'institutional' | 'huf' | 'proprietorship' | 'ambiguous'

# Must match investors.classification_method's documented value set in
# infra/db/migrations/0001_init.sql: 'keyword' | 'fpi_list' | 'manual' | 'unresolved'
ClassificationMethod = str


@dataclass(frozen=True)
class ClassificationResult:
    classification: Classification
    method: ClassificationMethod


class ClassificationStep(Protocol):
    """One link in the classification chain (PRD §6). Steps are tried in
    order by `ClassificationPipeline`; a step returns `None` to mean "not
    resolved by this step, try the next one" rather than raising or
    guessing -- this is what makes the chain pluggable (a future
    AI-assisted step, PRD NG4/§12, is just another `ClassificationStep`
    inserted into the pipeline's step list)."""

    name: str

    def classify(self, normalized_name: str) -> ClassificationResult | None: ...
