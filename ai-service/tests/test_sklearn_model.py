from datetime import date

import pandas as pd

from replate_ai.config import RecommendationConfig
from replate_ai.sklearn_model import predict_demand_sklearn


def test_requires_at_least_21_rows_with_complete_lags():
    history = pd.DataFrame({
        "productionDate": pd.date_range("2026-10-01", periods=28),
        "soldQuantity": [5] * 28,
    })
    config = RecommendationConfig()
    prediction = predict_demand_sklearn(history, "2026-10-28", config)
    assert prediction.method == "sklearn_ridge"
    assert prediction.predicted_demand is None
    assert predict_demand_sklearn(history, "2026-10-29", config).predicted_demand == 5


def test_deterministic_and_clips_negative_forecast():
    history = pd.DataFrame({
        "productionDate": pd.date_range("2026-10-01", periods=61),
        "soldQuantity": list(range(60, -1, -1)),
    })
    config = RecommendationConfig()
    first = predict_demand_sklearn(history, "2026-12-01", config)
    second = predict_demand_sklearn(history.iloc[::-1], "2026-12-01", config)
    assert first == second
    assert first.predicted_demand == 0
    assert max(first.used_dates) == date(2026, 11, 30)
