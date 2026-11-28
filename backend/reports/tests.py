from accounts.models import UserProfile
from django.contrib.auth import get_user_model
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from surveys.models import ASHAWorker, SurveyEntry, Village


class ReportSummaryTests(TestCase):
    def setUp(self):
        self.today = timezone.localdate()
        self.v1 = Village.objects.create(name="V1", district="D1", health_centre="HC1")
        self.v2 = Village.objects.create(name="V2", district="D2", health_centre="HC2")
        self.w1 = ASHAWorker.objects.create(
            name="Worker One", worker_id="W1", assigned_village=self.v1
        )
        self.w2 = ASHAWorker.objects.create(
            name="Worker Two", worker_id="W2", assigned_village=self.v2
        )
        self.user = get_user_model().objects.create_user(
            username="test-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.user,
            role=UserProfile.Role.ADMIN,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

        self._entry(self.w1, self.v1, 0, households_visited=10, pregnant_women=2, referrals=1)
        self._entry(self.w1, self.v1, 1, households_visited=20, pregnant_women=3)
        self._entry(self.w1, self.v1, 10, households_visited=5)
        self._entry(self.w2, self.v2, 2, households_visited=7, children_below_five=4)

    def _entry(self, worker, village, days_ago, **counts):
        return SurveyEntry.objects.create(
            worker=worker,
            village=village,
            survey_date=self.today - timedelta(days=days_ago),
            **counts,
        )

    def _summary(self, **params):
        qs = "&".join(f"{k}={v}" for k, v in params.items())
        url = f"/api/reports/summary/?{qs}" if qs else "/api/reports/summary/"
        return self.client.get(url)

    def test_weekly_aggregation(self):
        resp = self._summary(period="weekly")
        self.assertEqual(resp.status_code, 200)
        totals = resp.data["totals"]
        self.assertEqual(totals["total_surveys"], 3)  # today, -1, -2 (excludes -10)
        self.assertEqual(totals["households_visited"], 37)
        self.assertEqual(len(resp.data["daily_breakdown"]), 7)

    def test_daily_aggregation(self):
        resp = self._summary(period="daily")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["totals"]["total_surveys"], 1)
        self.assertEqual(resp.data["totals"]["households_visited"], 10)
        self.assertEqual(len(resp.data["daily_breakdown"]), 1)

    def test_monthly_aggregation(self):
        resp = self._summary(period="monthly")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["totals"]["total_surveys"], 4)
        self.assertEqual(resp.data["totals"]["households_visited"], 42)
        self.assertEqual(len(resp.data["daily_breakdown"]), 30)

    def test_explicit_date_range_boundaries(self):
        start = (self.today - timedelta(days=1)).isoformat()
        end = self.today.isoformat()
        resp = self._summary(start_date=start, end_date=end)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["totals"]["total_surveys"], 2)
        self.assertEqual(resp.data["totals"]["households_visited"], 30)

    def test_worker_filter(self):
        resp = self._summary(period="monthly", worker=self.w1.id)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["totals"]["total_surveys"], 3)
        self.assertEqual(resp.data["totals"]["households_visited"], 35)
        self.assertEqual(resp.data["worker"]["name"], "Worker One")

    def test_village_filter(self):
        resp = self._summary(period="monthly", village=self.v2.id)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["totals"]["total_surveys"], 1)
        self.assertEqual(resp.data["totals"]["households_visited"], 7)
        self.assertEqual(resp.data["village"]["health_centre"], "HC2")

    def test_null_handling_excludes_unreported(self):
        # population_covered is never reported in test data -> averages must be null,
        # not zero; completeness must count only reported (>0) entries.
        resp = self._summary(period="monthly")
        self.assertEqual(resp.data["averages"]["population_covered"], None)
        # pregnant reported in 2 entries (values 2 and 3), not all 4.
        self.assertEqual(resp.data["completeness"]["fields"]["pregnant_women"]["reported"], 2)
        self.assertEqual(resp.data["averages"]["pregnant_women"], 2.5)

    def test_empty_period(self):
        start = (self.today - timedelta(days=100)).isoformat()
        end = (self.today - timedelta(days=90)).isoformat()
        resp = self._summary(start_date=start, end_date=end)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["totals"]["total_surveys"], 0)
        self.assertEqual(resp.data["totals"]["households_visited"], 0)
        self.assertEqual(resp.data["completeness"]["reporting_rate"], 0)

    def test_explicit_zero_is_reported_not_missing(self):
        # population_covered is NULL everywhere else (missing). One entry
        # explicitly reports 0 -> it must count as reported with a zero total.
        self._entry(self.w1, self.v1, 3, population_covered=0)
        resp = self._summary(period="monthly")
        comp = resp.data["completeness"]["fields"]["population_covered"]
        self.assertEqual(comp["reported"], 1)
        self.assertEqual(resp.data["totals"]["population_covered"], 0)
        self.assertEqual(resp.data["averages"]["population_covered"], 0.0)

    def test_invalid_period_rejected(self):
        resp = self._summary(period="yearly")
        self.assertEqual(resp.status_code, 400)


class ReportDownloadTests(TestCase):
    def setUp(self):
        self.today = timezone.localdate()
        self.v1 = Village.objects.create(name="V1", district="D1", health_centre="HC1")
        self.w1 = ASHAWorker.objects.create(name="Worker One", worker_id="W1", assigned_village=self.v1)
        SurveyEntry.objects.create(
            worker=self.w1,
            village=self.v1,
            survey_date=self.today,
            households_visited=10,
            pregnant_women=2,
        )
        self.user = get_user_model().objects.create_user(
            username="test-admin",
            password="test-password",
        )
        UserProfile.objects.create(
            user=self.user,
            role=UserProfile.Role.ADMIN,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_download_returns_pdf(self):
        resp = self.client.get("/api/reports/download/?period=weekly")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp["Content-Type"], "application/pdf")
        self.assertIn("attachment", resp["Content-Disposition"])
        self.assertTrue(resp.content.startswith(b"%PDF"))
        self.assertGreater(len(resp.content), 1000)

    def test_download_empty_period_still_returns_pdf(self):
        start = (self.today - timedelta(days=50)).isoformat()
        end = (self.today - timedelta(days=40)).isoformat()
        resp = self.client.get(f"/api/reports/download/?start_date={start}&end_date={end}")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.content.startswith(b"%PDF"))

    def test_pdf_with_tamil_content(self):
        v = Village.objects.create(
            name="மேலூர்", district="மதுரை", health_centre="மேலூர் ஆரம்ப சுகாதார நிலையம்"
        )
        w = ASHAWorker.objects.create(
            name="லட்சுமி", worker_id="TA-1", assigned_village=v
        )
        SurveyEntry.objects.create(
            worker=w, village=v, survey_date=self.today, households_visited=20, pregnant_women=3
        )
        resp = self.client.get(f"/api/reports/download/?period=weekly&village={v.id}")
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.content.startswith(b"%PDF"))
        from reports.pdf import BASE_FONT

        if BASE_FONT == "NotoSansTamil":
            self.assertIn(b"NotoSansTamil", resp.content)
