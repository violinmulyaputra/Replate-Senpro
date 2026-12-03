import json
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.error import URLError

import pytest

from replate_ai.api_client import AiApiClient, ApiError
from replate_ai.cli import main


@pytest.fixture
def api(monkeypatch):
    replies, requests = [], []

    class Handler(BaseHTTPRequestHandler):
        def handle_request(self):
            body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            requests.append((self.command, self.path, self.headers.get("x-api-key"), body))
            status, value, headers = replies.pop(0)
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            for name, header in headers.items():
                self.send_header(name, header)
            self.end_headers()
            self.wfile.write(value if isinstance(value, bytes) else json.dumps(value).encode())

        do_GET = do_POST = handle_request

        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            monkeypatch.setenv("AI_API_BASE_URL", f"http://127.0.0.1:{server.server_port}")
            monkeypatch.setenv("AI_TRAINING_API_KEY", "local-test-key")
            monkeypatch.setattr("replate_ai.api_client.time.sleep", lambda _: None)
            yield replies, requests
        finally:
            server.shutdown()
            thread.join()


def history(*, synthetic=False, with_records=True):
    return {
        "schemaVersion": "1", "synthetic": synthetic,
        "menus": [
            {"menuId": id_, "restaurantId": 7, "name": f"Menu {id_}", "normalPrice": 20000, "isActive": True}
            for id_ in (1, 2)
        ],
        "productionRecords": [
            {"productionRecordId": index, "menuId": 1, "productionDate": day,
             "producedQuantity": 35, "soldQuantity": 25, "surplusQuantity": 10, "recordedAt": day + "T16:00:00Z"}
            for index, day in enumerate(("2026-11-02", "2026-11-09", "2026-11-16"), 1)
        ] if with_records else [],
    }


ARGS = ["run-api", "--restaurant-id", "7", "--from", "2026-11-01", "--to", "2026-11-22",
        "--target-date", "2026-11-23", "--generated-at", "2026-11-22T19:00:00.123987Z"]


def test_cli_retries_identical_payload_and_preserves_precision(api, capsys):
    replies, requests = api
    replies += [(200, history(), {}), (503, {"ignored": "local-test-key"}, {}), (200, {"saved": 1, "skipped": 1}, {})]
    assert main([*ARGS, "--synthetic"]) == 0
    assert requests[0][:3] == ("GET", "/api/ai/training-data?restaurantId=7&from=2026-11-01&to=2026-11-22", "local-test-key")
    assert requests[1] == requests[2]
    assert requests[1][:3] == ("POST", "/api/ai/recommendations", "local-test-key")
    payload = json.loads(requests[1][3])
    assert payload["synthetic"] is True
    assert payload["generatedAt"] == payload["recommendations"][0]["generatedAt"] == "2026-11-22T19:00:00.123+00:00"
    assert payload["recommendations"][0]["recommendedQuantity"] == 28
    assert payload["skipped"][0]["code"] == "INSUFFICIENT_DATA"
    assert "1 menu dilewati" in capsys.readouterr().out


def test_cli_submits_skipped_only_with_source_synthetic_marker(api):
    replies, requests = api
    replies += [(200, history(synthetic=True, with_records=False), {}), (200, {"saved": 0, "skipped": 2}, {})]
    assert main(ARGS) == 0
    payload = json.loads(requests[1][3])
    assert payload["synthetic"] is True
    assert payload["recommendations"] == []
    assert len(payload["skipped"]) == 2


@pytest.mark.parametrize(("replies_data", "message", "attempts"), [
    ([(401, {"secret": "local-test-key"}, {})], "autentikasi", 1),
    ([(200, b"not JSON", {})], "JSON tidak valid", 1),
    ([(200, {"schemaVersion": "2"}, {})], "metadata", 1),
    ([(302, {}, {"Location": "/do-not-follow"})], "HTTP 302", 1),
    ([(200, history(), {}), (400, {}, {})], "Simpan rekomendasi: API mengembalikan HTTP 400", 2),
    ([(200, history(), {}), (200, {"saved": 0, "skipped": 1}, {})], "konfirmasi", 2),
    ([(200, history(), {}), (503, {}, {}), (503, {}, {})], "Simpan rekomendasi: API mengembalikan HTTP 503", 3),
])
def test_cli_reports_api_errors_without_leaking_credentials(api, capsys, replies_data, message, attempts):
    replies, requests = api
    replies.extend(replies_data)
    assert main(ARGS) == 2
    result = capsys.readouterr()
    assert message in result.err
    assert "local-test-key" not in result.err
    assert len(requests) == attempts


@pytest.mark.parametrize(("reason", "message"), [
    (TimeoutError("local-test-key"), "waktu koneksi"),
    (ConnectionRefusedError("local-test-key"), "koneksi API gagal"),
])
def test_transport_failure_is_sanitized(monkeypatch, reason, message):
    client = AiApiClient("http://localhost:5000", "local-test-key")

    def fail(*args, **kwargs):
        raise URLError(reason)

    monkeypatch.setattr(client._opener, "open", fail)
    with pytest.raises(ApiError, match=message) as error:
        client.training_data(7, date(2026, 11, 1), date(2026, 11, 22))
    assert "local-test-key" not in str(error.value)
