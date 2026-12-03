import argparse
import csv
import json
from datetime import date, timedelta
from math import sqrt
from pathlib import Path
from statistics import mean

import pandas as pd

from replate_ai.baseline import predict_demand
from replate_ai.config import RecommendationConfig
from replate_ai.sklearn_model import predict_demand_sklearn

from .prepare import HOLDOUT_END, HOLDOUT_START, PRODUCTS, RESTAURANT_ID, history_window

MODELS = ("moving_average_14", "median", "ridge")


def load_inputs(sales_path: Path, folds_path: Path) -> tuple[pd.DataFrame, list[date]]:
    sales = pd.read_csv(sales_path)
    if list(sales.columns) != ["restaurant_id", "menu_id", "date", "sold_quantity"]:
        raise ValueError("Gunakan sales-long.csv dari tahap persiapan benchmark.")
    sales["date"] = pd.to_datetime(sales["date"], format="%Y-%m-%d", errors="raise")
    quantity = sales["sold_quantity"]
    if (
        sales.isna().any().any() or set(sales["restaurant_id"]) != {RESTAURANT_ID}
        or set(sales["menu_id"]) != set(PRODUCTS)
        or sales.duplicated(["menu_id", "date"]).any()
        or not pd.api.types.is_integer_dtype(quantity) or (quantity < 0).any()
        or (len(sales), sales["date"].nunique(), int(quantity.sum())) != (5320, 760, 95429)
    ):
        raise ValueError("Isi sales-long.csv tidak cocok dengan benchmark Stuttgart.")

    with folds_path.open(encoding="utf-8", newline="") as source:
        rows = list(csv.DictReader(source))
    targets = [stamp.date() for stamp in pd.date_range(HOLDOUT_START, HOLDOUT_END)]
    expected = [
        dict(zip(("target_date", "history_from", "history_to"),
                 (day.isoformat() for day in (target, *history_window(target)))))
        for target in targets
    ]
    holdout = sales["date"].between(pd.Timestamp(HOLDOUT_START), pd.Timestamp(HOLDOUT_END))
    if rows != expected or int(holdout.sum()) != len(targets) * len(PRODUCTS):
        raise ValueError("Tanggal holdout, label, atau cutoff walk-forward tidak cocok.")
    return sales, targets


def forecasts(menu_sales: pd.DataFrame, target: date) -> dict[str, float | None]:
    start, end = map(pd.Timestamp, history_window(target))
    eligible = menu_sales["date"].between(start, end)
    history = menu_sales.loc[eligible, ["date", "sold_quantity"]].rename(
        columns={"date": "productionDate", "sold_quantity": "soldQuantity"}
    )
    recent = history.loc[history["productionDate"] >= end - timedelta(days=13), "soldQuantity"]
    config = RecommendationConfig()
    return {
        "moving_average_14": float(recent.mean()) if len(recent) >= 5 else None,
        "median": predict_demand(history, target, config).predicted_demand,
        "ridge": predict_demand_sklearn(history, target, config).predicted_demand,
    }


def predict_rows(
    sales: pd.DataFrame, targets: list[date], *,
    series_fields: tuple[str, ...] = ("menu_id",), observed_only: bool = False,
) -> list[dict]:
    rows = []
    for series, menu_sales in sales.groupby(list(series_fields), sort=True):
        identity = dict(zip(series_fields, series))
        actuals = menu_sales.set_index("date")["sold_quantity"]
        for target in targets:
            stamp = pd.Timestamp(target)
            if observed_only and stamp not in actuals.index:
                continue
            predictions = forecasts(menu_sales, target)
            actual = int(actuals.loc[stamp])
            for model, prediction in predictions.items():
                rows.append({
                    **identity, "date": target.isoformat(), "model": model,
                    "actual": actual, "prediction": prediction,
                })
    return rows


def metrics(rows: list[dict]) -> dict:
    errors = [row["prediction"] - row["actual"] for row in rows if row["prediction"] is not None]
    count = len(errors)
    return {
        "n_observations": len(rows),
        "n_predicted": count,
        "coverage": count / len(rows) if rows else None,
        "mae": mean(map(abs, errors)) if count else None,
        "rmse": sqrt(mean(error**2 for error in errors)) if count else None,
        "mean_error": mean(errors) if count else None,
        "overprediction_rate": sum(error > 0 for error in errors) / count if count else None,
        "underprediction_rate": sum(error < 0 for error in errors) / count if count else None,
    }


def summarize(
    rows: list[dict], *, series_fields: tuple[str, ...] = ("menu_id",),
    breakdowns: tuple[tuple[str, str], ...] = (("per_menu", "menu_id"),),
) -> dict:
    def key(row):
        return tuple(row[field] for field in series_fields) + (row["date"],)

    predicted = {
        model: {key(row) for row in rows if row["model"] == model and row["prediction"] is not None}
        for model in MODELS
    }
    common = set.intersection(*predicted.values())
    groups = {
        field: sorted({row[field] for row in rows}) for _, field in breakdowns
    }
    report = {}
    for scope, subset in (
        ("all_observations", rows),
        ("common_observations", [row for row in rows if key(row) in common]),
    ):
        report[scope] = {}
        for model in MODELS:
            model_rows = [row for row in subset if row["model"] == model]
            report[scope][model] = {
                "overall": metrics(model_rows),
                **{
                    label: {
                        value: metrics([row for row in model_rows if row[field] == value])
                        for value in groups[field]
                    }
                    for label, field in breakdowns
                },
            }

    # Same thresholds as Replate, applied to observed sales with unknown censoring.
    pair = predicted["median"] & predicted["ridge"]
    pair_metrics = {
        model: metrics([row for row in rows if row["model"] == model and key(row) in pair])
        for model in ("median", "ridge")
    }
    median_mae = pair_metrics["median"]["mae"]
    ridge_mae = pair_metrics["ridge"]["mae"]
    coverage = report["all_observations"]["ridge"]["overall"]["coverage"]
    passes = len(pair) >= 30 and coverage >= 0.8 and median_mae > 0 and ridge_mae <= 0.9 * median_mae
    report["selection_on_observed_sales"] = {
        "n_paired": len(pair), "ridge_coverage": coverage,
        "median_mae": median_mae, "ridge_mae": ridge_mae,
        "decision": "recommend ridge" if passes else "keep median",
    }
    return report


def write_forecast_report(rows: list[dict], report: dict, output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    with (output_dir / "forecast-predictions.csv").open("w", encoding="utf-8", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    with (output_dir / "forecast-metrics.json").open("w", encoding="utf-8", newline="\n") as output:
        json.dump(report, output, indent=2, allow_nan=False)
        output.write("\n")


def evaluate(sales_path: Path, folds_path: Path, output_dir: Path) -> None:
    sales, targets = load_inputs(sales_path, folds_path)
    rows = predict_rows(sales, targets)
    write_forecast_report(rows, summarize(rows), output_dir)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Evaluasi penjualan Stuttgart dengan walk-forward.")
    parser.add_argument("--input-dir", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    try:
        evaluate(args.input_dir / "sales-long.csv", args.input_dir / "walk-forward.csv", args.output_dir)
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"{error}\n")
