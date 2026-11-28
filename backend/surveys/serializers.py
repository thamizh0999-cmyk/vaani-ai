from rest_framework import serializers

from .models import ASHAWorker, SurveyEntry, Village


class VillageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Village
        fields = ["id", "name", "district", "state", "health_centre"]


class ASHAWorkerSerializer(serializers.ModelSerializer):
    assigned_village = VillageSerializer(read_only=True)
    assigned_village_id = serializers.PrimaryKeyRelatedField(
        queryset=Village.objects.all(), source="assigned_village", write_only=True
    )

    class Meta:
        model = ASHAWorker
        fields = ["id", "name", "worker_id", "assigned_village", "assigned_village_id"]


class SurveyEntrySerializer(serializers.ModelSerializer):
    worker_name = serializers.CharField(source="worker.name", read_only=True)
    village_name = serializers.CharField(source="village.name", read_only=True)

    class Meta:
        model = SurveyEntry
        fields = [
            "id",
            "worker",
            "worker_name",
            "village",
            "village_name",
            "survey_date",
            "households_visited",
            "population_covered",
            "pregnant_women",
            "children_below_five",
            "immunization_followups",
            "hypertension_screened",
            "diabetes_screened",
            "referrals",
            "created_at",
        ]
        read_only_fields = ["created_at"]

    def validate(self, attrs):
        count_fields = [
            "households_visited",
            "population_covered",
            "pregnant_women",
            "children_below_five",
            "immunization_followups",
            "hypertension_screened",
            "diabetes_screened",
            "referrals",
        ]
        for field in count_fields:
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError(
                    {field: "Count cannot be negative."}
                )
        return attrs
