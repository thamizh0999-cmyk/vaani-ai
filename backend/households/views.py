from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from surveys.models import ASHAWorker, SurveyEntry
from surveys.serializers import SurveyEntrySerializer

from .models import FollowUp, Household
from .serializers import FollowUpSerializer, HouseholdSerializer


class HouseholdViewSet(viewsets.ModelViewSet):
    serializer_class = HouseholdSerializer

    def get_queryset(self):
        qs = Household.objects.select_related("village").annotate(
            pending_followups=Count(
                "followups", filter=Q(followups__status=FollowUp.Status.PENDING)
            )
        )
        search = self.request.query_params.get("search")
        village = self.request.query_params.get("village")
        active = self.request.query_params.get("active")
        if search:
            qs = qs.filter(
                Q(reference_id__icontains=search)
                | Q(ward__icontains=search)
                | Q(village__name__icontains=search)
            )
        if village:
            qs = qs.filter(village_id=village)
        if active in ("true", "false"):
            qs = qs.filter(is_active=(active == "true"))
        return qs.order_by("reference_id")

    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        household = self.get_object()
        household.is_active = False
        household.save()
        return Response(self.get_serializer(household).data)

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        household = self.get_object()
        followups = FollowUpSerializer(
            household.followups.select_related("worker", "village").all(), many=True
        ).data
        village_surveys = SurveyEntrySerializer(
            SurveyEntry.objects.filter(village=household.village).order_by(
                "-survey_date", "-created_at"
            )[:20],
            many=True,
        ).data
        return Response(
            {
                "household": self.get_serializer(household).data,
                "followups": followups,
                "village_surveys": village_surveys,
            }
        )


class FollowUpViewSet(viewsets.ModelViewSet):
    serializer_class = FollowUpSerializer

    def get_queryset(self):
        qs = FollowUp.objects.select_related("household", "village", "worker").all()
        params = self.request.query_params
        today = timezone.localdate()
        for key in ("status", "category"):
            if params.get(key):
                qs = qs.filter(**{key: params[key]})
        if params.get("village"):
            qs = qs.filter(village_id=params["village"])
        if params.get("household"):
            qs = qs.filter(household_id=params["household"])
        if params.get("overdue") == "true":
            qs = qs.filter(status=FollowUp.Status.PENDING, due_date__lt=today)
        if params.get("due_today") == "true":
            qs = qs.filter(status=FollowUp.Status.PENDING, due_date=today)
        if params.get("due_from"):
            qs = qs.filter(due_date__gte=params["due_from"])
        if params.get("due_to"):
            qs = qs.filter(due_date__lte=params["due_to"])
        return qs

    @action(detail=False, methods=["get"])
    def dashboard(self, request):
        today = timezone.localdate()
        base = FollowUp.objects.all()
        village = request.query_params.get("village")
        if village:
            base = base.filter(village_id=village)

        def cat_counts(qs, category):
            c = qs.filter(category=category)
            return {
                "pending": c.filter(status=FollowUp.Status.PENDING).count(),
                "completed": c.filter(status=FollowUp.Status.COMPLETED).count(),
                "overdue": c.filter(
                    status=FollowUp.Status.PENDING, due_date__lt=today
                ).count(),
                "referred": c.filter(status=FollowUp.Status.REFERRED).count(),
                "total": c.count(),
            }

        return Response(
            {
                "total_pending": base.filter(status=FollowUp.Status.PENDING).count(),
                "due_today": base.filter(
                    status=FollowUp.Status.PENDING, due_date=today
                ).count(),
                "overdue": base.filter(
                    status=FollowUp.Status.PENDING, due_date__lt=today
                ).count(),
                "completed": base.filter(status=FollowUp.Status.COMPLETED).count(),
                "referred": base.filter(status=FollowUp.Status.REFERRED).count(),
                "by_category": {
                    category: cat_counts(base, category)
                    for category, _label in FollowUp.Category.choices
                },
            }
        )

    @action(detail=False, methods=["post"])
    def complete(self, request):
        """Mark an existing pending follow-up completed, or record a new
        completed activity when none is pending. Never a silent update — the
        client must call this after explicit worker confirmation."""
        household_id = request.data.get("household")
        category = request.data.get("category")
        worker_id = request.data.get("worker")

        if not household_id or not category:
            return Response(
                {"detail": "household and category are required."}, status=400
            )
        if category not in FollowUp.Category.values:
            return Response({"detail": "Invalid category."}, status=400)
        try:
            household = Household.objects.get(pk=household_id)
        except (Household.DoesNotExist, ValueError):
            return Response({"detail": "Household not found."}, status=400)

        worker = None
        if worker_id:
            try:
                worker = ASHAWorker.objects.get(pk=worker_id)
            except (ASHAWorker.DoesNotExist, ValueError):
                return Response({"detail": "Worker not found."}, status=400)

        pending = (
            FollowUp.objects.filter(
                household=household, category=category, status=FollowUp.Status.PENDING
            )
            .order_by("-created_at")
            .first()
        )
        if pending:
            pending.status = FollowUp.Status.COMPLETED
            pending.worker = worker or pending.worker
            pending.save()
            return Response(
                {"followup": FollowUpSerializer(pending).data, "updated_existing": True}
            )

        created = FollowUp.objects.create(
            household=household,
            village=household.village,
            worker=worker,
            category=category,
            status=FollowUp.Status.COMPLETED,
            description="Completed via voice update",
        )
        return Response(
            {"followup": FollowUpSerializer(created).data, "updated_existing": False},
            status=status.HTTP_201_CREATED,
        )
