from dataclasses import replace
from datetime import date, datetime, timezone

import pandas as pd
import pytest

from replate_ai.baseline import Prediction, predict_demand
from replate_ai.cli import main
from replate_ai.config import RecommendationConfig
from replate_ai.contract import ContractError, load_training_data, serialize_json, write_json
from replate_ai.preprocessing import build_dataset, daily_calendar
from replate_ai.profiling import profile
from replate_ai.recommend import generate_recommendations, recommended_quantity
from replate_ai.synthetic import generate_synthetic
from replate_ai.validation import validate


def record(
    record_id: int, day: str, sold: int = 5, surplus: int = 2, menu_id: int = 1,
) -> dict:
    return {
        "productionRecordId": record_id, "menuId": menu_id, "productionDate": day,
        "producedQuantity": sold + surplus, "soldQuantity": sold, "surplusQuantity": surplus,
    }


def document(*records: dict) -> dict:
    return {
        "schemaVersion": "1", "synthetic": False, "exportedAt": "2026-11-10T00:00:00Z",
        "menus": [{"menuId": menu_id, "restaurantId": menu_id, "name": f"Menu {menu_id}",
                   "normalPrice": 20000, "isActive": menu_id != 3} for menu_id in (1, 2, 3)],
        "productionRecords": list(records),
    }


@pytest.mark.parametrize("invalid_demand", [None, float("nan"), float("inf"), 1e16])
def test_ridge_and_median_fallback_share_run_without_sharing_labels(monkeypatch, invalid_demand):
    from replate_ai import sklearn_model

    target = "2026-11-30"
    history = [record(index, day.date().isoformat(), sold=index)
               for index, day in enumerate(pd.date_range("2026-10-01", periods=60), 1)]
    sparse = [record(100 + index, day, menu_id=2)
              for index, day in enumerate(("2026-11-09", "2026-11-16", "2026-11-23"))]
    data = load_training_data(document(*history, *sparse))
    config = RecommendationConfig(predictor="ridge")
    ridge = generate_recommendations(data, target)
    median = generate_recommendations(data, target, config=RecommendationConfig(predictor="median"))
    assert ridge.modelVersion.startswith("mixed-v")
    assert ridge.recommendations[0]["modelVersion"].startswith("ridge-v")
    assert "regresi Ridge" in ridge.recommendations[0]["insight"]
    assert ridge.recommendations[0]["predictedDemand"] != median.recommendations[0]["predictedDemand"]
    assert ridge.recommendations[1]["modelVersion"] == median.modelVersion
    assert "median" in ridge.recommendations[1]["insight"]

    with_future = load_training_data(document(*history, *sparse, record(150, target, sold=999)))
    future_run = generate_recommendations(with_future, target, config=config)
    assert future_run.recommendations[0]["predictedDemand"] == ridge.recommendations[0]["predictedDemand"]

    def failed_fit(*_args):
        if invalid_demand is None:
            raise RuntimeError("fixture")
        return Prediction(invalid_demand, "sklearn_ridge", 0, [], 0)

    monkeypatch.setattr(sklearn_model, "predict_demand_sklearn", failed_fit)
    fallback = generate_recommendations(data, target, config=config)
    assert fallback.modelVersion == median.modelVersion
    assert [row["predictedDemand"] for row in fallback.recommendations] == [
        row["predictedDemand"] for row in median.recommendations
    ]


def test_ridge_zero_is_valid_and_needs_no_production_buffer():
    history = [record(index, day.date().isoformat(), sold=0)
               for index, day in enumerate(pd.date_range("2026-10-01", periods=28), 1)]
    run = generate_recommendations(load_training_data(document(*history)), "2026-10-29")
    row = run.recommendations[0]
    assert row["modelVersion"].startswith("ridge-v")
    assert row["predictedDemand"] == row["recommendedQuantity"] == 0


@pytest.mark.parametrize("key", ["menus", "productionRecords"])
def test_contract(key: str) -> None:
    source = document(record(1, "2026-11-01"))
    loaded = load_training_data(source)
    assert loaded.production_records["productionDate"].iloc[0] == pd.Timestamp("2026-11-01")
    assert loaded.surplus_listings.empty
    assert "productionRecordId" in loaded.surplus_listings
    assert loaded.exported_at == source["exportedAt"]
    del source[key]
    with pytest.raises(ContractError, match=key):
        load_training_data(source)


