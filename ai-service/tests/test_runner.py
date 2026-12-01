import io
import json
from urllib.error import HTTPError

import pytest

from replate_ai import client
from replate_ai.cli import main
from replate_ai.synthetic import generate_synthetic


@pytest.mark.parametrize('dry', [False, True])
def test_run(monkeypatch, capsys, dry):
    document = generate_synthetic(42, '2026-08-03', 112)
    document['synthetic'] = False
    requests = []

    def open_request(request, timeout):
        requests.append(request)
        result = document if request.data is None else {'saved': 3, 'rejected': []}
        return io.BytesIO(json.dumps(result).encode())

    monkeypatch.setattr(client, 'urlopen', open_request)
    monkeypatch.setenv('REPLATE_API_URL', 'http://example.test')
    monkeypatch.setenv('REPLATE_AI_API_KEY', 'secret-key')
    args = ['run', '--target-date', '2026-11-23', '--generated-at', '2026-11-22T19:00:00Z']
    assert main(args + (['--dry-run'] if dry else [])) == 0
    assert len(requests) == (1 if dry else 2)
    if not dry:
        posted = json.loads(requests[1].data)
        assert posted['synthetic'] is False
        assert posted['recommendations']
        assert all(item['targetDate'] == '2026-11-23' for item in posted['recommendations'])
    assert 'secret-key' not in str(capsys.readouterr())


def test_missing_key(monkeypatch):
    monkeypatch.delenv('REPLATE_AI_API_KEY', raising=False)
    assert main(['run', '--api-url', 'http://example.test']) == 2


@pytest.mark.parametrize('status', [401, 503])
def test_backend_errors(monkeypatch, capsys, status):
    def fail(request, timeout):
        raise HTTPError(request.full_url, status, 'error', {}, io.BytesIO(b'{"title":"Backend unavailable secret-key"}'))
    monkeypatch.setattr(client, 'urlopen', fail)
    monkeypatch.setenv('REPLATE_AI_API_KEY', 'secret-key')
    assert main(['run', '--api-url', 'http://example.test']) == 3
    output = capsys.readouterr()
    assert 'Backend unavailable' in output.err
    assert 'secret-key' not in str(output)
