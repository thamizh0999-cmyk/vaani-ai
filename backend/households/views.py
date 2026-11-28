from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.access import scope_surveys, scope_village_records
from accounts.models import UserProfile
from surveys.models import ASHAWorker, SurveyEntry
from surveys.serializers import SurveyEntrySerializer

from .models import FollowUp, Household
from .serializers import FollowUpSerializer, HouseholdSerializer


def scoped_households(profile):
    return scope_village_records(
        profile,
        Household.objects.select_related("village").annotate(
            pending_followups=Count(
                "followups",
                filter=Q(followups__status=FollowUp.Status.PENDING),
            )
        ),
    )


def scoped_followups(profile):
    return scope_village_records(
        profile,
        FollowUp.objects.select_related("household", "village", "worker"),
    )


class HouseholdViewSet(viewsets.ModelViewSet):
    serializer_class = HouseholdSerializer

    def get_queryset(self):
        qs = scoped_households(self.request.vaani_profile)
        params = self.request.query_params

        if params.get("search"):
            search = params["search"]
            qs = qs.filter(
                Q(reference_id__icontains=search)
                | Q(ward__icontains=search)
                | Q(village__name__icontains=search)
            )

        if params.get("village"):
            qs = qs.filter(village_id=params["village"])

        if params.get("active") in ("true", "false"):
            qs = qs.filter(is_active=params["active"] == "true")

        return qs.order_by("reference_id")

    def perform_create(self, serializer):
        profile = self.request.vaani_profile
        village = serializer.validated_data["village"]

        if profile.role == UserProfile.Role.DEMO_USER:
            if not village.is_demo:
                raise ValidationError("Demo accounts can only use demo villages.")
            serializer.save(is_demo=True)
            return

        if profile.role == UserProfile.Role.ASHA_WORKER:
            raise ValidationError("ASHA accounts cannot register households directly.")

        if profile.role == UserProfile.Role.MEDICAL_OFFICER:
            if village.is_demo or not profile.assigned_villages.filter(id=village.id).exists():
                raise ValidationError("You are not assigned to this real village.")

        if profile.role == UserProfile.Role.ADMIN and village.is_demo:
            raise ValidationError("Admin real household registration requires a real village.")

        serializer.save(is_demo=False)

    def perform_update(self, serializer):
        profile = self.request.vaani_profile
        if profile.role == UserProfile.Role.ASHA_WORKER:
            raise ValidationError("ASHA accounts cannot edit household records.")
        serializer.save()

    def perform_destroy(self, instance):
        if self.request.vaani_profile.role != UserProfile.Role.ADMIN:
            raise ValidationError("Only administrators can delete households.")
        instance.delete()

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
            scoped_followups(request.vaani_profile).filter(household=household),
            many=True,
        ).data

        surveys = scope_surveys(
            request.vaani_profile,
            SurveyEntry.objects.select_related("worker", "village"),
        ).filter(village=household.village).order_by(
            "-survey_date", "-created_at"
        )[:20]

        return Response({
            "household": self.get_serializer(household).data,
            "followups": followups,
            "village_surveys": SurveyEntrySerializer(surveys, many=True).data,
        })


