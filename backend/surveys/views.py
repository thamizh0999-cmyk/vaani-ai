from django.db.models import Sum
from rest_framework import status, viewsets
from rest_framework.decorators import api_view
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.access import (
    scope_surveys,
    scope_villages,
    scope_workers,
)
from accounts.models import UserProfile

from .models import ASHAWorker, SurveyEntry, Village
from .serializers import ASHAWorkerSerializer, SurveyEntrySerializer, VillageSerializer


class VillageViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = VillageSerializer

    def get_queryset(self):
        return scope_villages(
            self.request.vaani_profile,
            Village.objects.all(),
        )


class ASHAWorkerViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ASHAWorkerSerializer

    def get_queryset(self):
        return scope_workers(
            self.request.vaani_profile,
            ASHAWorker.objects.select_related("assigned_village").all(),
        )


class SurveyEntryViewSet(viewsets.ModelViewSet):
    serializer_class = SurveyEntrySerializer

    def get_queryset(self):
        qs = scope_surveys(
            self.request.vaani_profile,
            SurveyEntry.objects.select_related("worker", "village").all(),
        )

        village = self.request.query_params.get("village")
        worker = self.request.query_params.get("worker")

        if village:
            qs = qs.filter(village_id=village)
        if worker:
            qs = qs.filter(worker_id=worker)

        return qs

    def _save_entry(self, serializer):
        profile = self.request.vaani_profile
        worker = serializer.validated_data.get(
            "worker",
            serializer.instance.worker if serializer.instance else None,
        )
        village = serializer.validated_data.get(
            "village",
            serializer.instance.village if serializer.instance else None,
        )

        if profile.role == UserProfile.Role.ASHA_WORKER:
            if not profile.worker_id or not profile.worker.assigned_village_id:
                raise ValidationError("ASHA Worker account has no assigned village.")

            serializer.save(
                worker=profile.worker,
                village=profile.worker.assigned_village,
                is_demo=False,
            )
            return

        if worker is None or village is None:
            raise ValidationError("Worker and village are required.")

        if worker.assigned_village_id != village.id:
            raise ValidationError(
                "The selected worker does not belong to the selected village."
            )

        if profile.role == UserProfile.Role.MEDICAL_OFFICER:
            if not profile.assigned_villages.filter(id=village.id).exists():
                raise ValidationError("You are not assigned to this village.")
            if worker.is_demo or village.is_demo:
                raise ValidationError("Real accounts cannot create demo surveys.")
            serializer.save(is_demo=False)
            return

        if profile.role == UserProfile.Role.DEMO_USER:
            if not worker.is_demo or not village.is_demo:
                raise ValidationError("Demo accounts can only use demo records.")
            serializer.save(is_demo=True)
            return

        if profile.role == UserProfile.Role.ADMIN:
            serializer.save(is_demo=False)
            return

        raise ValidationError("Your role cannot create survey entries.")

    def perform_create(self, serializer):
        self._save_entry(serializer)

    def perform_update(self, serializer):
        self._save_entry(serializer)


AGG_FIELDS = [
    "households_visited",
    "population_covered",
    "pregnant_women",
    "children_below_five",
    "immunization_followups",
    "hypertension_screened",
    "diabetes_screened",
    "referrals",
]


class DashboardView(APIView):
    """Aggregate community-health statistics for authorised records."""

    def get(self, request):
        profile = request.vaani_profile

        entries = scope_surveys(profile, SurveyEntry.objects.all())
        visible_villages = scope_villages(profile, Village.objects.all())

        totals = entries.aggregate(**{f: Sum(f) for f in AGG_FIELDS})
        totals = {k: (v or 0) for k, v in totals.items()}
        totals["total_surveys"] = entries.count()

        villages = []
        for village in visible_villages:
            village_entries = entries.filter(village=village)
            v_totals = village_entries.aggregate(
                **{f: Sum(f) for f in AGG_FIELDS}
            )
            v_totals = {k: (v or 0) for k, v in v_totals.items()}
            v_totals["village_id"] = village.id
            v_totals["village_name"] = village.name
            v_totals["survey_count"] = village_entries.count()
            villages.append(v_totals)

        recent = SurveyEntrySerializer(
            entries.select_related("worker", "village").order_by(
                "-survey_date", "-created_at"
            )[:10],
            many=True,
        ).data

        return Response({
            "totals": totals,
            "by_village": villages,
            "recent_entries": recent,
        })


@api_view(["GET"])
def api_root(request):
    return Response({
        "villages": "/api/villages/",
        "workers": "/api/workers/",
        "dashboard": "/api/dashboard/",
        "surveys": "/api/surveys/",
    })
