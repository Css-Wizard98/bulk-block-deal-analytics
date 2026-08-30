"""Placeholder for the layered classification pipeline (PRD §6).

Steps, per PRD §6 (implemented in Phase 1, Agent 1):
1. Keyword rules (institutional markers; distinct HUF/proprietorship tags)
2. Reference-list match against `institutional_reference_cache`
3. Residual `ambiguous` bucket (retained, never dropped)

Designed as a pluggable chain so a future AI-assisted step (PRD §12) can
be inserted without a rewrite.
"""
