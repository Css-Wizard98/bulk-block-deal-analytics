"""Pipeline step 1 (PRD §6): keyword rules.

PRD §6, verbatim: "Keyword rules (free, instant): substring/suffix
matching against known institutional markers -- LTD, LIMITED, PVT, LLP,
FUND, TRUST, MF, AIF, INSURANCE, PENSION, BANK, NOMINEE, CLEARING,
CUSTODIAN, FII, FPI, CAPITAL, SECURITIES, ASSET MANAGEMENT, HOLDINGS,
CORP, etc. HUFs (HUF) and sole proprietorships (PROPRIETOR, generic
trading-name patterns) are tagged with their own distinct label rather
than forced into individual or institutional."
"""

from __future__ import annotations

from .base import ClassificationResult

# Copied verbatim from PRD §6. The PRD's list ends in "etc." (i.e. it is
# explicitly non-exhaustive) -- no additional markers are invented here
# beyond what's actually enumerated in the PRD text, per the anti-
# hallucination rules (R1/R6). If the ambiguous bucket turns out large in
# practice (PRD §15), extending this list is the first place to look, but
# that's a product decision, not something to guess now.
INSTITUTIONAL_KEYWORDS: tuple[str, ...] = (
    "LTD",
    "LIMITED",
    "PVT",
    "LLP",
    "FUND",
    "TRUST",
    "MF",
    "AIF",
    "INSURANCE",
    "PENSION",
    "BANK",
    "NOMINEE",
    "CLEARING",
    "CUSTODIAN",
    "FII",
    "FPI",
    "CAPITAL",
    "SECURITIES",
    "ASSET MANAGEMENT",
    "HOLDINGS",
    "CORP",
)

# PRD §6: "HUFs (HUF) ... tagged with their own distinct label."
HUF_KEYWORDS: tuple[str, ...] = ("HUF",)

# PRD §6 names only one concrete marker for proprietorships ("PROPRIETOR");
# the other half of that phrase -- "generic trading-name patterns" -- is
# not defined anywhere in the PRD, and no real example of one was found in
# either historical fixture (checked: zero PROPRIETOR/PROP hits in
# nse_bulk_historical_1yr_sample.csv or nse_block_historical_1yr_sample.csv).
# Only the concrete marker is implemented; the undefined half is flagged as
# an open gap in the Agent 1 report rather than guessed at here.
PROPRIETORSHIP_KEYWORDS: tuple[str, ...] = ("PROPRIETOR",)


class KeywordRuleStep:
    """Checks HUF markers, then proprietorship markers, then institutional
    markers, in that order, against the *normalized* (uppercased) client
    name -- normalization happens once upstream (see
    `ingestion.normalize.normalize_name`), so this step does a plain
    substring/suffix check per PRD §6's own wording ("substring/suffix
    matching"), with no additional fuzzy logic.

    Order matters: a name like "PRATIK VIRENDRA MANIYAR HUF" contains no
    institutional keyword, so HUF-vs-institutional ordering is moot for
    that example, but checking HUF/proprietorship first is a deliberate
    safety margin in case a future keyword addition would otherwise
    swallow an HUF/proprietorship name into 'institutional'.

    Returns `None` (not 'individual', not 'ambiguous') when no marker
    matches, so the pipeline can still try the FPI reference-list step
    next -- see `classification/pipeline.py` for why the *pipeline's*
    residual default is 'ambiguous' rather than 'individual'.
    """

    name = "keyword"

    def classify(self, normalized_name: str) -> ClassificationResult | None:
        for kw in HUF_KEYWORDS:
            if kw in normalized_name:
                return ClassificationResult("huf", "keyword")
        for kw in PROPRIETORSHIP_KEYWORDS:
            if kw in normalized_name:
                return ClassificationResult("proprietorship", "keyword")
        for kw in INSTITUTIONAL_KEYWORDS:
            if kw in normalized_name:
                return ClassificationResult("institutional", "keyword")
        return None
