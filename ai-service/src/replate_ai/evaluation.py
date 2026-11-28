from datetime import date
from math import sqrt
from statistics import mean

import pandas as pd

from .baseline import predict_demand
from .config import RecommendationConfig
from .contract import TrainingData
from .preprocessing import build_dataset
from .recommend import recommended_quantity
from .validation import validate

SYNTHETIC_NOTICE = "Results computed on SYNTHETIC data \u2014 not real-world model performance."


def _mean(values: list[int | float]) -> float | None:
    return mean(values) if values else None


def _metrics(rows: list[dict]) -> dict:
    predicted = [row for row in rows if row["prediction"] is not None]
    errors = [row["prediction"] - row["actual"] for row in predicted]
    absolute = [abs(error) for error in errors]
    over = [error for error in errors if error > 0]
    under = [-error for error in errors if error < 0]
    total_actual = sum(row["actual"] for row in predicted)
    return {
        "n_rows": len(rows), "n_predicted": len(predicted), "n_skipped": len(rows) - len(predicted),
        "n_censored": sum(row["censored"] for row in rows),
        "coverage": len(predicted) / len(rows) if rows else None,
        "mae": _mean(absolute), "rmse": sqrt(mean([error**2 for error in errors])) if errors else None,
        "bias": _mean(errors), "wape": sum(absolute) / total_actual if total_actual else None,
        "over_count": len(over), "under_count": len(under),
        "exact_count": len(errors) - len(over) - len(under),
        "mean_over": _mean(over), "mean_under": _mean(under),
    }


def _simulation(rows: list[dict]) -> dict:
    matched = [row for row in rows if row["recommendation"] is not None]
    surplus = [max(row["recommendation"] - row["actual"], 0) for row in matched]
    shortage = [max(row["actual"] - row["recommendation"], 0) for row in matched]
    historical = [row["historical_surplus"] for row in matched]

    def summarize(surplus: list[int], shortage: list[int]) -> dict:
        return {
            "total_surplus": sum(surplus), "mean_surplus": _mean(surplus),
            "total_shortage": sum(shortage), "mean_shortage": _mean(shortage),
            "stockout_rate": _mean([amount > 0 for amount in shortage]),
        }

    return {
        "n_rows": len(matched), "n_skipped": len(rows) - len(matched),
        "simulated": summarize(surplus, shortage),
        "historical": summarize(historical, [0] * len(matched)),
        "historical_total_produced": sum(row["historical_produced"] for row in matched),
        "surplus_reduction": sum(historical) - sum(surplus) if matched else None,
    }


def _selection(model_reports: dict) -> dict:
    baseline = model_reports.get("baseline")
    ridge = model_reports.get("sklearn_ridge")
    common = []
    if baseline is not None and ridge is not None:
        baseline_rows = {
            (row["menu_id"], row["date"]): row for row in baseline["predictions"]
            if not row["censored"] and row["prediction"] is not None
        }
        for row in ridge["predictions"]:
            other = baseline_rows.get((row["menu_id"], row["date"]))
            if other is not None and row["prediction"] is not None:
                common.append((other, row))

    baseline_mae = _mean([abs(left["prediction"] - left["actual"]) for left, _ in common])
    ridge_mae = _mean([abs(right["prediction"] - right["actual"]) for _, right in common])
    coverage = ridge["overall"]["coverage"] if ridge is not None else None
    decision = "keep baseline"
    if baseline is None or ridge is None:
        reason = "Perbandingan memerlukan baseline dan sklearn_ridge."
    elif len(common) < 30:
        reason = "Kurang dari 30 baris tanpa sensor diprediksi oleh kedua model."
    elif coverage is None or coverage < 0.8:
        reason = "Cakupan sklearn_ridge di bawah 80%."
    elif baseline_mae == 0 or ridge_mae > 0.9 * baseline_mae:
        reason = "MAE sklearn_ridge belum turun minimal 10%."
    else:
        decision = "recommend sklearn_ridge"
        reason = "MAE turun minimal 10%, dengan minimal 30 baris pembanding dan cakupan minimal 80%."
    return {
        "decision": decision, "reason": reason, "n_common_rows": len(common),
        "baseline_mae": baseline_mae, "sklearn_ridge_mae": ridge_mae,
        "sklearn_coverage": coverage,
    }


