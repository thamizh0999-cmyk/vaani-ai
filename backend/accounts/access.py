from .models import UserProfile


def get_profile(user):
    if not user or not user.is_authenticated:
        return None

    try:
        profile = UserProfile.objects.select_related(
            "worker",
            "worker__assigned_village",
        ).get(user=user)
    except UserProfile.DoesNotExist:
        return None

    if not profile.is_active:
        return None

    return profile


def allowed_village_ids(profile):
    if profile.role == UserProfile.Role.ADMIN:
        return None

    if profile.role == UserProfile.Role.MEDICAL_OFFICER:
        return profile.assigned_villages.values_list("id", flat=True)

    if profile.role == UserProfile.Role.ASHA_WORKER:
        if profile.worker and profile.worker.assigned_village_id:
            return [profile.worker.assigned_village_id]
        return []

    if profile.role == UserProfile.Role.DEMO_USER:
        return None

    return []


def scope_villages(profile, queryset):
    if profile is None:
        return queryset.none()

    if profile.role == UserProfile.Role.ADMIN:
        return queryset

    if profile.role == UserProfile.Role.DEMO_USER:
        return queryset.filter(is_demo=True)

    village_ids = allowed_village_ids(profile)
    return queryset.filter(is_demo=False, id__in=village_ids)


def scope_workers(profile, queryset):
    if profile is None:
        return queryset.none()

    if profile.role == UserProfile.Role.ADMIN:
        return queryset

    if profile.role == UserProfile.Role.DEMO_USER:
        return queryset.filter(is_demo=True)

    if profile.role == UserProfile.Role.ASHA_WORKER:
        if profile.worker_id:
            return queryset.filter(
                is_demo=False,
                id=profile.worker_id,
            )
        return queryset.none()

    village_ids = allowed_village_ids(profile)
    return queryset.filter(
        is_demo=False,
        assigned_village_id__in=village_ids,
    )


def scope_surveys(profile, queryset):
    if profile is None:
        return queryset.none()

    if profile.role == UserProfile.Role.ADMIN:
        return queryset

    if profile.role == UserProfile.Role.DEMO_USER:
        return queryset.filter(is_demo=True)

    if profile.role == UserProfile.Role.ASHA_WORKER:
        if profile.worker_id:
            return queryset.filter(
                is_demo=False,
                worker_id=profile.worker_id,
            )
        return queryset.none()

    village_ids = allowed_village_ids(profile)
    return queryset.filter(
        is_demo=False,
        village_id__in=village_ids,
    )


def scope_village_records(profile, queryset):
    """Scope Household and FollowUp records through their village relation."""
    if profile is None:
        return queryset.none()

    if profile.role == UserProfile.Role.ADMIN:
        return queryset

    if profile.role == UserProfile.Role.DEMO_USER:
        return queryset.filter(is_demo=True)

    village_ids = allowed_village_ids(profile)
    return queryset.filter(
        is_demo=False,
        village_id__in=village_ids,
    )
