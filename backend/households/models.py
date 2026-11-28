from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from surveys.models import ASHAWorker, SurveyEntry, Village


class Household(models.Model):
    """Anonymous household reference (no personal identifiers stored)."""

    reference_id = models.CharField(max_length=50, unique=True)
    village = models.ForeignKey(Village, on_delete=models.CASCADE, related_name="households")
    ward = models.CharField(max_length=200, blank=True, default="")
    household_size = models.PositiveIntegerField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    is_demo = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["reference_id"]

    def __str__(self):
        return self.reference_id

    def clean(self):
        if self.household_size is not None and self.household_size < 0:
            raise ValidationError({"household_size": "Household size cannot be negative."})


class FollowUp(models.Model):
    class Category(models.TextChoices):
        MATERNAL = "maternal", "Maternal health"
        CHILD = "child", "Child health"
        IMMUNIZATION = "immunization", "Immunization"
        NCD = "ncd", "NCD screening"
        REFERRAL = "referral", "Referral"
        OTHER = "other", "Other community health activities"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        COMPLETED = "completed", "Completed"
        REFERRED = "referred", "Referred"
        CANCELLED = "cancelled", "Cancelled"

    household = models.ForeignKey(
        Household, on_delete=models.CASCADE, related_name="followups"
    )
    village = models.ForeignKey(Village, on_delete=models.CASCADE, related_name="followups")
    worker = models.ForeignKey(
        ASHAWorker, on_delete=models.SET_NULL, null=True, blank=True, related_name="followups"
    )
    category = models.CharField(max_length=20, choices=Category.choices)
    description = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    due_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    completed_at = models.DateTimeField(null=True, blank=True)
    survey = models.ForeignKey(
        SurveyEntry, on_delete=models.SET_NULL, null=True, blank=True, related_name="followups"
    )
    is_demo = models.BooleanField(default=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.household.reference_id} — {self.get_category_display()} ({self.status})"

    def clean(self):
        # due_date is a DateField (format validated by Django). Ensure completed
        # follow-ups always carry a completion timestamp and vice-versa.
        if self.status == self.Status.COMPLETED and self.completed_at is None:
            self.completed_at = timezone.now()
        if self.status != self.Status.COMPLETED:
            self.completed_at = None

    def save(self, *args, **kwargs):
        if self.household_id and not self.village_id:
            self.village_id = self.household.village_id
        self.clean()
        super().save(*args, **kwargs)
