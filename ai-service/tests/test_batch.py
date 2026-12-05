import json
from datetime import date, datetime

import pytest

from replate_ai.api_client import AiApiClient, ApiError
from replate_ai.batch import history_days_from_env, run_batch
from replate_ai.contract import load_training_data


class ApiFixture:
    def __init__(self):
        self.fetched = []
        self.saved = []

    def restaurants(self):
        return [4, 2, 1, 3]

    def training_data(self, restaurant_id, start, end, *, synthetic):
        self.fetched.append((restaurant_id, start.isoformat(), end.isoformat()))
        if restaurant_id == 1:
            raise ApiError("Ambil histori: API mengembalikan HTTP 503.")
        return load_training_data({
            "synthetic": synthetic,
            "menus": [{"menuId": restaurant_id, "restaurantId": restaurant_id, "isActive": True}],
            "productionRecords": [],
        })

    def save(self, run):
        if run.skipped[0]["restaurantId"] == 3:
            raise ApiError("Simpan rekomendasi: API mengembalikan HTTP 503.")
        self.saved.append(json.loads(run.to_json()))


def test_batch_captures_wib_window_and_continues_after_get_and_post_failures(monkeypatch):
    monkeypatch.delenv("AI_BATCH_HISTORY_DAYS", raising=False)
    client = ApiFixture()
    before = run_batch(client, started_at=datetime.fromisoformat("2026-12-31T16:59:59.999999Z"))
    after = run_batch(client, started_at=datetime.fromisoformat("2026-12-31T17:00:00.123789Z"))
    assert before.target_date == "2027-01-01"
    assert before.history_to == "2026-12-30"
    assert after.target_date == "2027-01-02"
    assert after.history_to == "2026-12-31"
    assert (date.fromisoformat(after.history_to) - date.fromisoformat(after.history_from)).days == 111
    assert [id_ for id_, _, _ in client.fetched] == [1, 2, 3, 4] * 2
    assert all((start, end) == (after.history_from, after.history_to) for _, start, end in client.fetched[-4:])
    assert after.generated_at == "2026-12-31T17:00:00.123+00:00"
    assert {run["generatedAt"] for run in client.saved[-2:]} == {after.generated_at}
    assert (after.restaurants, after.succeeded, after.failed, after.recommendations, after.skipped) == (4, 2, 2, 0, 2)


def test_synthetic_batch_is_scoped_to_explicit_eligible_fixtures(monkeypatch):
    monkeypatch.setenv("AI_BATCH_HISTORY_DAYS", "1")
    client = ApiFixture()
    with pytest.raises(ValueError, match="fixture"):
        run_batch(client, synthetic=True)
    result = run_batch(client, restaurant_ids=[2, 2, 9], synthetic=True)
    assert (result.restaurants, result.succeeded, result.failed, result.synthetic) == (2, 1, 1, True)
    assert client.fetched == [(2, result.history_to, result.history_to)]
    assert client.saved[0]["synthetic"] is True


@pytest.mark.parametrize("value", ["0", "113", "secret-invalid-setting"])
def test_invalid_history_setting_is_rejected_without_echoing_value(monkeypatch, value):
    monkeypatch.setenv("AI_BATCH_HISTORY_DAYS", value)
    with pytest.raises(ValueError, match="AI_BATCH_HISTORY_DAYS") as error:
        history_days_from_env()
    assert "secret-invalid-setting" not in str(error.value)


def test_batch_rollback_uses_median(monkeypatch):
    monkeypatch.setenv("AI_PREDICTOR", "median")
    client = ApiFixture()
    run_batch(client, restaurant_ids=[2])
    assert client.saved[0]["config"]["predictor"] == "median"
    assert client.saved[0]["modelVersion"].startswith("baseline-median-v")


def test_restaurant_discovery_validates_ids(monkeypatch):
    client = AiApiClient("http://localhost:5000", "test-key")
    monkeypatch.setattr(client, "_request", lambda *_: {"restaurants": [{"restaurantId": 2}]})
    assert client.restaurants() == [2]
    monkeypatch.setattr(client, "_request", lambda *_: {"restaurants": [{"restaurantId": True}]})
    with pytest.raises(ApiError, match="kontrak"):
        client.restaurants()
    monkeypatch.setattr(client, "_request", lambda *_: {"restaurants": [{"restaurantId": 2}] * 2})
    with pytest.raises(ApiError, match="duplikat"):
        client.restaurants()


def test_azure_timer_binds_configurable_schedule_and_uses_shared_batch(monkeypatch):
    import function_app
    from azure.functions.timer import TimerRequest

    fn, = function_app.app.get_functions()
    binding, = fn.get_bindings()
    assert binding.get_dict_repr()["schedule"] == "%AI_BATCH_SCHEDULE_UTC%"
    assert binding.get_dict_repr()["useMonitor"] is True
    assert binding.get_dict_repr()["runOnStartup"] is False
    client = ApiFixture()
    monkeypatch.setattr(function_app.AiApiClient, "from_env", lambda: client)
    with pytest.raises(RuntimeError, match="2 restoran gagal"):
        fn.get_user_function()(TimerRequest(past_due=False))
    assert [id_ for id_, _, _ in client.fetched] == [1, 2, 3, 4]