def test_recommendation_timestamps_use_utc_milliseconds() -> None:
    source = load_training_data(document(
        record(1, "2026-11-02"),
        record(2, "2026-11-09"),
        record(3, "2026-11-16"),
    ))
    timestamps = ("2026-11-22T19:00:00.123100+00:00", "2026-11-23T02:00:00.123900+07:00",
                  "2026-11-22T19:00:00.124000+00:00")
    runs = [
        generate_recommendations(source, "2026-11-23", datetime.fromisoformat(timestamp))
        for timestamp in timestamps
    ]
    assert [run.generatedAt for run in runs] == [
        "2026-11-22T19:00:00.123+00:00",
        "2026-11-22T19:00:00.123+00:00",
        "2026-11-22T19:00:00.124+00:00",
    ]
    for run in runs:
        assert run.recommendations[0]["generatedAt"] == run.generatedAt


def test_validation_quarantines_every_issue() -> None:
    source = document(
        {**record(1, "2026-11-01"), "producedQuantity": 8},
        record(2, "2026-11-02", sold=-1),
        {**record(3, "2026-11-03"), "soldQuantity": 3.5},
        {**record(4, "2026-11-04"), "soldQuantity": None},
        record(5, "not a date"),
        record(6, "2026-11-05"),
        record(7, "2026-11-05"),
        record(8, "2026-11-06", menu_id=999),
        record(9, "2026-11-15"),
        record(10, "2026-11-08", menu_id=3),
    )
    result = validate(load_training_data(source), as_of="2026-11-10")
    assert result.summary() == {
        "INCONSISTENT_TOTAL": 1, "NEGATIVE_QUANTITY": 1, "NON_INTEGER_QUANTITY": 2,
        "INVALID_DATE": 1, "DUPLICATE_RECORD": 2, "UNKNOWN_MENU": 1, "FUTURE_DATE": 1,
    }
    assert result.clean_records["productionRecordId"].tolist() == [10]
    duplicate_ids = {issue["productionRecordId"] for issue in result.issues
                     if issue["code"] == "DUPLICATE_RECORD"}
    assert duplicate_ids == {6, 7}


def test_preprocessing_and_calendar() -> None:
    source = document(
        record(1, "2026-11-01", sold=0), record(2, "2026-11-03", surplus=0),
        record(3, "2026-11-04", sold=0, surplus=0),
    )
    source["surplusListings"] = [
        {"productionRecordId": 1, "initialQuantity": 1, "availableQuantity": 0},
        {"productionRecordId": 1, "initialQuantity": 1, "availableQuantity": 1},
        {"productionRecordId": 3, "initialQuantity": 0, "availableQuantity": 0},
    ]
    data = load_training_data(source)
    dataset = build_dataset(validate(data).clean_records, data.menus, data.surplus_listings)
    assert len(dataset) == 3
    assert dataset["rescue_sold"].iloc[0] == 1
    assert dataset["sell_through_rate"].iloc[0] == 0.5
    assert pd.isna(dataset["initialQuantity"].iloc[1])
    assert pd.isna(dataset["sell_through_rate"].iloc[2])
    assert pd.isna(dataset["surplus_ratio"].iloc[2])
    assert dataset["sold_out"].tolist() == [False, True, False]
    assert dataset["zero_sales"].tolist() == [True, False, True]
    assert dataset["is_weekend"].tolist() == [True, False, False]
    calendar = daily_calendar(dataset, 1)
    assert calendar["observed"].tolist() == [True, False, True, True]
    assert pd.isna(calendar.loc["2026-11-02", "soldQuantity"])
    assert calendar.loc["2026-11-01", "soldQuantity"] == 0


def test_baseline_same_weekday_zero_and_leakage() -> None:
    history = pd.DataFrame({
        "productionDate": ["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"],
        "soldQuantity": [0, 10, 16, 9999, 9999], "sold_out": [False, True, False, True, True],
    })
    result = predict_demand(history, "2026-11-02", RecommendationConfig())
    assert result.method == "same_weekday_median"
    assert result.predicted_demand == 10
    assert result.n_obs == 3
    assert result.sold_out_obs == 1
    assert result.used_dates[-1] == date(2026, 10, 26)


def test_baseline_recent_and_insufficient() -> None:
    history = pd.DataFrame({
        "productionDate": pd.date_range("2026-11-01", periods=5),
        "soldQuantity": [0, 3, 5, 6, 9],
    })
    config = RecommendationConfig()
    result = predict_demand(history, "2026-11-06", config)
    assert (result.method, result.predicted_demand) == ("recent_median", 5)
    result = predict_demand(history.iloc[:4], "2026-11-06", config)
    assert result.method == "insufficient_data"
    assert result.predicted_demand is None
    assert "4/5" in result.reason


@pytest.mark.parametrize(("demand", "sold_out", "maximum", "options", "expected"), [
    (32, 0, 40, {}, 36),
    (2, 0, 12, {}, 3),
    (0, 0, 12, {}, 0),
    (10, 1, 12, {}, 12),
    (20, 0, 8, {"max_recommended_multiplier": 1.3}, 11),
    (32, 0, 40, {"rounding": "round"}, 35),
    (10, 0, None, {}, 11),
    (None, 0, 12, {}, None),
])
def test_quantity(
    demand: float | None, sold_out: int, maximum: int | None, options: dict, expected: int | None,
) -> None:
    prediction = Prediction(demand, "recent_median", 5, [], sold_out)
    history = pd.DataFrame({"producedQuantity": [] if maximum is None else [maximum]})
    assert recommended_quantity(prediction, history, RecommendationConfig(**options)) == expected


