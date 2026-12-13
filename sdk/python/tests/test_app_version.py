"""应用标识里的版本随事件上报，供后台「按版本对比」。"""

from __future__ import annotations

import json
import unittest
from typing import Any, Dict, List, Optional

import httpx

from verhub_sdk import AsyncVerhubClient, VerhubClient
from verhub_sdk._http import app_version_of

BASE_URL = "https://example.com/api/v1"


class AppVersionTests(unittest.TestCase):
    def _bodies(self, app_identifier: Optional[str]) -> List[Dict[str, Any]]:
        bodies: List[Dict[str, Any]] = []

        def handler(request: httpx.Request) -> httpx.Response:
            bodies.append(json.loads(request.content))
            return httpx.Response(200, json={})

        with httpx.Client(transport=httpx.MockTransport(handler)) as http_client:
            client = VerhubClient(
                BASE_URL,
                "verhub",
                app_identifier=app_identifier,
                http_client=http_client,
                analytics={"persistence": "none"},
            )
            client.public.track("app_opened")
            client.public.flush()
            client.public.ingest_events(distinct_id="d", events=[])
            client.public.ingest_events(distinct_id="d", events=[], app_version="3.2.0")
        return bodies

    def test_sent_from_the_identifier_unless_given(self) -> None:
        self.assertEqual(
            [body.get("app_version") for body in self._bodies("MyApp/v4.0.0-beta.1")],
            ["4.0.0-beta.1", "4.0.0-beta.1", "3.2.0"],
        )

    def test_omitted_without_a_version(self) -> None:
        tracked, ingested, _ = self._bodies("MyApp")
        self.assertNotIn("app_version", tracked)
        self.assertNotIn("app_version", ingested)

    def test_parsing(self) -> None:
        self.assertEqual(app_version_of(" My App/1.2 (x64) "), "1.2")
        for identifier in (None, "", "MyApp", "MyApp/", "/1.2", "MyApp/版本"):
            self.assertIsNone(app_version_of(identifier), identifier)


class AsyncAppVersionTests(unittest.IsolatedAsyncioTestCase):
    async def test_tracked_events_carry_the_version(self) -> None:
        bodies: List[Dict[str, Any]] = []

        def handler(request: httpx.Request) -> httpx.Response:
            bodies.append(json.loads(request.content))
            return httpx.Response(200, json={})

        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http_client:
            client = AsyncVerhubClient(
                BASE_URL,
                "verhub",
                app_identifier="MyApp/1.2",
                http_client=http_client,
                analytics={"persistence": "none"},
            )
            await client.public.track("app_opened")
            await client.public.flush()
        self.assertEqual([body["app_version"] for body in bodies], ["1.2"])


if __name__ == "__main__":
    unittest.main()
