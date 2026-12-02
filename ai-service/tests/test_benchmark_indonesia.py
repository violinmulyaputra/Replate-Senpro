from datetime import date
from io import StringIO

import pandas as pd
import pytest

from replate_benchmark.evaluate import MODELS, predict_rows, summarize
from replate_benchmark.indonesia import SERIES_FIELDS, aggregate_snacks, verified_source

PRODUCTS = """ProductId,ProductName,Variant,Category
13,Banana Bread,Chocolate,Snacks
14,Banana Bread,Original,Snacks
20,Coffee,-,Drink
"""
TRANSACTION_HEADER = "Outlet,Date,ReceiptNumber,Items,TotalItem\n"


def test_aggregate_counts_each_matching_pos_item_without_filling_dates():
    source = TRANSACTION_HEADER + (
        'SHOP001,2025-08-06,A,"Banana Bread (Chocolate), Banana Bread (Chocolate), Coffee",3\n'
        'SHOP001,2025-08-06,B,"Banana Bread (Chocolate), Banana Bread (Original)",2\n'
        'SHOP002,2025-08-06,A,Banana Bread (Chocolate),1\n'
        'SHOP001,2025-08-07,C,Coffee,1\n'
        'SHOP001,2025-08-08,D,Banana Bread (Original),1\n'
    )
    result = aggregate_snacks(StringIO(PRODUCTS), StringIO(source))
    assert list(result.itertuples(index=False, name=None)) == [
        ("SHOP001", "13", pd.Timestamp("2025-08-06"), 3),
        ("SHOP001", "14", pd.Timestamp("2025-08-06"), 1),
        ("SHOP001", "14", pd.Timestamp("2025-08-08"), 1),
        ("SHOP002", "13", pd.Timestamp("2025-08-06"), 1),
    ]


def test_invalid_receipt_item_count_and_wrong_checksum_are_rejected(tmp_path):
    source = TRANSACTION_HEADER + "SHOP001,2025-08-06,A,Banana Bread (Chocolate),2\n"
    with pytest.raises(ValueError, match="jumlah item POS"):
        aggregate_snacks(StringIO(PRODUCTS), StringIO(source))
    wrong_file = tmp_path / "Products.csv"
    wrong_file.write_text(PRODUCTS)
    with pytest.raises(ValueError, match="SHA-256"):
        verified_source(wrong_file)


def test_forecasts_use_observed_targets_and_history_from_the_same_outlet_product():
    target = date(2025, 8, 6)
    history_days = pd.to_datetime(["2025-07-24", "2025-07-28", "2025-07-30",
                                   "2025-08-01", "2025-08-04"])
    data = pd.DataFrame([
        (outlet, product, day, quantity)
        for outlet, product, quantity in (("A", "13", 2), ("B", "13", 9), ("A", "14", 6))
        for day in history_days
    ] + [
        ("A", "13", pd.Timestamp("2025-08-05"), 1000),
        ("A", "13", pd.Timestamp(target), 2000),
        ("B", "13", pd.Timestamp(target), 3000),
        ("A", "14", pd.Timestamp(target), 4000),
    ], columns=[*SERIES_FIELDS, "date", "sold_quantity"])
    rows = predict_rows(
        data, [target, date(2025, 8, 7)], series_fields=SERIES_FIELDS, observed_only=True,
    )
    assert len(rows) == 9
    assert {
        (row["outlet_id"], row["product_id"]): row["prediction"]
        for row in rows if row["model"] == "moving_average_14"
    } == {("A", "13"): 2, ("B", "13"): 9, ("A", "14"): 6}


def test_common_predictions_cannot_be_matched_across_outlets():
    rows = [
        {"outlet_id": outlet, "product_id": "13", "date": "2025-08-06",
         "model": model, "actual": 2, "prediction": None if outlet == "A" and model == "ridge" else 2}
        for outlet in ("A", "B") for model in MODELS
    ]
    report = summarize(
        rows, series_fields=SERIES_FIELDS,
        breakdowns=(("per_outlet", "outlet_id"), ("per_product", "product_id")),
    )
    assert report["common_observations"]["median"]["per_outlet"]["A"]["n_observations"] == 0
    assert report["common_observations"]["median"]["per_product"]["13"]["n_observations"] == 1
    assert report["selection_on_observed_sales"]["n_paired"] == 1
