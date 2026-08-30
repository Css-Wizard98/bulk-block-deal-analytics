"""Classification pipeline tests against REAL names actually present in
docs/verified/ fixtures -- every asserted name below is grepped and
confirmed present in the cited fixture file (see the comment on each
test). Never an invented name, per Execution Plan Rule R3/the anti-
hallucination check on Agent 1.
"""

from __future__ import annotations

import json

from ingestion.classification import (
    ClassificationPipeline,
    FpiReferenceListStep,
    KeywordRuleStep,
    build_default_pipeline,
)
from ingestion.normalize import normalize_name


def test_llp_name_classifies_institutional_via_keyword(fixtures_dir):
    # Real name, confirmed at nse_bulk_historical_1yr_sample.csv lines 4
    # and 24 (grep): "DEVI TRADERS LLP"
    path = fixtures_dir / "nse_bulk_historical_1yr_sample.csv"
    assert "DEVI TRADERS LLP" in path.read_text(encoding="utf-8-sig")

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("DEVI TRADERS LLP"))
    assert result.classification == "institutional"
    assert result.method == "keyword"


def test_private_limited_name_classifies_institutional_via_keyword(fixtures_dir):
    # Real name, confirmed at nse_bulk_historical_1yr_sample.csv lines 6-7:
    # "MANSI SHARE AND STOCK BROKING PRIVATE LIMITED"
    path = fixtures_dir / "nse_bulk_historical_1yr_sample.csv"
    assert "MANSI SHARE AND STOCK BROKING PRIVATE LIMITED" in path.read_text(encoding="utf-8-sig")

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("MANSI SHARE AND STOCK BROKING PRIVATE LIMITED"))
    assert result.classification == "institutional"
    assert result.method == "keyword"


def test_trust_name_classifies_institutional_via_keyword(fixtures_dir):
    # Real name, confirmed at nse_block_historical_1yr_sample.csv line 2:
    # "MURUGAPPAN ARUNACHALAM CHILDREN TRUST"
    path = fixtures_dir / "nse_block_historical_1yr_sample.csv"
    assert "MURUGAPPAN ARUNACHALAM CHILDREN TRUST" in path.read_text(encoding="utf-8-sig")

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("MURUGAPPAN ARUNACHALAM CHILDREN TRUST"))
    assert result.classification == "institutional"
    assert result.method == "keyword"


def test_capital_fund_name_classifies_institutional_via_keyword(fixtures_dir):
    # Real name, confirmed at nse_bulk_historical_1yr_sample.csv line 8:
    # "NAV CAPITAL VCC - NAV CAPITAL EMERGING STAR FUND"
    path = fixtures_dir / "nse_bulk_historical_1yr_sample.csv"
    assert "NAV CAPITAL VCC - NAV CAPITAL EMERGING STAR FUND" in path.read_text(encoding="utf-8-sig")

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("NAV CAPITAL VCC - NAV CAPITAL EMERGING STAR FUND"))
    assert result.classification == "institutional"
    assert result.method == "keyword"


def test_insurance_limited_name_classifies_institutional_via_keyword(fixtures_dir):
    # Real name, confirmed at nse_block_sample.csv line 2: "BAJAJ LIFE INSURANCE LIMITED"
    path = fixtures_dir / "nse_block_sample.csv"
    assert "BAJAJ LIFE INSURANCE LIMITED" in path.read_text()

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("BAJAJ LIFE INSURANCE LIMITED"))
    assert result.classification == "institutional"
    assert result.method == "keyword"


def test_defensive_double_hash_name_classifies_institutional_via_keyword(fixtures_dir):
    # Real name, confirmed at nse_bulk_historical_1yr_sample.csv line 10:
    # "S I INVESTMENTS ## BROKING PVT.LTD" -- matches both PVT and LTD.
    path = fixtures_dir / "nse_bulk_historical_1yr_sample.csv"
    assert "S I INVESTMENTS ## BROKING PVT.LTD" in path.read_text(encoding="utf-8-sig")

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("S I INVESTMENTS ## BROKING PVT.LTD"))
    assert result.classification == "institutional"
    assert result.method == "keyword"


def test_huf_name_classifies_as_huf_not_individual_or_institutional(fixtures_dir):
    # Real name, confirmed at nse_bulk_historical_1yr_sample.csv lines
    # 26255-26256: "PRATIK VIRENDRA MANIYAR HUF"
    path = fixtures_dir / "nse_bulk_historical_1yr_sample.csv"
    assert "PRATIK VIRENDRA MANIYAR HUF" in path.read_text(encoding="utf-8-sig")

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("PRATIK VIRENDRA MANIYAR HUF"))
    assert result.classification == "huf"
    assert result.method == "keyword"


def test_huf_name_from_daily_sample_also_classifies_as_huf(fixtures_dir):
    # NSE_API_NOTES.md "Self-check" section: "THAKKAR NILESHKUMAR FARSHURAM HUF"
    # confirmed present in nse_bulk_sample.csv.
    path = fixtures_dir / "nse_bulk_sample.csv"
    assert "THAKKAR NILESHKUMAR FARSHURAM HUF" in path.read_text()

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("THAKKAR NILESHKUMAR FARSHURAM HUF"))
    assert result.classification == "huf"


