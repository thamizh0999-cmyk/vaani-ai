from django.contrib import admin

from .models import UserProfile


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = (
        "user",
        "role",
        "worker",
        "is_active",
        "created_at",
    )
    list_filter = ("role", "is_active")
    search_fields = (
        "user__username",
        "user__first_name",
        "user__last_name",
        "worker__name",
        "worker__worker_id",
    )
    filter_horizontal = ("assigned_villages",)
    autocomplete_fields = ("user", "worker")
