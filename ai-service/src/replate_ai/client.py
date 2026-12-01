import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


class BackendError(Exception):
    pass


def _request(api_url, api_key, path, timeout, document=None):
    data = None if document is None else json.dumps(document, allow_nan=False).encode()
    request = Request(api_url.rstrip('/') + path, data=data, headers={
        'x-api-key': api_key, 'Content-Type': 'application/json',
    })
    try:
        with urlopen(request, timeout=timeout) as response:
            return json.load(response)
    except HTTPError as exc:
        try:
            title = json.load(exc).get('title', 'Backend error')
        except (ValueError, AttributeError):
            title = 'Backend error'
        raise BackendError(f'HTTP {exc.code}: {str(title).replace(api_key, "[redacted]")}') from None
    except (URLError, OSError, ValueError) as exc:
        raise BackendError(f'Backend request failed: {str(exc).replace(api_key, "[redacted]")}') from None


def fetch_training_data(api_url, api_key, timeout=30):
    return _request(api_url, api_key, '/api/ai/training-data', timeout)


def post_recommendations(api_url, api_key, document, timeout=30):
    return _request(api_url, api_key, '/api/ai/recommendations', timeout, document)
