from datetime import datetime, timedelta, timezone

from replate_ai.config import RecommendationConfig
from replate_ai.contract import load_training_data
from replate_ai.recommend import generate_recommendations

GENERATED = datetime(2026, 11, 22, 19, tzinfo=timezone.utc)


def _data(sold: list[int], produced: list[int]):
    start = datetime(2026, 11, 2)  # Monday
    records = [
        {"productionRecordId": i + 1, "menuId": 1,
         "productionDate": (start + timedelta(days=i)).date().isoformat(),
         "producedQuantity": p, "soldQuantity": s, "surplusQuantity": p - s}
        for i, (s, p) in enumerate(zip(sold, produced))
    ]
    return load_training_data({
        "menus": [{"menuId": 1, "restaurantId": 1, "name": "Menu", "normalPrice": 1, "isActive": True}],
        "productionRecords": records,
    })


def test_insight_reports_buffer_as_whole_percent_without_cap() -> None:
    run = generate_recommendations(_data([10] * 14, [12] * 14), "2026-11-16", GENERATED)
    insight = run.recommendations[0]["insight"]
    assert "cadangan 10%" in insight
    assert "Dibatasi" not in insight


def test_insight_mentions_cap_when_applied() -> None:
    # Sold out at 10 every day; buffer wants 12 but cap = 1.0 x max produced (10).
    config = RecommendationConfig(max_recommended_multiplier=1.0)
    run = generate_recommendations(_data([10] * 14, [10] * 14), "2026-11-16", GENERATED, config)
    item = run.recommendations[0]
    assert item["predictedDemand"] == 10
    assert item["recommendedQuantity"] == 10
    assert "Dibatasi 1x produksi tertinggi" in item["insight"]
