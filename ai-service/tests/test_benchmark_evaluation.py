from datetime import date
from math import sqrt

import pandas as pd
import pytest

from replate_benchmark.evaluate import MODELS, forecasts, metrics, summarize

TARGET = date(2015, 9, 13)


def sales(dates, quantities):
    return pd.DataFrame({"date": pd.to_datetime(dates), "sold_quantity": quantities})


def test_all_models_ignore_rows_outside_the_fold():
    allowed = pd.date_range("2015-05-23", "2015-09-11")
    inside = sales(allowed, list(range(len(allowed))))
    outside = sales(
        ["2015-05-22", "2015-09-12", "2015-09-13", "2015-09-14"],
        [100_000, 200_000, 300_000, 400_000],
    )
    expected = forecasts(inside, TARGET)
    assert all(value is not None for value in expected.values())
    assert forecasts(pd.concat([inside, outside], ignore_index=True), TARGET) == expected
    assert forecasts(pd.concat([inside.iloc[:-1], outside], ignore_index=True), TARGET) != expected


def test_moving_average_uses_calendar_days_and_retains_recorded_zero():
    history = sales(
        ["2015-08-28", "2015-08-29", "2015-09-01", "2015-09-03", "2015-09-09", "2015-09-11"],
        [900, 0, 2, 4, 6, 8],
    )
    assert forecasts(history, TARGET)["moving_average_14"] == 4
    assert forecasts(history.iloc[:-1], TARGET) == dict.fromkeys(MODELS)
    assert forecasts(history.iloc[:0], TARGET) == dict.fromkeys(MODELS)


def test_metrics_exclude_skipped_from_errors_but_include_them_in_coverage():
    result = metrics([{"actual": 5, "prediction": value} for value in (7, 4, 5, None)])
    assert result == {
        "n_observations": 4, "n_predicted": 3, "coverage": 0.75,
        "mae": 1, "rmse": pytest.approx(sqrt(5 / 3)), "mean_error": pytest.approx(1 / 3),
        "overprediction_rate": pytest.approx(1 / 3), "underprediction_rate": pytest.approx(1 / 3),
    }
    assert metrics([{"actual": 5, "prediction": None}])["mae"] is None
    assert metrics([])["coverage"] is None


def test_common_observations_match_all_models_but_selection_uses_only_median_and_ridge():
    rows = [
        {
            "menu_id": "STEAK", "date": f"2015-10-{day:02}", "model": model, "actual": 10,
            "prediction": None if model == "moving_average_14" and day == 1 else prediction,
        }
        for day in range(1, 31)
        for model, prediction in zip(MODELS, (8, 15, 14))
    ]
    report = summarize(rows)
    assert report["all_observations"]["moving_average_14"]["overall"]["coverage"] == 29 / 30
    for model in MODELS:
        assert report["common_observations"][model]["per_menu"]["STEAK"]["n_predicted"] == 29
    selection = report["selection_on_observed_sales"]
    assert selection["n_paired"] == 30
    assert selection["decision"] == "recommend ridge"
    for row in rows:
        if row["model"] == "ridge":
            row["prediction"] = 15
    assert summarize(rows)["selection_on_observed_sales"]["decision"] == "keep median"
