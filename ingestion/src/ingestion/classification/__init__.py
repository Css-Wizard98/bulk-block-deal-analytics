"""The layered, pluggable HNI/institutional classification pipeline
(PRD §6): keyword rules -> SEBI FPI reference-list match -> `ambiguous`
residual bucket.

Each step lives in its own module (`keyword.py`, `fpi_list.py`) and
implements the `ClassificationStep` protocol (`base.py`); `pipeline.py`
runs them in order. `build_default_pipeline()` assembles the v1 chain
described in PRD §6. Adding the deferred AI-assisted step (PRD NG4, §12)
later means writing one more `ClassificationStep` and inserting it into
this function's `steps` list -- no other code in this package changes.
"""

from __future__ import annotations

from collections.abc import Iterable

from .base import ClassificationResult, ClassificationStep
from .fpi_list import FpiReferenceListStep
from .keyword import KeywordRuleStep
from .pipeline import RESIDUAL_RESULT, ClassificationPipeline

__all__ = [
    "ClassificationResult",
    "ClassificationStep",
    "ClassificationPipeline",
    "KeywordRuleStep",
    "FpiReferenceListStep",
    "RESIDUAL_RESULT",
    "build_default_pipeline",
]


def build_default_pipeline(fpi_reference_normalized_names: Iterable[str]) -> ClassificationPipeline:
    """Assemble the v1 pipeline: keyword rules, then SEBI FPI reference-list
    match, then (implicitly, via `ClassificationPipeline.classify`'s
    fallback) the `ambiguous` residual bucket. `fpi_reference_normalized_names`
    is normally the current contents of `institutional_reference_cache`
    (source='sebi_fpi'), already normalized via `ingestion.normalize.normalize_name`."""
    return ClassificationPipeline(
        steps=[
            KeywordRuleStep(),
            FpiReferenceListStep(fpi_reference_normalized_names),
        ]
    )
