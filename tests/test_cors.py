import pytest
from fastapi.testclient import TestClient
from backend.api.app import app

client = TestClient(app)

def test_cors_allowed_origin():
    # The default allowed origin includes http://localhost:3000
    headers = {
        "Origin": "http://localhost:3000",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "X-Requested-With",
    }
    response = client.options("/api/health", headers=headers)
    assert response.status_code == 200
    # Should echo back the allowed origin
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"
    # Should allow credentials
    assert response.headers.get("access-control-allow-credentials") == "true"

def test_cors_disallowed_origin():
    headers = {
        "Origin": "http://evil.com",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "X-Requested-With",
    }
    response = client.options("/api/health", headers=headers)
    assert response.status_code == 400
    # Or at least, the origin is not returned in the access-control-allow-origin header
    assert response.headers.get("access-control-allow-origin") is None
