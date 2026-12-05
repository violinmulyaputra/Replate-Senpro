import json
import os
from dataclasses import dataclass, fields
from math import isfinite
from pathlib import Path

from . import __version__


@dataclass(frozen=True)
class RecommendationConfig:
    same_weekday_lookback_weeks: int = 8
    same_weekday_min_obs: int = 3
    recent_window_days: int = 14
    recent_min_obs: int = 5
    buffer_ratio: float = 0.10
    buffer_min_units: int = 1
    sold_out_buffer_ratio: float = 0.10
    max_recommended_multiplier: float = 2.0
    rounding: str = "ceil"
    model_version_prefix: str = "baseline-median"
    predictor: str = "ridge"

    def __post_init__(self) -> None:
        if self.predictor not in ("median", "ridge"):
            raise ValueError("predictor must be 'median' or 'ridge'")
        for name in ("same_weekday_lookback_weeks", "same_weekday_min_obs",
                     "recent_window_days", "recent_min_obs", "buffer_min_units"):
            value = getattr(self, name)
            minimum = 0 if name == "buffer_min_units" else 1
            if type(value) is not int or value < minimum:
                raise ValueError(f"{name} must be an integer >= {minimum}")
        for name in ("buffer_ratio", "sold_out_buffer_ratio", "max_recommended_multiplier"):
            value = getattr(self, name)
            if type(value) not in (int, float) or value < 0 or (
                isinstance(value, float) and not isfinite(value)
            ):
                raise ValueError(f"{name} must be finite and non-negative")
        if self.rounding not in ("ceil", "round"):
            raise ValueError("rounding must be 'ceil' or 'round'")
        prefix = self.model_version_prefix
        if not isinstance(prefix, str) or not prefix.strip() or len(f"{prefix}-v{__version__}") > 50:
            raise ValueError("model_version_prefix must produce a model version of at most 50 characters")
        if prefix in {"ridge", "mixed"}:
            raise ValueError("model_version_prefix is reserved for Ridge and mixed runs")

    @classmethod
    def from_env(cls) -> "RecommendationConfig":
        return cls(predictor=os.environ.get("AI_PREDICTOR", cls.predictor))

    @classmethod
    def from_json(cls, path: str | Path) -> "RecommendationConfig":
        config = json.loads(Path(path).read_text(encoding="utf-8"))
        if not isinstance(config, dict):
            raise ValueError("Config must be a JSON object")
        unknown = set(config) - {field.name for field in fields(cls)}
        if unknown:
            raise ValueError(f"Unknown config keys: {', '.join(sorted(unknown))}")
        return cls(**config)