def _prediction_row(row, prediction, history, config) -> dict:
    day = row.productionDate
    lookback = max(config.same_weekday_lookback_weeks * 7, config.recent_window_days)
    cap_history = history.loc[history["productionDate"] >= day - pd.Timedelta(days=lookback)]
    used_max = max(prediction.used_dates, default=None)
    return {
        "menu_id": int(row.menuId), "date": day.date().isoformat(),
        "actual": int(row.soldQuantity), "censored": bool(row.sold_out),
        "historical_produced": int(row.producedQuantity),
        "historical_surplus": int(row.surplusQuantity),
        "prediction": prediction.predicted_demand,
        "used_max_date": used_max.isoformat() if used_max is not None else None,
        "recommendation": recommended_quantity(prediction, cap_history, config) if not row.sold_out else None,
    }


def backtest(
    data: TrainingData, config: RecommendationConfig,
    start_date: date | str | None = None, end_date: date | str | None = None,
    models: tuple[str, ...] = ("baseline", "sklearn_ridge"), min_train_days: int = 28,
) -> dict:
    predictors = {"baseline": predict_demand}
    if "sklearn_ridge" in models:
        from .sklearn_model import predict_demand_sklearn

        predictors["sklearn_ridge"] = predict_demand_sklearn
    for name in models:
        if name not in predictors:
            raise ValueError(f"Model tidak dikenal: {name}")
    if min_train_days < 0:
        raise ValueError("min_train_days harus non-negatif")

    as_of = data.production_records["productionDate"].max()
    validation = validate(data, as_of=as_of.date() if pd.notna(as_of) else None)
    dataset = build_dataset(validation.clean_records, data.menus, data.surplus_listings)
    dates = dataset["productionDate"]
    start = (pd.Timestamp(start_date).normalize() if start_date is not None
             else dates.min() + pd.Timedelta(days=min_train_days))
    end = pd.Timestamp(end_date).normalize() if end_date is not None else dates.max()
    active_ids = sorted(data.menus.loc[data.menus["isActive"].eq(True), "menuId"].unique())
    model_rows = {name: {} for name in models}
    n_rows = 0
    n_censored = 0
    for menu_id in active_ids:
        history = dataset.loc[dataset["menuId"] == menu_id].sort_values("productionDate")
        eval_rows = history.loc[history["productionDate"].between(start, end)]
        n_rows += len(eval_rows)
        n_censored += int(eval_rows["sold_out"].sum())
        for menus in model_rows.values():
            menus[str(menu_id)] = []
        for row in eval_rows.itertuples(index=False):
            past = history.loc[history["productionDate"] < row.productionDate]
            for name, menus in model_rows.items():
                prediction = predictors[name](past, row.productionDate, config)
                menus[str(menu_id)].append(_prediction_row(row, prediction, past, config))

    model_reports = {}
    for name, menus in model_rows.items():
        rows = [row for menu_rows in menus.values() for row in menu_rows]
        uncensored = [row for row in rows if not row["censored"]]
        model_reports[name] = {
            "overall": _metrics(rows), "uncensored": _metrics(uncensored),
            "per_menu": {
                menu_id: {
                    "overall": _metrics(menu_rows),
                    "uncensored": _metrics([row for row in menu_rows if not row["censored"]]),
                }
                for menu_id, menu_rows in menus.items()
            },
            "recommendation_simulation": _simulation(uncensored),
            "predictions": rows,
        }
    return {
        "synthetic": data.synthetic, "notice": SYNTHETIC_NOTICE if data.synthetic else "",
        "evaluation_window": {
            "start_date": start.date().isoformat() if pd.notna(start) else None,
            "end_date": end.date().isoformat() if pd.notna(end) else None,
        },
        "n_rows": n_rows, "n_censored": n_censored, "models": model_reports,
        "selection": _selection(model_reports),
        "notes": [
            "Saat stok habis, penjualan tercatat adalah batas bawah permintaan. "
            "Jika prediksi lebih rendah dari penjualan tercatat, galatnya juga merupakan batas bawah.",
            "Tanggal tanpa catatan valid dikeluarkan dari evaluasi.",
            "Setiap model hanya memakai riwayat menu terkait sebelum tanggal prediksi.",
            "Model hanya memakai data produksi dan penjualan historis, tanpa faktor eksternal.",
            "Simulasi membandingkan rekomendasi dan produksi historis pada baris tanpa sensor yang sama. "
            "Kekurangan historis pada baris tersebut dianggap nol.",
            "Keputusan pemilihan model bersifat saran. Model produksi tetap baseline.",
        ],
    }


