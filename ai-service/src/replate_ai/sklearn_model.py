from datetime import date

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge

from .baseline import Prediction
from .config import RecommendationConfig

MIN_TRAIN_ROWS = 21


def predict_demand_sklearn(
    history: pd.DataFrame, target_date: date | str, config: RecommendationConfig,
) -> Prediction:
    """Fit Ridge for the single menu represented by history."""
    target = pd.Timestamp(target_date).normalize()
    dates = pd.to_datetime(history["productionDate"]).dt.normalize()
    observed = history.assign(productionDate=dates).loc[
        (dates < target) & history["soldQuantity"].notna()
    ].sort_values("productionDate")
    start = date(1970, 1, 1)
    observed_dates = observed["productionDate"].dt.date.tolist()
    days = np.array([(day - start).days for day in observed_dates], dtype=int)
    sold = observed["soldQuantity"].to_numpy(dtype=float)
    target_day = (target.date() - start).days

    def features(day: int) -> list[float] | None:
        end = days.searchsorted(day)
        recent_start = days.searchsorted(day - config.recent_window_days)
        weekday_start = days.searchsorted(day - 7 * config.same_weekday_lookback_weeks)
        weekday_days = days[weekday_start:end]
        same_weekday = sold[weekday_start:end][(day - weekday_days) % 7 == 0]
        recent = sold[recent_start:end]
        if not len(same_weekday) or not len(recent):
            return None
        weekday = (day + start.weekday()) % 7
        return [
            np.median(same_weekday), np.median(recent), recent.mean(), sold[end - 1],
            *(int(index == weekday) for index in range(7)), day - days[end - 1],
        ]

    method = "sklearn_ridge"
    target_features = features(target_day)
    if target_features is None or len(days) < MIN_TRAIN_ROWS:
        return Prediction(None, method, 0, [], 0, "Insufficient history or missing target lags")

    train_features = []
    train_sold = []
    for day, actual in zip(days, sold):
        row = features(day)
        if row is not None:
            train_features.append(row)
            train_sold.append(actual)
    if len(train_sold) < MIN_TRAIN_ROWS:
        return Prediction(None, method, 0, [], 0, f"Training rows: {len(train_sold)}/{MIN_TRAIN_ROWS}")

    model = Ridge(alpha=1.0).fit(train_features, train_sold)
    raw_demand = float(model.predict([target_features])[0])
    if not np.isfinite(raw_demand):
        return Prediction(None, method, 0, [], 0, "Non-finite Ridge prediction")
    demand = max(0.0, raw_demand)
    sold_out_obs = int(observed["sold_out"].sum()) if "sold_out" in observed else 0
    return Prediction(demand, method, len(observed_dates), observed_dates, sold_out_obs)
