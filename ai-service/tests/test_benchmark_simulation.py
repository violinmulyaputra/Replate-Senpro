import csv
from datetime import timedelta
from decimal import Decimal
from io import StringIO

import pytest

from replate_benchmark.evaluate import MODELS
from replate_benchmark.prepare import HOLDOUT_END, HOLDOUT_START, PRODUCTS
from replate_benchmark.simulate import SimulationRow, metrics, production_for, simulate_rows, summarize


@pytest.mark.parametrize(("prediction", "production"), [
    ("0", 0), ("0.01", 2), ("4", 5), ("10", 11), ("10.01", 12), ("20", 22), ("20.1", 23),
])
def test_production_uses_fixed_buffer_and_ceiling(prediction, production):
    assert production_for(Decimal(prediction)) == production


@pytest.mark.parametrize("prediction", ["-0.1", "Infinity", "NaN"])
def test_invalid_predictions_are_rejected(prediction):
    with pytest.raises(ValueError, match="nonnegatif"):
        production_for(Decimal(prediction))


@pytest.fixture
def forecasts():
    days = (HOLDOUT_END - HOLDOUT_START).days + 1
    return [
        [menu, (HOLDOUT_START + timedelta(days=offset)).isoformat(), model, 6, prediction]
        for menu in PRODUCTS for offset in range(days)
        for model, prediction in zip(MODELS, (9, 4, 0))
    ]


def forecast_csv(rows):
    source = StringIO()
    writer = csv.writer(source)
    writer.writerow(("menu_id", "date", "model", "actual", "prediction"))
    writer.writerows(rows)
    source.seek(0)
    return source


def test_simulation_balances_both_quantities_for_every_policy(forecasts):
    result = simulate_rows(forecast_csv(forecasts))
    assert len(result) == 1176
    for row in result:
        assert row.production == row.simulated_sold + row.simulated_surplus
        assert row.demand_proxy == row.simulated_sold + row.simulated_shortage
    report = summarize(result)
    moving = report["moving_average_14_buffer"]["overall"]
    assert moving["simulated_surplus"] == 392 * 4
    assert moving["surplus_rate"] == 0.4
    assert moving["surplus_frequency"] == 1
    median = report["median_buffer"]["per_menu"]["STEAK"]
    assert median["simulated_shortage"] == 56
    assert median["shortage_rate"] == pytest.approx(1 / 6)
    assert median["demand_fulfillment_rate"] == pytest.approx(5 / 6)
    assert median["shortage_frequency"] == 1
    assert report["ridge_buffer"]["overall"]["surplus_rate"] is None


@pytest.mark.parametrize("defect", ["missing", "duplicate", "inconsistent_actual", "missing_prediction"])
def test_unmatched_policies_are_rejected(forecasts, defect):
    if defect == "missing":
        forecasts.pop()
    elif defect == "duplicate":
        forecasts.append(forecasts[0])
    elif defect == "inconsistent_actual":
        forecasts[0][3] = 7
    else:
        forecasts[0][4] = ""
    with pytest.raises(ValueError):
        simulate_rows(forecast_csv(forecasts))


def test_zero_denominators_leave_rates_undefined_but_keep_observed_frequencies():
    row = SimulationRow("STEAK", "2015-09-13", "median_buffer", Decimal(0), 0, 0, 0, 0, 0)
    result = metrics([row])
    for rate in ("surplus_rate", "shortage_rate", "demand_fulfillment_rate"):
        assert result[rate] is None
    assert result["surplus_frequency"] == result["shortage_frequency"] == 0
    assert metrics([])["surplus_frequency"] is None
