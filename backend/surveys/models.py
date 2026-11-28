from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone


class Village(models.Model):
    name = models.CharField(max_length=200, unique=True)
    district = models.CharField(max_length=200)
    state = models.CharField(max_length=200, default="Tamil Nadu")
    health_centre = models.CharField(max_length=200, blank=True, default="")
    is_demo = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class ASHAWorker(models.Model):
    name = models.CharField(max_length=200)
    worker_id = models.CharField(max_length=50, unique=True)
    assigned_village = models.ForeignKey(
        Village, on_delete=models.SET_NULL, null=True, blank=True, related_name="workers"
    )
    is_demo = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.worker_id})"


class SurveyEntry(models.Model):
    """A single community health survey record submitted by an ASHA worker."""

    worker = models.ForeignKey(
        ASHAWorker, on_delete=models.CASCADE, related_name="surveys"
    )
    village = models.ForeignKey(
        Village, on_delete=models.CASCADE, related_name="surveys"
    )
    survey_date = models.DateField(default=timezone.localdate)

    # Nullable: null = "not reported" (missing), 0 = "explicitly reported zero".
    # Never silently convert null to zero.
    households_visited = models.PositiveIntegerField(null=True, blank=True, default=None)
    population_covered = models.PositiveIntegerField(null=True, blank=True, default=None)
    pregnant_women = models.PositiveIntegerField(null=True, blank=True, default=None)
    children_below_five = models.PositiveIntegerField(null=True, blank=True, default=None)
    immunization_followups = models.PositiveIntegerField(null=True, blank=True, default=None)
    hypertension_screened = models.PositiveIntegerField(null=True, blank=True, default=None)
    diabetes_screened = models.PositiveIntegerField(null=True, blank=True, default=None)
    referrals = models.PositiveIntegerField(null=True, blank=True, default=None)

    created_at = models.DateTimeField(auto_now_add=True)
    is_demo = models.BooleanField(default=True)

    class Meta:
        ordering = ["-survey_date", "-created_at"]

    def __str__(self):
        return f"{self.worker} — {self.village} ({self.survey_date})"

    def clean(self):
        # Ensure no negative counts slip through programmatic saves.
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
            value = getattr(self, field, 0)
            if value is not None and value < 0:
                raise ValidationError({field: "Count cannot be negative."})

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)
