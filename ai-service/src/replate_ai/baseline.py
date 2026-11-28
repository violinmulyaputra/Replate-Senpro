from dataclasses import dataclass
from datetime import date

import pandas as pd

from .config import RecommendationConfig


@dataclass
class Prediction:
    predicted_demand: float | None
    method: str
    n_obs: int
    used_dates: list[date]
    sold_out_obs: int
    reason: str | None = None


def predict_demand(
    history: pd.DataFrame, target_date: date | str, config: RecommendationConfig,
) -> Prediction:
    target = pd.Timestamp(target_date).normalize()
    dates = pd.to_datetime(history["productionDate"])
    observed = history.assign(productionDate=dates).loc[
        (dates < target) & history["soldQuantity"].notna()
    ]
    days = observed["productionDate"]
    same_weekday = observed.loc[
        (days >= target - pd.Timedelta(weeks=config.same_weekday_lookback_weeks))
        & (days.dt.dayofweek == target.dayofweek)
    ]
    recent = observed.loc[days >= target - pd.Timedelta(days=config.recent_window_days)]
    for method, sample, minimum in (
        ("same_weekday_median", same_weekday, config.same_weekday_min_obs),
        ("recent_median", recent, config.recent_min_obs),
    ):
        if len(sample) >= minimum:
            sold_out_obs = 0
            if "sold_out" in sample:
                sold_out_obs = int(sample["sold_out"].sum())
            elif {"surplusQuantity", "producedQuantity"} <= set(sample.columns):
                sold_out = (sample["surplusQuantity"] == 0) & (sample["producedQuantity"] > 0)
                sold_out_obs = int(sold_out.sum())
            return Prediction(
                float(sample["soldQuantity"].median()), method, len(sample),
                sorted(sample["productionDate"].dt.date), sold_out_obs,
            )
    reason = (
        f"Same weekday: {len(same_weekday)}/{config.same_weekday_min_obs}; "
        f"recent: {len(recent)}/{config.recent_min_obs} observations"
    )
    return Prediction(None, "insufficient_data", 0, [], 0, reason)
