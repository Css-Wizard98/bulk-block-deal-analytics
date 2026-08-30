"""Pipeline runner + step 3 (PRD §6's residual bucket).

PRD §6, verbatim: "Residual bucket: anything not resolved by steps 1-2 is
tagged `ambiguous` and kept, never dropped, so it can be reviewed/
reclassified manually later -- either by hand or, in a future version, by
an AI classification step slotted into this same pipeline."

Interpretation flagged explicitly (per Rule R6, not guessed silently):
the PRD's 3-step description (keyword -> fpi_list -> ambiguous residual)
never actually produces the `individual` value of the `investor_classification`
enum -- only `institutional` (steps 1 or 2), `huf` / `proprietorship`
(step 1), or `ambiguous` (residual). This reading is corroborated by
`investors.classification_method`'s documented value set in the locked
migration, `'keyword' | 'fpi_list' | 'manual' | 'unresolved'` -- there is
a `'manual'` method but no `'automatic-individual'` method, which only
makes sense if `individual` is reserved for a future human (or AI, PRD
§12) reviewer to actively assign, since nothing in a Client-Name string
alone can *positively* prove someone is an individual (absence of an
institutional signal is not proof of a person). `ambiguous` is what the
app's default views treat as "presumed HNI, unconfirmed" in the meantime
(PRD §6: "default views ... show individual/HNI and ambiguous records").
This is a real ambiguity in the PRD and is called out in the Agent 1
report rather than presented as settled fact.
"""

from __future__ import annotations

from collections.abc import Iterable

from .base import ClassificationResult, ClassificationStep

# PRD §6 step 3's method name is 'unresolved' per the locked
# investors.classification_method value set in 0001_init.sql.
RESIDUAL_RESULT = ClassificationResult(classification="ambiguous", method="unresolved")


class ClassificationPipeline:
    """Chain-of-responsibility runner over an ordered list of
    `ClassificationStep`s. The first step to return a non-`None` result
    wins; if none resolve the name, `RESIDUAL_RESULT` ('ambiguous' /
    'unresolved') is returned -- retained, never dropped, per PRD §6.

    Deliberately just an ordered `list[ClassificationStep]`, not a
    hardcoded two-step method, so a future AI-assisted step (PRD NG4,
    §12) slots in as another step in `steps` -- e.g. inserted between the
    FPI-list step and the residual default -- without changing this class
    or either existing step.
    """

    def __init__(self, steps: Iterable[ClassificationStep]):
        self.steps: list[ClassificationStep] = list(steps)

    def classify(self, normalized_name: str) -> ClassificationResult:
        for step in self.steps:
            result = step.classify(normalized_name)
            if result is not None:
                return result
        return RESIDUAL_RESULT
