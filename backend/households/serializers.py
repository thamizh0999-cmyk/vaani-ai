from rest_framework import serializers

from surveys.models import Village

from .models import FollowUp, Household


class HouseholdSerializer(serializers.ModelSerializer):
    village_name = serializers.CharField(source="village.name", read_only=True)
    pending_followups = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Household
        fields = [
            "id",
            "reference_id",
            "village",
            "village_name",
            "ward",
            "household_size",
            "is_active",
            "created_at",
            "pending_followups",
        ]
        read_only_fields = ["created_at"]


class FollowUpSerializer(serializers.ModelSerializer):
    household_ref = serializers.CharField(source="household.reference_id", read_only=True)
    village = serializers.PrimaryKeyRelatedField(queryset=Village.objects.all(), required=False)
    village_name = serializers.CharField(source="village.name", read_only=True)
    worker_name = serializers.CharField(source="worker.name", read_only=True)
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = FollowUp
        fields = [
            "id",
            "household",
            "household_ref",
            "village",
            "village_name",
            "worker",
            "worker_name",
            "category",
            "category_display",
            "description",
            "created_at",
            "due_date",
            "status",
            "status_display",
            "completed_at",
            "survey",
        ]
        read_only_fields = ["created_at", "completed_at"]