class FollowUpViewSet(viewsets.ModelViewSet):
    serializer_class = FollowUpSerializer

    def get_queryset(self):
        qs = scoped_followups(self.request.vaani_profile)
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
            qs = qs.filter(status="pending", due_date__lt=today)
        if params.get("due_today") == "true":
            qs = qs.filter(status="pending", due_date=today)
        if params.get("due_from"):
            qs = qs.filter(due_date__gte=params["due_from"])
        if params.get("due_to"):
            qs = qs.filter(due_date__lte=params["due_to"])

        return qs

    def perform_create(self, serializer):
        profile = self.request.vaani_profile
        household = serializer.validated_data["household"]
        village = household.village

        if profile.role == UserProfile.Role.ASHA_WORKER:
            if not profile.worker_id or profile.worker.assigned_village_id != village.id:
                raise ValidationError("Household is outside your assigned village.")
            serializer.save(
                village=village,
                worker=profile.worker,
                is_demo=False,
            )
            return

        if profile.role == UserProfile.Role.DEMO_USER:
            if not household.is_demo:
                raise ValidationError("Demo accounts can only use demo households.")
            serializer.save(village=village, is_demo=True)
            return

        if profile.role == UserProfile.Role.MEDICAL_OFFICER:
            if village.is_demo or not profile.assigned_villages.filter(id=village.id).exists():
                raise ValidationError("You are not assigned to this real village.")

        if profile.role == UserProfile.Role.ADMIN and village.is_demo:
            raise ValidationError("Admin real follow-ups require a real household.")

        serializer.save(village=village, is_demo=False)

    def perform_update(self, serializer):
        profile = self.request.vaani_profile
        household = serializer.validated_data.get(
            "household", serializer.instance.household
        )

        if profile.role == UserProfile.Role.ASHA_WORKER:
            if household.village_id != profile.worker.assigned_village_id:
                raise ValidationError("Household is outside your assigned village.")
            serializer.save(
                village=household.village,
                worker=profile.worker,
                is_demo=False,
            )
            return

        if profile.role == UserProfile.Role.DEMO_USER:
            if not household.is_demo:
                raise ValidationError("Demo accounts can only use demo households.")
            serializer.save(village=household.village, is_demo=True)
            return

        serializer.save(village=household.village)

    def perform_destroy(self, instance):
        if self.request.vaani_profile.role != UserProfile.Role.ADMIN:
            raise ValidationError("Only administrators can delete follow-ups.")
        instance.delete()

    @action(detail=False, methods=["get"])
    def dashboard(self, request):
        today = timezone.localdate()
        base = scoped_followups(request.vaani_profile)

        if request.query_params.get("village"):
            base = base.filter(village_id=request.query_params["village"])

        def cat_counts(qs, category):
            c = qs.filter(category=category)
            return {
                "pending": c.filter(status="pending").count(),
                "completed": c.filter(status="completed").count(),
                "overdue": c.filter(status="pending", due_date__lt=today).count(),
                "referred": c.filter(status="referred").count(),
                "total": c.count(),
            }

        return Response({
            "total_pending": base.filter(status="pending").count(),
            "due_today": base.filter(status="pending", due_date=today).count(),
            "overdue": base.filter(status="pending", due_date__lt=today).count(),
            "completed": base.filter(status="completed").count(),
            "referred": base.filter(status="referred").count(),
            "by_category": {
                category: cat_counts(base, category)
                for category, _label in FollowUp.Category.choices
            },
        })

    @action(detail=False, methods=["post"])
    def complete(self, request):
        profile = request.vaani_profile
        household_id = request.data.get("household")
        category = request.data.get("category")

        if not household_id or not category:
            return Response(
                {"detail": "household and category are required."},
                status=400,
            )

        if category not in FollowUp.Category.values:
            return Response({"detail": "Invalid category."}, status=400)

        try:
            household = scoped_households(profile).get(pk=household_id)
        except (Household.DoesNotExist, ValueError):
            return Response({"detail": "Household not found."}, status=404)

        worker = None
        if profile.role == UserProfile.Role.ASHA_WORKER:
            worker = profile.worker
        elif request.data.get("worker"):
            try:
                worker = ASHAWorker.objects.get(pk=request.data["worker"])
            except (ASHAWorker.DoesNotExist, ValueError):
                return Response({"detail": "Worker not found."}, status=400)

        if worker and worker.assigned_village_id != household.village_id:
            return Response({"detail": "Worker does not belong to this village."}, status=400)

        base = scoped_followups(profile)
        pending = base.filter(
            household=household,
            category=category,
            status=FollowUp.Status.PENDING,
        ).order_by("-created_at").first()

        if pending:
            pending.status = FollowUp.Status.COMPLETED
            pending.worker = worker or pending.worker
            pending.save()
            return Response({
                "followup": FollowUpSerializer(pending).data,
                "updated_existing": True,
            })

        created = FollowUp.objects.create(
            household=household,
            village=household.village,
            worker=worker,
            category=category,
            status=FollowUp.Status.COMPLETED,
            description="Completed via voice update",
            is_demo=household.is_demo,
        )

        return Response({
            "followup": FollowUpSerializer(created).data,
            "updated_existing": False,
        }, status=status.HTTP_201_CREATED)