@pytest.mark.parametrize("options", [
    {"buffer_ratio": -0.1}, {"same_weekday_min_obs": 0}, {"recent_window_days": 0},
    {"buffer_min_units": 0.5}, {"rounding": "floor"}, {"model_version_prefix": "x" * 50},
    {"sold_out_buffer_ratio": float("nan")},
])
def test_config_errors(options: dict) -> None:
    with pytest.raises(ValueError):
        RecommendationConfig(**options)


def test_config_json(tmp_path) -> None:
    path = tmp_path / "config.json"
    write_json(path, {"recent_min_obs": 4})
    assert RecommendationConfig.from_json(path).recent_min_obs == 4
    write_json(path, {"typo": 4})
    with pytest.raises(ValueError, match="typo"):
        RecommendationConfig.from_json(path)


def test_recommendations_isolation_determinism_and_skips() -> None:
    source = document(*[
        record(menu * 10 + offset, f"2026-11-0{offset + 1}", sold=4 + menu,
               surplus=0 if offset == 0 else 2, menu_id=menu)
        for menu in (1, 2, 3) for offset in range(1 if menu == 2 else 5)
    ])
    generated = datetime(2026, 11, 5, 19, tzinfo=timezone.utc)
    config = replace(RecommendationConfig(), recent_min_obs=1)
    first = generate_recommendations(load_training_data(source), generated_at=generated, config=config)
    second = generate_recommendations(load_training_data(source), generated_at=generated, config=config)
    assert first.to_json() == second.to_json()
    assert first.targetDate == "2026-11-07"
    assert [item["menuId"] for item in first.recommendations] == [1, 2]
    item = first.recommendations[0]
    assert len(item["modelVersion"]) <= 50
    assert len(item["insight"]) <= 1000
    assert all(word in item["insight"] for word in ("median", "porsi", "14 hari terakhir", "habis terjual"))
    assert item["generatedAt"].endswith("+00:00")
    source["productionRecords"][0].update(soldQuantity=50, producedQuantity=50)
    changed = generate_recommendations(load_training_data(source), generated_at=generated, config=config)
    assert changed.recommendations[1] == first.recommendations[1]
    default = generate_recommendations(load_training_data(source), generated_at=generated)
    assert [(item["menuId"], item["code"]) for item in default.skipped] == [(2, "INSUFFICIENT_DATA")]


def test_profile_sparse_history() -> None:
    data = load_training_data(document(record(1, "2026-11-01", sold=0), record(2, "2026-11-03")))
    report = profile(data, validate(data, as_of="2026-11-03"), "2026-11-03")
    assert report["global"]["n_records_clean"] == 2
    assert report["menus"]["1"]["span_days"] == 3
    assert report["menus"]["1"]["missing_dates"] == 1
    assert report["menus"]["1"]["zero_sales_days"] == 1
    assert report["menus"]["2"]["mean_sold"] is None
    assert report["menus"]["2"]["history_status"] == "insufficient"
    serialize_json(report)


def test_synthetic() -> None:
    source = generate_synthetic()
    assert source == generate_synthetic()
    assert source != generate_synthetic(seed=43)
    assert source["synthetic"] is True and "SYNTHETIC DATA" in source["notice"]
    assert validate(load_training_data(source)).summary() == {
        "INCONSISTENT_TOTAL": 2, "DUPLICATE_RECORD": 2, "NEGATIVE_QUANTITY": 1,
    }


def test_cli(tmp_path, capsys) -> None:
    input_path = tmp_path / "input.json"
    output = tmp_path / "output.json"
    markdown = tmp_path / "profile.md"
    write_json(input_path, generate_synthetic(days=30))
    args = ["--input", str(input_path), "--output", str(output)]
    assert main(["recommend", *args, "--target-date", "2026-09-02",
                 "--generated-at", "2026-09-01T19:00:00Z"]) == 0
    assert '"recommendedQuantity"' in output.read_text(encoding="utf-8")
    assert main(["profile", *args, "--as-of", "2026-09-01", "--markdown", str(markdown)]) == 0
    assert "Profil data produksi" in markdown.read_text(encoding="utf-8")
    assert main(["recommend", "--input", str(tmp_path / "absent.json"), "--output", str(output)]) == 2
    assert "Cannot read training data" in capsys.readouterr().err
    assert main(["profile"]) == 2
    assert main(["evaluate"]) == 2
