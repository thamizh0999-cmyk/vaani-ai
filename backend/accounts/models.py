from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models


class UserProfile(models.Model):
    class Role(models.TextChoices):
        ADMIN = "admin", "Administrator"
        MEDICAL_OFFICER = "medical_officer", "Medical Officer"
        ASHA_WORKER = "asha_worker", "ASHA Worker"
        DEMO_USER = "demo_user", "Demo User"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="vaani_profile",
    )

    role = models.CharField(
        max_length=30,
        choices=Role.choices,
        default=Role.DEMO_USER,
    )

    worker = models.OneToOneField(
        "surveys.ASHAWorker",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="user_profile",
    )

    assigned_villages = models.ManyToManyField(
        "surveys.Village",
        blank=True,
        related_name="authorized_profiles",
    )

    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def clean(self):
        super().clean()

        if self.role == self.Role.ASHA_WORKER and not self.worker_id:
            raise ValidationError({
                "worker": "An ASHA Worker profile must be linked to an ASHA worker."
            })

        if self.role != self.Role.ASHA_WORKER and self.worker_id:
            raise ValidationError({
                "worker": "Only ASHA Worker profiles can be linked to an ASHA worker."
            })

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.user.username} ({self.get_role_display()})"
