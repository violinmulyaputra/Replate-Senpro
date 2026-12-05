import logging
from dataclasses import asdict, dataclass
from datetime import date, datetime, timedelta, timezone
from math import ceil
from typing import Any

import pandas as pd

from . import __version__
from .baseline import Prediction, predict_demand
from .config import RecommendationConfig
from .contract import TrainingData, serialize_json
from .preprocessing import build_dataset
from .validation import validate

WIB = timezone(timedelta(hours=7))
WEEKDAYS = ("Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu")
logger = logging.getLogger(__name__)


@dataclass
class RecommendationRun:
    schemaVersion: str
    synthetic: bool
    modelVersion: str
    generatedAt: str
    targetDate: str
    recommendations: list[dict[str, Any]]
    skipped: list[dict[str, Any]]
    validationIssues: list[dict[str, Any]]
    config: dict[str, Any]

    def to_json(self) -> str:
        return serialize_json(asdict(self))


def recommended_quantity(
    prediction: Prediction, history: pd.DataFrame, config: RecommendationConfig,
) -> int | None:
    """Apply the production cap using the menu history in the cap lookback window."""
    demand = prediction.predicted_demand
    if demand is None:
        return None
    if demand == 0:
        return 0
    ratio = config.buffer_ratio
    if prediction.sold_out_obs:
        ratio += config.sold_out_buffer_ratio
    base = demand + max(demand * ratio, config.buffer_min_units)
    quantity = ceil(base) if config.rounding == "ceil" else round(base)
    if not history.empty:
        maximum = history["producedQuantity"].max()
        if pd.notna(maximum):
            quantity = min(quantity, ceil(float(maximum) * config.max_recommended_multiplier))
    return max(0, quantity)


def _insight(
    prediction: Prediction, demand: float, quantity: int, target: date, config: RecommendationConfig,
) -> str:
    if prediction.method == "sklearn_ridge":
        source = f"regresi Ridge dengan histori penjualan {prediction.n_obs} hari"
    elif prediction.method == "same_weekday_median":
        period = (
            f"{prediction.n_obs} hari {WEEKDAYS[target.weekday()]} "
            f"dalam {config.same_weekday_lookback_weeks} minggu terakhir"
        )
        source = f"median penjualan {period}"
    else:
        source = f"median penjualan {prediction.n_obs} hari dalam {config.recent_window_days} hari terakhir"
    details = ""
    if demand > 0:
        ratio = config.buffer_ratio + (config.sold_out_buffer_ratio if prediction.sold_out_obs else 0)
        uncapped = demand + max(demand * ratio, config.buffer_min_units)
        uncapped = ceil(uncapped) if config.rounding == "ceil" else round(uncapped)
        details = f" Termasuk cadangan {ratio:.0%} (minimal {config.buffer_min_units} porsi)."
        if quantity < uncapped:
            details += (
                f" Dibatasi {config.max_recommended_multiplier:g}x produksi tertinggi "
                "pada periode riwayat."
            )
    warning = ""
    if prediction.sold_out_obs:
        warning = (
            f" Pada {prediction.sold_out_obs} hari, stok habis terjual. "
            "Permintaan sebenarnya mungkin lebih tinggi."
        )
    return (
        f"Perkiraan permintaan {round(demand, 2):g} porsi berdasarkan {source}. "
        f"Rekomendasi produksi {quantity} porsi.{details}{warning}"
    )


def _predict(history: pd.DataFrame, target: date, config: RecommendationConfig) -> Prediction:
    if config.predictor == "ridge":
        try:
            from .sklearn_model import predict_demand_sklearn

            ridge = predict_demand_sklearn(history, target, config)
            if ridge.predicted_demand is not None and 0 <= ridge.predicted_demand < 1e16:
                return ridge
        except Exception as error:
            logger.warning("Ridge gagal (%s). Menggunakan median.", type(error).__name__)
    return predict_demand(history, target, config)


def generate_recommendations(
    data: TrainingData, target_date: date | str | None = None,
    generated_at: datetime | None = None, config: RecommendationConfig | None = None,
) -> RecommendationRun:
    config = config or RecommendationConfig()
    generated = generated_at if generated_at is not None else datetime.now(timezone.utc)
    if generated.utcoffset() is None:
        generated = generated.replace(tzinfo=timezone.utc)
    target = (pd.Timestamp(target_date).date() if target_date is not None
              else generated.astimezone(WIB).date() + timedelta(days=1))
    validation = validate(data, as_of=target - timedelta(days=1))
    dataset = build_dataset(validation.clean_records, data.menus, data.surplus_listings)
    median_version = f"{config.model_version_prefix}-v{__version__}"
    ridge_version = f"ridge-v{__version__}"
    run = RecommendationRun(
        "1", data.synthetic, ridge_version if config.predictor == "ridge" else median_version, generated.astimezone(timezone.utc).isoformat(timespec="milliseconds"), target.isoformat(),
        [], [], validation.issues, asdict(config),
    )
    lookback = max(config.same_weekday_lookback_weeks * 7, config.recent_window_days)
    earliest = pd.Timestamp(target) - pd.Timedelta(days=lookback)
    active = data.menus.loc[data.menus["isActive"].eq(True)].sort_values("menuId")
    for menu in active.itertuples(index=False):
        history = dataset.loc[dataset["menuId"] == menu.menuId]
        prediction = _predict(history, target, config)
        ownership = {"menuId": int(menu.menuId), "restaurantId": int(menu.restaurantId)}
        quantity = recommended_quantity(
            prediction, history.loc[history["productionDate"] >= earliest], config,
        )
        demand = prediction.predicted_demand
        if demand is None or quantity is None:
            run.skipped.append({**ownership, "reason": prediction.reason, "code": "INSUFFICIENT_DATA"})
            continue
        run.recommendations.append({
            **ownership, "targetDate": run.targetDate,
            "predictedDemand": round(demand, 2),
            "recommendedQuantity": quantity,
            "insight": _insight(prediction, demand, quantity, target, config),
            "modelVersion": ridge_version if prediction.method == "sklearn_ridge" else median_version,
            "generatedAt": run.generatedAt,
        })
    versions = {row["modelVersion"] for row in run.recommendations}
    if versions:
        run.modelVersion = versions.pop() if len(versions) == 1 else f"mixed-v{__version__}"
    return run
