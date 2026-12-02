from datetime import date, timedelta
from io import StringIO

import pytest

from replate_benchmark.prepare import (
    HOLDOUT_END,
    HOLDOUT_START,
    PRODUCTS,
    holdout_dates,
    history_window,
    prepare,
    transform,
)


def csv_source(*rows):
    header = ";".join(("DEMAND_DATE", *PRODUCTS, "TOTAL", "CALAMARI_DEMAND_T1"))
    return StringIO("\n".join((header, *rows)))


def test_transform_keeps_original_menu_and_zeros_without_filling_dates():
    sales = transform(csv_source(
        "9.15.2015;2;3;4;5;6;7;8;999;999",
        "9.13.2015;0;1;2;3;4;5;6;999;999",
    ))
    assert len(sales) == 14
    assert {sale.menu_id for sale in sales} == set(PRODUCTS)
    assert len({sale.restaurant_id for sale in sales}) == 1
    assert {sale.date for sale in sales} == {date(2015, 9, 13), date(2015, 9, 15)}
    assert (sales[0].menu_id, sales[0].sold_quantity) == ("CALAMARI", 0)
    assert sum(sale.sold_quantity for sale in sales) == 56


@pytest.mark.parametrize("invalid_row, message", [
    ("2.30.2015;1;2;3;4;5;6;7;0;0", "Baris 2"),
    ("9.13.2015;-1;2;3;4;5;6;7;0;0", "integer nonnegatif"),
    ("9.13.2015;;2;3;4;5;6;7;0;0", "integer nonnegatif"),
    ("9.13.2015;1.5;2;3;4;5;6;7;0;0", "integer nonnegatif"),
    ("9.13.2015;1", "Jumlah kolom"),
])
def test_transform_rejects_invalid_rows(invalid_row, message):
    with pytest.raises(ValueError, match=message):
        transform(csv_source(invalid_row))


def test_transform_rejects_missing_product_and_duplicate_dates():
    with pytest.raises(ValueError, match="tepat sekali"):
        transform(StringIO("DEMAND_DATE;CALAMARI\n"))
    row = "9.13.2015;1;2;3;4;5;6;7;0;0"
    with pytest.raises(ValueError, match="Tanggal duplikat"):
        transform(csv_source(row, row))


def test_holdout_bounds_are_inclusive_and_walk_forward_excludes_h_minus_one():
    days = ("9.12.2015", "9.13.2015", "9.15.2015", "11.7.2015", "11.8.2015")
    sales = transform(csv_source(*(f"{day};1;2;3;4;5;6;7;0;0" for day in days)))
    targets = holdout_dates(sales)
    assert targets == [HOLDOUT_START, date(2015, 9, 15), HOLDOUT_END]
    for target in targets:
        start, end = history_window(target)
        assert (end - start).days + 1 == 112
        assert end == target - timedelta(days=2)
    start, end = history_window(targets[1])
    assert sorted({sale.date for sale in sales if start <= sale.date <= end}) == [
        date(2015, 9, 12), HOLDOUT_START,
    ]


def test_prepare_rejects_unverified_input_before_writing(tmp_path):
    source = tmp_path / "data_preprocessed.csv"
    source.write_text("not the published CSV")
    output = tmp_path / "output"
    with pytest.raises(ValueError, match="SHA-256"):
        prepare(source, output)
    assert not output.exists()
