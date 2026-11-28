from accounts.models import UserProfile
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from .models import ASHAWorker, SurveyEntry, Village


class SurveyEntryModelTests(TestCase):
    def setUp(self):
        self.village = Village.objects.create(
            name="Test Village", district="Test District", state="Tamil Nadu"
        )
        self.worker = ASHAWorker.objects.create(
            name="Test ASHA", worker_id="ASHA-001", assigned_village=self.village
        )

    def test_create_survey_entry(self):
        entry = SurveyEntry.objects.create(
            worker=self.worker,
            village=self.village,
            households_visited=10,
            population_covered=45,
            pregnant_women=3,
        )
        self.assertEqual(entry.households_visited, 10)
        self.assertEqual(entry.pregnant_women, 3)
        self.assertIsNone(entry.children_below_five)

    def test_explicit_zero_vs_missing(self):
        # An explicitly reported zero is stored as 0; an omitted field is NULL.
        entry = SurveyEntry.objects.create(
            worker=self.worker,
            village=self.village,
            households_visited=0,
            pregnant_women=3,
        )
        self.assertEqual(entry.households_visited, 0)
        self.assertIsNone(entry.children_below_five)

    def test_negative_count_rejected(self):
        entry = SurveyEntry(
            worker=self.worker,
            village=self.village,
            households_visited=-1,
        )
        with self.assertRaises(ValidationError):
            entry.save()

    def test_village_unique(self):
        with self.assertRaises(Exception):
            Village.objects.create(name="Test Village", district="Other")


class SurveyAPITests(TestCase):
    def setUp(self):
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
        self.village = Village.objects.create(
            name="API Village", district="API District", state="Tamil Nadu"
        )
        self.worker = ASHAWorker.objects.create(
            name="API ASHA", worker_id="ASHA-API", assigned_village=self.village
        )

    def test_list_villages(self):
        resp = self.client.get("/api/villages/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["count"], 1)

    def test_create_survey(self):
        payload = {
            "worker": self.worker.id,
            "village": self.village.id,
            "survey_date": "2026-11-28",
            "households_visited": 12,
            "population_covered": 50,
            "pregnant_women": 2,
            "children_below_five": 8,
            "immunization_followups": 4,
            "hypertension_screened": 20,
            "diabetes_screened": 6,
            "referrals": 1,
        }
        resp = self.client.post("/api/surveys/", payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED, resp.data)
        self.assertEqual(resp.data["households_visited"], 12)
        self.assertEqual(resp.data["village_name"], "API Village")

    def test_create_survey_negative_rejected(self):
        payload = {
            "worker": self.worker.id,
            "village": self.village.id,
            "households_visited": -5,
        }
        resp = self.client.post("/api/surveys/", payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_dashboard_aggregates(self):
        SurveyEntry.objects.create(
            worker=self.worker,
            village=self.village,
            households_visited=10,
            population_covered=40,
            pregnant_women=1,
        )
        SurveyEntry.objects.create(
            worker=self.worker,
            village=self.village,
            households_visited=5,
            population_covered=20,
            pregnant_women=2,
        )
        resp = self.client.get("/api/dashboard/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["totals"]["households_visited"], 15)
        self.assertEqual(resp.data["totals"]["population_covered"], 60)
        self.assertEqual(resp.data["totals"]["pregnant_women"], 3)
        self.assertEqual(resp.data["totals"]["total_surveys"], 2)
