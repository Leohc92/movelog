import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import MagicMock, patch

import coros_sync


class CorosSyncTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.output = Path(self.folder.name) / "activities.json"
        self.old = [{"coros_id": "old", "start_date": "2025-01-01T00:00:00Z"}]
        self.output.write_text(json.dumps(self.old))
        self.before = self.output.read_bytes()

    def test_empty_account_does_not_erase_published_activities(self):
        responses = [
            {"data": {"accessToken": "test-token"}},
            {"data": {"dataList": []}},
        ]
        with patch.object(coros_sync, "request_json", side_effect=responses):
            with self.assertRaises(RuntimeError):
                coros_sync.sync("test", "test", self.output)
        self.assertEqual(self.output.read_bytes(), self.before)

    def test_failed_download_keeps_existing_publication(self):
        responses = [
            {"data": {"accessToken": "test-token"}},
            {"data": {"dataList": [{"labelId": "new", "sportType": 902}]}},
            {"data": {"dataList": []}},
            {"data": {}},
        ]
        with patch.object(coros_sync, "request_json", side_effect=responses):
            with self.assertRaises(RuntimeError):
                coros_sync.sync("test", "test", self.output)
        self.assertEqual(self.output.read_bytes(), self.before)

    def test_zero_distance_workout_uses_its_own_sport_type(self):
        responses = [
            {"data": {"accessToken": "test-token"}},
            {"data": {"dataList": [{"labelId": "new", "sportType": 902}]}},
            {"data": {"dataList": []}},
            {"data": {"fileUrl": "https://oss.coros.com/test.fit"}},
        ]
        activity = {
            "coros_id": "new",
            "start_date": "2026-01-01T00:00:00Z",
            "type": "StairStepper",
            "distance": 0,
        }
        response = MagicMock()
        response.__enter__.return_value.read.return_value = b"fixture"
        with patch.object(coros_sync, "request_json", side_effect=responses) as request:
            with patch.object(
                coros_sync.urllib.request, "urlopen", return_value=response
            ):
                with patch.object(
                    coros_sync, "read_activity", return_value=activity
                ) as parse:
                    coros_sync.sync("test", "test", self.output)
        self.assertIn("sportType=902", request.call_args_list[-1].args[0])
        self.assertEqual(parse.call_args.args[2], 902)
        self.assertEqual(
            json.loads(self.output.read_text()), [dict(activity, country_codes=[])]
        )

    def test_null_terminal_page_is_a_successful_end_of_pagination(self):
        old = {
            "coros_id": "old",
            "coros_fit_imported": True,
            "start_date": "2025-01-01T00:00:00Z",
        }
        self.output.write_text(json.dumps([old]))
        responses = [
            {"data": {"accessToken": "test-token"}},
            {
                "result": "0000",
                "data": {"dataList": [{"labelId": "old", "sportType": 100}]},
            },
            {"result": "0000", "data": {"dataList": None}},
        ]
        with patch.object(coros_sync, "request_json", side_effect=responses):
            coros_sync.sync("test", "test", self.output)
        self.assertEqual(
            json.loads(self.output.read_text()), [dict(old, country_codes=[])]
        )

    def test_api_error_after_a_valid_page_does_not_publish_a_partial_list(self):
        responses = [
            {"data": {"accessToken": "test-token"}},
            {
                "result": "0000",
                "data": {"dataList": [{"labelId": "new", "sportType": 100}]},
            },
            {"result": "1001", "data": None},
        ]
        with patch.object(coros_sync, "request_json", side_effect=responses):
            with self.assertRaises(coros_sync.CorosSyncError):
                coros_sync.sync("test", "test", self.output)
        self.assertEqual(self.output.read_bytes(), self.before)

    def test_already_imported_activities_do_not_download_again(self):
        old = {
            "coros_id": "old",
            "coros_fit_imported": True,
            "start_date": "2025-01-01T00:00:00Z",
        }
        self.output.write_text(json.dumps([old]))
        responses = [
            {"data": {"accessToken": "test-token"}},
            {"data": {"dataList": [{"labelId": "old", "sportType": 100}]}},
            {"data": {"dataList": []}},
        ]
        with patch.object(coros_sync, "request_json", side_effect=responses):
            with patch.object(coros_sync.urllib.request, "urlopen") as download:
                coros_sync.sync("test", "test", self.output)
        download.assert_not_called()
        self.assertEqual(
            json.loads(self.output.read_text()), [dict(old, country_codes=[])]
        )

    def test_preserves_non_coros_activities(self):
        coros_item = {
            "coros_id": "coros-1",
            "coros_fit_imported": True,
            "start_date": "2026-03-01T00:00:00Z",
            "source": "COROS",
        }
        strava_item = {
            "run_id": 17447105593,
            "start_date": "2026-02-19T06:09:51Z",
            "source": "Strava",
            "location_country": "巴塞罗那, 西班牙",
        }
        self.output.write_text(json.dumps([coros_item, strava_item]))
        responses = [
            {"data": {"accessToken": "test-token"}},
            {"data": {"dataList": [{"labelId": "coros-1", "sportType": 100}]}},
            {"data": {"dataList": []}},
        ]
        with patch.object(coros_sync, "request_json", side_effect=responses):
            coros_sync.sync("test", "test", self.output)
        result = json.loads(self.output.read_text())
        self.assertEqual(len(result), 2)
        self.assertEqual(result[0]["coros_id"], "coros-1")
        self.assertEqual(result[1]["run_id"], 17447105593)
        self.assertEqual(result[1]["source"], "Strava")
        self.assertEqual(result[1]["country_codes"], ["ES"])


if __name__ == "__main__":
    unittest.main()
