"""Pydantic v2 API contracts for PROJECT NULL."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

EpistemicStage = Literal[
    "raw_observation",
    "mathematical_representation",
    "extracted_feature",
    "candidate_pattern",
    "hypothesis",
    "experiment",
    "validated_result",
    "unresolved_question",
]

OriginClass = Literal["real_world", "synthetic", "hybrid", "unknown"]


class ObservationCreate(BaseModel):
    investigation_id: str | None = None
    title: str = Field(..., min_length=1, max_length=200)
    data_type: str = "unknown"
    epistemic_stage: EpistemicStage = "raw_observation"
    classification_status: str = "unclassified"
    origin_class: OriginClass = "unknown"
    source: str = "manual_entry"
    observed_at: str | None = None
    coordinates: dict[str, Any] | None = None
    units: str | None = None
    uncertainty: dict[str, Any] | None = None
    raw_payload: Any
    metadata: dict[str, Any] = Field(default_factory=dict)


class ObservationUpdate(BaseModel):
    title: str | None = None
    epistemic_stage: EpistemicStage | None = None
    classification_status: str | None = None
    units: str | None = None
    investigation_id: str | None = None


class AnnotationCreate(BaseModel):
    target_type: str
    target_id: str
    author: str = "researcher"
    content: str = Field(..., min_length=1)
    epistemic_tag: str = "note"


class TransformationCreate(BaseModel):
    observation_id: str
    parent_transformation_id: str | None = None
    universe_name: str = Field(..., min_length=1, max_length=140)
    operation: str
    params: dict[str, Any] = Field(default_factory=dict)
    seed: int | None = 42


class HypothesisCreate(BaseModel):
    investigation_id: str | None = None
    observation_id: str | None = None
    title: str = Field(..., min_length=1, max_length=200)
    statement: str = Field(..., min_length=1)
    status: Literal[
        "proposed", "testing", "supported", "refuted", "inconclusive", "coexisting", "unresolved"
    ] = "proposed"
    confidence: float | None = Field(default=0.5, ge=0.0, le=1.0)
    competing_group: str | None = None
    rationale: str = ""


class ExperimentRunRequest(BaseModel):
    investigation_id: str | None = None
    hypothesis_id: str | None = None
    observation_id: str
    transformation_id: str | None = None
    compare_transformation_id: str | None = None
    title: str = Field(..., min_length=1, max_length=200)
    method: str
    variables: dict[str, Any] = Field(default_factory=dict)
    parameters: dict[str, Any] = Field(default_factory=dict)
    expected_outcome: str = ""
    n_trials: int = Field(default=1, ge=1, le=25)
    seed: int = 42
    notes: str = ""


class DiscoveryCreate(BaseModel):
    investigation_id: str | None = None
    experiment_id: str | None = None
    observation_id: str | None = None
    title: str = Field(..., min_length=1, max_length=200)
    summary: str = Field(..., min_length=1)
    epistemic_stage: EpistemicStage = "candidate_pattern"
    verification_status: Literal["investigating", "validated", "refuted", "unresolved"] = "investigating"
    importance_score: float = Field(default=0.5, ge=0.0, le=1.0)
    tags: list[str] = Field(default_factory=list)


class InvestigationCreate(BaseModel):
    project_id: str = "proj_null_observatory"
    title: str = Field(..., min_length=1, max_length=200)
    question: str = ""
    epistemic_stage: EpistemicStage = "raw_observation"


class SyntheticGenerateRequest(BaseModel):
    generator_id: str
    investigation_id: str | None = None
    params: dict[str, Any] = Field(default_factory=dict)


class ObserverCommandRequest(BaseModel):
    session_id: str = "obsess_default"
    command: str = Field(..., min_length=1)
    observation_id: str | None = None
    investigation_id: str | None = None


class PermissionToggleRequest(BaseModel):
    enabled: bool


class WorldEventCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    entity_type: str
    domain: str = "science"
    summary: str = ""
    occurred_at: str | None = None
    country: str | None = None
    organization: str | None = None
    tags: list[str] = Field(default_factory=list)


class RelationshipCreate(BaseModel):
    source_type: str
    source_id: str
    target_type: str
    target_id: str
    relation_type: str
    weight: float = 1.0


class SettingUpdateRequest(BaseModel):
    value: Any


class StructuralCompareRequest(BaseModel):
    left_type: Literal["observation", "transformation"] = "observation"
    left_id: str
    right_type: Literal["observation", "transformation"] = "observation"
    right_id: str
    method: str
    parameters: dict[str, Any] = Field(default_factory=dict)
    investigation_id: str | None = None
    save: bool = True


class InvariantCheckRequest(BaseModel):
    observation_id: str
    transformation_id: str | None = None
    transformation_group: str = "scale_group"
    tolerance: float = Field(default=1e-3, gt=0.0, le=1.0)
    params: dict[str, Any] = Field(default_factory=dict)
    seed: int = 42


class CandidateStageUpdateRequest(BaseModel):
    lifecycle_stage: Literal[
        "OBSERVED", "CANDIDATE", "INVESTIGATING", "TESTED", "REPLICATED", "REJECTED", "UNRESOLVED"
    ]
    notes: str = ""


class WhatIfSimulationRequest(BaseModel):
    observation_id: str
    scenario_name: str = Field(..., min_length=1, max_length=160)
    simulation_type: Literal[
        "noise_sweep",
        "hub_and_edge_ablation",
        "sampling_interval_double",
        "clamp_variable_constant",
        "single_condition_perturbation",
    ]
    parameters: dict[str, Any] = Field(default_factory=dict)
    seed: int = 42


class ConstellationCreateRequest(BaseModel):
    investigation_id: str | None = None
    title: str = Field(..., min_length=1, max_length=160)
    explanation: str = ""
    members: list[dict[str, str]] = Field(default_factory=list)


class MissionActionRequest(BaseModel):
    status: Literal["accepted", "rejected", "completed"]


class TopicCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = ""


class SourceToggleRequest(BaseModel):
    enabled: bool | None = None
    schedule_interval_min: int | None = Field(default=None, ge=0, le=1440)


class SourceRefreshRequest(BaseModel):
    query: str = "complex networks dynamical systems"
    max_items: int = Field(default=5, ge=1, le=20)


class RelevancePreferencesUpdate(BaseModel):
    active_investigation_id: str | None = None
    topics: list[str] = Field(default_factory=list)
    entities: list[str] = Field(default_factory=list)
    preferred_sources: list[str] = Field(default_factory=list)
    geographic_focus: list[str] = Field(default_factory=list)
    weights: dict[str, float] = Field(default_factory=dict)


class RelevanceDecisionRequest(BaseModel):
    decision: Literal["accepted", "rejected", "saved"]
    add_to_investigation_id: str | None = None


class ObserverModeRequest(BaseModel):
    mode: Literal["PASSIVE", "ASSIST", "WATCH", "RESEARCH"]


class ObserverSuggestionDecisionRequest(BaseModel):
    decision: Literal["accepted", "rejected"]
    execute_if_accepted: bool = True


class ObserverPreferenceUpdate(BaseModel):
    pref_key: str = Field(..., min_length=1, max_length=80)
    pref_value: Any


class CollectionCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    description: str = ""
    color_token: str = "cyan"


class CollectionItemAddRequest(BaseModel):
    item_type: str = Field(..., min_length=1, max_length=40)
    item_id: str = Field(..., min_length=1, max_length=80)


