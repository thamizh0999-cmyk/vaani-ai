from accounts.models import UserProfile
from django.contrib.auth import get_user_model
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from surveys.models import ASHAWorker, SurveyEntry, Village

from .models import FollowUp, Household


class HouseholdTests(TestCase):
    def setUp(self):
        self.village = Village.objects.create(name="V1", district="D1", is_demo=False)
        self.worker = ASHAWorker.objects.create(
            name="Worker One", worker_id="W1", assigned_village=self.village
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

    def test_create_household(self):
        resp = self.client.post(
            "/api/households/",
            {"reference_id": "HH-125", "village": self.village.id, "ward": "North"},
            format="json",
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data["reference_id"], "HH-125")
        self.assertEqual(resp.data["ward"], "North")

    def test_reference_id_unique(self):
        Household.objects.create(reference_id="HH-125", village=self.village)
        resp = self.client.post(
            "/api/households/",
            {"reference_id": "HH-125", "village": self.village.id},
            format="json",
        )
        self.assertEqual(resp.status_code, 400)

    def test_search_household(self):
        Household.objects.create(reference_id="HH-125", village=self.village, ward="North")
        Household.objects.create(reference_id="HH-200", village=self.village, ward="South")
        resp = self.client.get("/api/households/?search=125")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["count"], 1)
        self.assertEqual(resp.data["results"][0]["reference_id"], "HH-125")

    def test_deactivate_household(self):
        h = Household.objects.create(reference_id="HH-125", village=self.village)
        resp = self.client.post(f"/api/households/{h.id}/deactivate/")
        self.assertEqual(resp.status_code, 200)
        h.refresh_from_db()
        self.assertFalse(h.is_active)

    def test_household_history(self):
        h = Household.objects.create(reference_id="HH-125", village=self.village)
        FollowUp.objects.create(
            household=h,
            village=self.village,
            worker=self.worker,
            category=FollowUp.Category.IMMUNIZATION,
        )
        SurveyEntry.objects.create(
            worker=self.worker, village=self.village, households_visited=5
        )
        resp = self.client.get(f"/api/households/{h.id}/history/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["household"]["reference_id"], "HH-125")
        self.assertEqual(len(resp.data["followups"]), 1)
        self.assertEqual(len(resp.data["village_surveys"]), 1)


class FollowUpTests(TestCase):
    def setUp(self):
        self.today = timezone.localdate()
        self.village = Village.objects.create(name="V1", district="D1", is_demo=False)
        self.worker = ASHAWorker.objects.create(
            name="Worker One", worker_id="W1", assigned_village=self.village
        )
        self.household = Household.objects.create(reference_id="HH-125", village=self.village, is_demo=False)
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

    def _create(self, **kwargs):
        data = {
            "household": self.household.id,
            "village": self.village.id,
            "worker": self.worker.id,
            "category": "immunization",
        }
        data.update(kwargs)
        return self.client.post("/api/followups/", data, format="json")

    def test_create_followup_defaults_pending(self):
        resp = self._create()
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data["status"], "pending")
        self.assertEqual(resp.data["household_ref"], "HH-125")

    def test_village_auto_from_household(self):
        resp = self.client.post(
            "/api/followups/",
            {"household": self.household.id, "worker": self.worker.id, "category": "ncd"},
            format="json",
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data["village"], self.village.id)

    def test_status_update_sets_completed_at(self):
        fu = FollowUp.objects.create(
            household=self.household,
            village=self.village,
            worker=self.worker,
            category="immunization",
        )
        resp = self.client.patch(
            f"/api/followups/{fu.id}/", {"status": "completed"}, format="json"
        )
        self.assertEqual(resp.status_code, 200)
        self.assertIsNotNone(resp.data["completed_at"])

    def test_invalid_due_date_rejected(self):
        resp = self._create(due_date="not-a-date")
        self.assertEqual(resp.status_code, 400)

    def test_complete_endpoint_updates_existing_pending(self):
        FollowUp.objects.create(
            household=self.household,
            village=self.village,
            worker=self.worker,
            category="immunization",
            status=FollowUp.Status.PENDING,
        )
        resp = self.client.post(
            "/api/followups/complete/",
            {"household": self.household.id, "category": "immunization", "worker": self.worker.id},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data["updated_existing"])
        self.assertEqual(resp.data["followup"]["status"], "completed")

    def test_complete_endpoint_creates_when_none_pending(self):
        resp = self.client.post(
            "/api/followups/complete/",
            {"household": self.household.id, "category": "maternal", "worker": self.worker.id},
            format="json",
        )
        self.assertEqual(resp.status_code, 201)
        self.assertFalse(resp.data["updated_existing"])
        self.assertEqual(resp.data["followup"]["status"], "completed")

    def test_dashboard_counts(self):
        FollowUp.objects.create(
            household=self.household,
            village=self.village,
            worker=self.worker,
            category="immunization",
            status=FollowUp.Status.PENDING,
            due_date=self.today + timedelta(days=2),
        )
        FollowUp.objects.create(
            household=self.household,
            village=self.village,
            worker=self.worker,
            category="ncd",
            status=FollowUp.Status.PENDING,
            due_date=self.today - timedelta(days=1),  # overdue
        )
        FollowUp.objects.create(
            household=self.household,
            village=self.village,
            worker=self.worker,
            category="referral",
            status=FollowUp.Status.COMPLETED,
        )
        resp = self.client.get("/api/followups/dashboard/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["total_pending"], 2)
        self.assertEqual(resp.data["overdue"], 1)
        self.assertEqual(resp.data["completed"], 1)

    def test_report_summary_includes_followups(self):
        FollowUp.objects.create(
            household=self.household,
            village=self.village,
            worker=self.worker,
            category="immunization",
            status=FollowUp.Status.PENDING,
        )
        resp = self.client.get("/api/reports/summary/?period=weekly")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("followups", resp.data)
        self.assertEqual(resp.data["followups"]["pending"], 1)
