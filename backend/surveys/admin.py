from django.contrib import admin

from .models import ASHAWorker, SurveyEntry, Village


@admin.register(Village)
class VillageAdmin(admin.ModelAdmin):
    list_display = ("name", "district", "state")
    search_fields = ("name", "district")


@admin.register(ASHAWorker)
class ASHAWorkerAdmin(admin.ModelAdmin):
    list_display = ("name", "worker_id", "assigned_village")
    search_fields = ("name", "worker_id")
    list_filter = ("assigned_village",)


@admin.register(SurveyEntry)
class SurveyEntryAdmin(admin.ModelAdmin):
    list_display = (
        "worker",
        "village",
        "survey_date",
        "households_visited",
        "population_covered",
        "pregnant_women",
        "children_below_five",
        "referrals",
        "created_at",
    )
    list_filter = ("survey_date", "village", "worker")
    search_fields = ("worker__name", "village__name")
    date_hierarchy = "survey_date"
