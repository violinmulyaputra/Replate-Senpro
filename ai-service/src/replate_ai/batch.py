import logging
import os
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from .api_client import AiApiClient, ApiError
from .config import RecommendationConfig
from .recommend import RecommendationRun, generate_recommendations

logger = logging.getLogger(__name__)
jakarta = ZoneInfo("Asia/Jakarta")


@dataclass(frozen=True)
class BatchSummary:
    generated_at: str
    target_date: str
    history_from: str
    history_to: str
    synthetic: bool
    restaurants: int
    succeeded: int
    failed: int
    recommendations: int
    skipped: int
    validation_issues: int


def history_days_from_env() -> int:
    try:
        days = int(os.environ.get("AI_BATCH_HISTORY_DAYS", "112"))
    except ValueError:
        raise ValueError("AI_BATCH_HISTORY_DAYS harus berupa bilangan 1–112.") from None
    if not 1 <= days <= 112:
        raise ValueError("AI_BATCH_HISTORY_DAYS harus berupa bilangan 1–112.")
    return days


def run_restaurant(
    client: AiApiClient, restaurant_id: int, start: date, end: date, target: date,
    generated_at: datetime | None, config: RecommendationConfig | None, *, synthetic: bool,
) -> RecommendationRun:
    if config and config.predictor == "ridge" and (not synthetic or not client.is_loopback):
        raise ValueError("Eksperimen Ridge memerlukan API loopback dan --synthetic.")
    data = client.training_data(restaurant_id, start, end, synthetic=synthetic)
    run = generate_recommendations(data, target, generated_at, config)
    client.save(run)
    return run


def run_batch(
    client: AiApiClient, *, started_at: datetime | None = None,
    restaurant_ids: list[int] | None = None, synthetic: bool = False,
    config: RecommendationConfig | None = None,
) -> BatchSummary:
    if config and config.predictor == "ridge" and (not synthetic or not client.is_loopback):
        raise ValueError("Eksperimen Ridge memerlukan API loopback dan --synthetic.")
    if synthetic and not restaurant_ids:
        raise ValueError("Batch sintetis memerlukan minimal satu --restaurant-id fixture.")
    if restaurant_ids is not None and any(not 1 <= id_ <= 2_147_483_647 for id_ in restaurant_ids):
        raise ValueError("--restaurant-id harus berupa ID restoran yang valid.")
    started = started_at or datetime.now(timezone.utc)
    if started.utcoffset() is None:
        raise ValueError("Waktu mulai batch memerlukan zona waktu.")
    generated_at = started.astimezone(timezone.utc)
    today = generated_at.astimezone(jakarta).date()
    target = today + timedelta(days=1)
    end = today - timedelta(days=1)
    start = end - timedelta(days=history_days_from_env() - 1)

    eligible = set(client.restaurants())
    candidates = sorted(eligible if restaurant_ids is None else set(restaurant_ids))
    succeeded = failed = recommendations = skipped = issues = 0
    any_synthetic = synthetic
    logger.info("Batch target=%s history=%s..%s restaurants=%d synthetic=%s", target, start, end, len(candidates), synthetic)
    for restaurant_id in candidates:
        if restaurant_id not in eligible:
            failed += 1
            logger.warning("Restoran %d tidak memenuhi syarat.", restaurant_id)
            continue
        try:
            run = run_restaurant(client, restaurant_id, start, end, target, generated_at, config, synthetic=synthetic)
        except ApiError as error:
            failed += 1
            logger.warning("Restoran %d gagal: %s", restaurant_id, error)
        except Exception as error:
            failed += 1
            logger.warning("Restoran %d gagal memproses data (%s).", restaurant_id, type(error).__name__)
        else:
            succeeded += 1
            recommendations += len(run.recommendations)
            skipped += len(run.skipped)
            issues += len(run.validationIssues)
            any_synthetic = any_synthetic or run.synthetic
            logger.info("Restoran %d diterima: rekomendasi=%d dilewati=%d sintetis=%s",
                        restaurant_id, len(run.recommendations), len(run.skipped), run.synthetic)

    return BatchSummary(
        generated_at.isoformat(timespec="milliseconds"), target.isoformat(), start.isoformat(), end.isoformat(),
        any_synthetic, len(candidates), succeeded, failed, recommendations, skipped, issues,
    )