def test_plainly_individual_name_is_not_forced_institutional_or_huf(fixtures_dir):
    # Real name, confirmed at nse_bulk_historical_1yr_sample.csv line 5
    # and line 1480: "LAROIA MONA" -- contains no institutional/HUF/
    # proprietorship keyword and is not in the (tiny, partial) FPI sample
    # used here, so per this pipeline's residual rule (see
    # classification/pipeline.py's module docstring) it resolves to the
    # 'ambiguous'/'unresolved' residual bucket -- NOT 'institutional' or
    # 'huf', and (per this implementation's explicitly-flagged reading of
    # PRD §6) not auto-assigned 'individual' either, since nothing in a
    # bare Client Name string positively proves personhood.
    path = fixtures_dir / "nse_bulk_historical_1yr_sample.csv"
    assert "LAROIA MONA" in path.read_text(encoding="utf-8-sig")

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    result = pipeline.classify(normalize_name("LAROIA MONA"))
    assert result.classification not in ("institutional", "huf", "proprietorship")
    assert result.classification == "ambiguous"
    assert result.method == "unresolved"


def test_plainly_individual_daily_sample_names_are_not_institutional(fixtures_dir):
    # Real names from NSE_API_NOTES.md's "Self-check" section, confirmed
    # present in nse_bulk_sample.csv: "VISHAL MAHESH WAGHELA", "SUBHASH CHANDRA"
    path = fixtures_dir / "nse_bulk_sample.csv"
    content = path.read_text()
    assert "VISHAL MAHESH WAGHELA" in content
    assert "SUBHASH CHANDRA" in content

    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    for name in ("VISHAL MAHESH WAGHELA", "SUBHASH CHANDRA"):
        result = pipeline.classify(normalize_name(name))
        assert result.classification not in ("institutional", "huf", "proprietorship"), name


def test_double_space_name_normalizes_before_classification(fixtures_dir):
    # Real double-space name from nse_bulk_sample.csv: "ASHISH  DHAWAN".
    # normalize_name must collapse it so classification (and investor
    # identity, per PRD §7) doesn't depend on the stray extra space.
    path = fixtures_dir / "nse_bulk_sample.csv"
    assert "ASHISH  DHAWAN" in path.read_text()
    assert normalize_name("ASHISH  DHAWAN") == "ASHISH DHAWAN"


def test_fpi_reference_list_catches_name_keyword_rules_would_miss(fixtures_dir):
    """PRD §6: "Reference-list match ... catches foreign institutional
    investors that keyword rules would miss." Uses a real name from
    docs/verified/sebi_fpi_sample.json's data_rows_observed that contains
    NONE of the keyword step's institutional markers (confirmed below),
    to prove the fpi_list step -- not the keyword step -- is what
    resolves it."""
    sample = json.loads((fixtures_dir / "sebi_fpi_sample.json").read_text())
    names = [row["Name"] for row in sample["data_rows_observed"]]
    target = "1895 AANDELEN MACRO OPPORTUNITIES FONDS"
    assert target in names  # real name, verbatim from the fixture

    # Prove the keyword step alone does NOT resolve this name (it's the
    # FPI-list step's job to catch it).
    keyword_only = KeywordRuleStep()
    assert keyword_only.classify(normalize_name(target)) is None

    # With the FPI reference list loaded (as ingestion.reference_cache /
    # ingestion.db would load it from institutional_reference_cache),
    # the pipeline resolves it as institutional via fpi_list.
    pipeline = build_default_pipeline(fpi_reference_normalized_names={normalize_name(n) for n in names})
    result = pipeline.classify(normalize_name(target))
    assert result.classification == "institutional"
    assert result.method == "fpi_list"


def test_fpi_step_alone_matches_exact_normalized_name_only():
    step = FpiReferenceListStep({"EXACT MATCH CO"})
    assert step.classify("EXACT MATCH CO") is not None
    assert step.classify("EXACT MATCH CO EXTRA") is None
    assert step.classify("DIFFERENT") is None


def test_pipeline_tries_steps_in_order_and_first_match_wins():
    class AlwaysInstitutional:
        name = "always"

        def classify(self, normalized_name):
            from ingestion.classification import ClassificationResult

            return ClassificationResult("institutional", "keyword")

    class NeverCalled:
        name = "never"

        def classify(self, normalized_name):
            raise AssertionError("should not be reached: first step already resolved it")

    pipeline = ClassificationPipeline(steps=[AlwaysInstitutional(), NeverCalled()])
    result = pipeline.classify("ANYTHING")
    assert result.classification == "institutional"


def test_unmatched_name_falls_through_to_ambiguous_residual(fixtures_dir):
    # Real name again ("SUBHASH CHANDRA", confirmed present in
    # nse_bulk_sample.csv by test_plainly_individual_daily_sample_names_are_not_institutional
    # above) -- this test isolates the same behavior at the
    # ClassificationPipeline level directly, rather than via
    # build_default_pipeline().
    assert "SUBHASH CHANDRA" in (fixtures_dir / "nse_bulk_sample.csv").read_text()
    pipeline = ClassificationPipeline(steps=[KeywordRuleStep(), FpiReferenceListStep(set())])
    result = pipeline.classify(normalize_name("SUBHASH CHANDRA"))
    assert result.classification == "ambiguous"
    assert result.method == "unresolved"
