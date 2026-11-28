from django.db.models import Sum
from rest_framework import status, viewsets
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ASHAWorker, SurveyEntry, Village
from .serializers import ASHAWorkerSerializer, SurveyEntrySerializer, VillageSerializer


class VillageViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Village.objects.all()
    serializer_class = VillageSerializer


class ASHAWorkerViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = ASHAWorker.objects.all()
    serializer_class = ASHAWorkerSerializer


class SurveyEntryViewSet(viewsets.ModelViewSet):
    queryset = SurveyEntry.objects.select_related("worker", "village").all()
    serializer_class = SurveyEntrySerializer

    def get_queryset(self):
        qs = super().get_queryset()
        village = self.request.query_params.get("village")
        worker = self.request.query_params.get("worker")
        if village:
            qs = qs.filter(village_id=village)
        if worker:
            qs = qs.filter(worker_id=worker)
        return qs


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
    """Aggregate community-health statistics across all survey entries."""

    def get(self, request):
        entries = SurveyEntry.objects.all()
        totals = entries.aggregate(**{f: Sum(f) for f in AGG_FIELDS})
        # Normalize None -> 0
        totals = {k: (v or 0) for k, v in totals.items()}
        totals["total_surveys"] = entries.count()

        villages = []
        for village in Village.objects.all():
            v_totals = entries.filter(village=village).aggregate(
                **{f: Sum(f) for f in AGG_FIELDS}
            )
            v_totals = {k: (v or 0) for k, v in v_totals.items()}
            v_totals["village_id"] = village.id
            v_totals["village_name"] = village.name
            v_totals["survey_count"] = entries.filter(village=village).count()
            villages.append(v_totals)

        recent = SurveyEntrySerializer(
            entries.order_by("-survey_date", "-created_at")[:10], many=True
        ).data

        return Response(
            {
                "totals": totals,
                "by_village": villages,
                "recent_entries": recent,
            }
        )


@api_view(["GET"])
def api_root(request):
    return Response(
        {
            "villages": "/api/villages/",
            "workers": "/api/workers/",
            "dashboard": "/api/dashboard/",
            "surveys": "/api/surveys/",
        }
    )
