import json
from dataclasses import replace
from pathlib import Path

import pandas as pd
import pytest

from replate_ai.cli import main
from replate_ai.config import RecommendationConfig
from replate_ai.contract import load_training_data
from replate_ai.evaluation import SYNTHETIC_NOTICE, _selection, backtest

from test_pipeline import document, record


def test_predictions_use_only_past_observations():
    days = pd.date_range("2026-09-01", periods=37).strftime("%Y-%m-%d")
    source = document(*(record(i, day, sold=10 + i % 7) for i, day in enumerate(days, 1)))
    target = days[32]
    config = RecommendationConfig()
    first = backtest(load_training_data(source), config, start_date=target)
    for row in source["productionRecords"]:
        if row["productionDate"] >= target:
            row.update(soldQuantity=300, producedQuantity=302)
    changed = backtest(load_training_data(source), config, start_date=target)
    for name, model in first["models"].items():
        rows = model["predictions"]
        assert all(row["used_max_date"] < row["date"] for row in rows)
        assert rows[0]["prediction"] == changed["models"][name]["predictions"][0]["prediction"]
        assert rows[0]["recommendation"] == changed["models"][name]["predictions"][0]["recommendation"]


def test_metrics_censoring_missing_dates_and_coverage():
    source = document(
        record(1, "2026-11-01", sold=10),
        record(2, "2026-11-02", sold=8, surplus=5),
        record(3, "2026-11-04", sold=13, surplus=0),
        record(4, "2026-11-05", sold=10),
        record(5, "2026-11-05", menu_id=2),
        record(6, "2026-11-05", menu_id=3),
    )
    config = replace(RecommendationConfig(), recent_min_obs=1)
    report = backtest(load_training_data(source), config, start_date="2026-11-02")
    baseline = report["models"]["baseline"]
    overall = baseline["overall"]
    assert report["n_rows"] == 4
    assert report["n_censored"] == 1
    # Predictions are 10, 9, and 10. The second menu has no prior observations.
    assert overall["mae"] == 2
    assert overall["rmse"] == pytest.approx((20 / 3) ** 0.5)
    assert overall["bias"] == pytest.approx(-2 / 3)
    assert overall["wape"] == pytest.approx(6 / 31)
    assert [overall[f"{kind}_count"] for kind in ("over", "under", "exact")] == [1, 1, 1]
    assert overall["mean_over"] == 2
    assert overall["mean_under"] == 4
    assert overall["coverage"] == 0.75
    assert overall["n_skipped"] == 1
    assert baseline["uncensored"]["n_predicted"] == 2
    assert baseline["uncensored"]["mae"] == 1
    assert baseline["per_menu"]["2"]["overall"]["coverage"] == 0
    simulation = baseline["recommendation_simulation"]
    assert simulation["n_rows"] == 2
    assert simulation["historical"]["total_surplus"] == 7
    assert simulation["historical_total_produced"] == 25
    assert simulation["historical"]["stockout_rate"] == 0
    assert simulation["simulated"]["total_surplus"] == 5
    assert simulation["simulated"]["total_shortage"] == 0
    assert simulation["surplus_reduction"] == 2


def test_empty_window_and_zero_actual():
    config = replace(RecommendationConfig(), recent_min_obs=1)
    empty = backtest(load_training_data(document()), config)
    assert empty["n_rows"] == 0
    assert empty["models"]["baseline"]["overall"]["mae"] is None
    source = document(record(1, "2026-11-01"), record(2, "2026-11-02", sold=0))
    report = backtest(load_training_data(source), config, start_date="2026-11-02")
    assert report["models"]["baseline"]["overall"]["wape"] is None


@pytest.mark.parametrize(("count", "error", "coverage", "decision"), [
    (30, 9.5, 1.0, "keep baseline"),
    (29, 1.0, 1.0, "keep baseline"),
    (30, 1.0, 0.79, "keep baseline"),
    (30, 9.0, 0.8, "recommend sklearn_ridge"),
])
def test_selection_thresholds(count, error, coverage, decision):
    rows = [
        {"menu_id": 1, "date": i, "censored": False, "actual": 10, "prediction": 20}
        for i in range(count)
    ]
    models = {
        "baseline": {"predictions": rows},
        "sklearn_ridge": {
            "predictions": [{**row, "prediction": 10 + error} for row in rows],
            "overall": {"coverage": coverage},
        },
    }
    result = _selection(models)
    assert result["decision"] == decision
    assert result["n_common_rows"] == count
    assert result["baseline_mae"] == 10
    assert result["sklearn_ridge_mae"] == error


def test_evaluate_cli_on_synthetic_fixture(tmp_path):
    fixture = Path(__file__).resolve().parents[1] / "fixtures/synthetic/training-data.synthetic.json"
    output = tmp_path / "nested" / "eval.json"
    markdown = tmp_path / "reports" / "eval.md"
    assert main([
        "evaluate", "--input", str(fixture), "--output", str(output), "--markdown", str(markdown),
    ]) == 0
    report = json.loads(output.read_text(encoding="utf-8"))
    assert report["synthetic"] is True
    assert report["notice"] == SYNTHETIC_NOTICE
    assert report["models"]["sklearn_ridge"]["overall"]["mae"] is not None
    assert f"> **{SYNTHETIC_NOTICE}**" in markdown.read_text(encoding="utf-8")