def markdown_report(report: dict) -> str:
    def number(value, format_spec=".2f") -> str:
        return format(value, format_spec) if value is not None else "-"

    lines = ["# Evaluasi kronologis model permintaan", ""]
    if report["synthetic"]:
        lines.extend([f"> **{report['notice']}**", ""])
    window = report["evaluation_window"]
    lines.extend([
        "## Periode evaluasi", "",
        f"{window['start_date'] or '-'} s.d. {window['end_date'] or '-'}, "
        f"{report['n_rows']} baris teramati, {report['n_censored']} tersensor.", "",
        "## Metrik prediksi", "",
        "| Model | Baris | Diprediksi | Dilewati | Cakupan | MAE | RMSE | WAPE | bias |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ])
    for name, model in report["models"].items():
        for group, label in (("overall", "Semua"), ("uncensored", "Tanpa sensor")):
            m = model[group]
            lines.append(
                f"| {name} | {label} | {m['n_predicted']} | {m['n_skipped']} | "
                f"{number(m['coverage'], '.1%')} | {number(m['mae'])} | {number(m['rmse'])} | "
                f"{number(m['wape'], '.1%')} | {number(m['bias'])} |"
            )
    lines.extend([
        "", "## Prediksi berlebih dan kurang", "",
        "| Model | Baris | Berlebih | Kurang | Tepat | Rata-rata lebih | Rata-rata kurang |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ])
    for name, model in report["models"].items():
        for group, label in (("overall", "Semua"), ("uncensored", "Tanpa sensor")):
            m = model[group]
            lines.append(
                f"| {name} | {label} | {m['over_count']} | {m['under_count']} | {m['exact_count']} | "
                f"{number(m['mean_over'])} | {number(m['mean_under'])} |"
            )
    lines.extend([
        "", "## Simulasi rekomendasi produksi", "",
        "| Model | Skenario | Baris | Total surplus | Rata-rata surplus | Total kekurangan | "
        "Rata-rata kekurangan | Stockout rate |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ])
    for name, model in report["models"].items():
        simulation = model["recommendation_simulation"]
        for key, label in (("simulated", "Rekomendasi"), ("historical", "Historis")):
            s = simulation[key]
            lines.append(
                f"| {name} | {label} | {simulation['n_rows']} | {s['total_surplus']} | "
                f"{number(s['mean_surplus'])} | {s['total_shortage']} | "
                f"{number(s['mean_shortage'])} | {number(s['stockout_rate'], '.1%')} |"
            )
    selection = report["selection"]
    lines.extend([
        "", "## Pemilihan model", "",
        f"**{selection['decision']}**. {selection['reason']}", "",
        f"Pada {selection['n_common_rows']} baris pembanding, MAE baseline "
        f"{number(selection['baseline_mae'])} porsi dan MAE sklearn_ridge "
        f"{number(selection['sklearn_ridge_mae'])} porsi. Cakupan sklearn_ridge "
        f"{number(selection['sklearn_coverage'], '.1%')}.",
        "", "## Catatan", "",
        *(f"- {note}" for note in report["notes"]),
    ])
    return "\n".join(lines) + "\n"
