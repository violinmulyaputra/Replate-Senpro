from datetime import date, timedelta
from typing import Any

import pandas as pd

from .baseline import predict_demand
from .config import RecommendationConfig
from .contract import TrainingData
from .preprocessing import build_dataset
from .validation import ValidationResult


def _date_range(history: pd.DataFrame) -> dict[str, str | None]:
    dates = history["productionDate"]
    return {
        "first_date": dates.min().date().isoformat() if len(dates) else None,
        "last_date": dates.max().date().isoformat() if len(dates) else None,
    }


def _stat(value: float) -> float | None:
    return float(value) if pd.notna(value) else None


def profile(data: TrainingData, validation: ValidationResult, as_of: date | str) -> dict[str, Any]:
    cutoff = pd.Timestamp(as_of).date()
    dataset = build_dataset(validation.clean_records, data.menus, data.surplus_listings)
    dataset = dataset.loc[dataset["productionDate"] <= pd.Timestamp(cutoff)]
    config = RecommendationConfig()
    target = cutoff + timedelta(days=1)
    menus = {}
    for menu in data.menus.sort_values("menuId").itertuples(index=False):
        history = dataset.loc[dataset["menuId"] == menu.menuId]
        dates = history["productionDate"]
        span = (dates.max() - dates.min()).days + 1 if len(dates) else 0
        prediction = predict_demand(history, target, config)
        status = {
            "same_weekday_median": "sufficient", "recent_median": "limited",
            "insufficient_data": "insufficient",
        }[prediction.method]
        weekday_counts = history["day_of_week"].value_counts()
        stats = {}
        for name in ("produced", "sold", "surplus"):
            quantity = history[f"{name}Quantity"]
            stats[f"mean_{name}"] = _stat(quantity.mean())
            stats[f"median_{name}"] = _stat(quantity.median())
        menus[str(menu.menuId)] = {
            "restaurantId": int(menu.restaurantId), "name": menu.name,
            "isActive": bool(menu.isActive), "n_records": len(history), **_date_range(history),
            "span_days": span, "missing_dates": span - len(history),
            "zero_sales_days": int(history["zero_sales"].sum()),
            "sold_out_days": int(history["sold_out"].sum()), **stats,
            "mean_surplus_ratio": _stat(history["surplus_ratio"].mean()),
            "records_per_weekday": {str(day): int(weekday_counts.get(day, 0)) for day in range(7)},
            "history_status": status,
        }
    return {
        "global": {
            "synthetic": data.synthetic, "as_of": cutoff.isoformat(),
            "n_menus": len(data.menus), "n_active_menus": int(data.menus["isActive"].eq(True).sum()),
            "n_restaurants": int(data.menus["restaurantId"].nunique()),
            "n_records_raw": len(data.production_records), "n_records_clean": len(dataset),
            "issue_counts": validation.summary(), "date_range": _date_range(dataset),
        },
        "menus": menus,
    }


def markdown_summary(report: dict[str, Any]) -> str:
    totals = report["global"]
    lines = [
        "# Profil data produksi",
        "",
        f"Batas tanggal {totals['as_of']}. Ada {totals['n_menus']} menu, "
        f"{totals['n_active_menus']} di antaranya aktif.",
        f"Catatan valid hingga batas tanggal {totals['n_records_clean']} dari "
        f"{totals['n_records_raw']} catatan masukan.",
        "",
    ]
    if totals["synthetic"]:
        lines.extend(["Sumber berupa data sintetis.", ""])
    issues = ", ".join(f"{code} ({count})" for code, count in totals["issue_counts"].items())
    if issues:
        lines.extend([f"Masalah validasi — {issues}.", ""])
    lines.extend(
        f"- {menu['name']} ({menu_id}) — {menu['n_records']} catatan, "
        f"{menu['missing_dates']} hari tanpa catatan, status `{menu['history_status']}`."
        for menu_id, menu in report["menus"].items()
    )
    return "\n".join(lines) + "\n"
