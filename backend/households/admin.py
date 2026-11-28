from django.contrib import admin

from .models import FollowUp, Household


@admin.register(Household)
class HouseholdAdmin(admin.ModelAdmin):
    list_display = ("reference_id", "village", "ward", "household_size", "is_active", "created_at")
    list_filter = ("village", "is_active")
    search_fields = ("reference_id", "ward")


@admin.register(FollowUp)
class FollowUpAdmin(admin.ModelAdmin):
    list_display = (
        "household",
        "village",
        "worker",
        "category",
        "status",
        "due_date",
        "completed_at",
    )
    list_filter = ("status", "category", "village")
    search_fields = ("household__reference_id", "description")
