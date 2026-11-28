import json

from django.contrib.auth import authenticate, login, logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import UserProfile


@require_GET
@ensure_csrf_cookie
def csrf_token_view(request):
    return JsonResponse({
        "csrfToken": get_token(request),
    })


def user_payload(user, profile):
    villages = list(
        profile.assigned_villages.values("id", "name")
    )

    worker = None
    if profile.worker_id:
        worker = {
            "id": profile.worker.id,
            "worker_id": profile.worker.worker_id,
            "name": profile.worker.name,
            "village_id": profile.worker.assigned_village_id,
        }

    return {
        "id": user.id,
        "username": user.username,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": profile.role,
        "role_display": profile.get_role_display(),
        "worker": worker,
        "assigned_villages": villages,
    }


@require_POST
def login_view(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {"detail": "Invalid JSON request."},
            status=400,
        )

    username = data.get("username", "").strip()
    password = data.get("password", "")

    if not username or not password:
        return JsonResponse(
            {"detail": "Username and password are required."},
            status=400,
        )

    user = authenticate(
        request,
        username=username,
        password=password,
    )

    if user is None:
        return JsonResponse(
            {"detail": "Invalid username or password."},
            status=401,
        )

    try:
        profile = UserProfile.objects.select_related(
            "worker",
            "worker__assigned_village",
        ).get(user=user)
    except UserProfile.DoesNotExist:
        return JsonResponse(
            {"detail": "No VAANI user profile is assigned to this account."},
            status=403,
        )

    if not profile.is_active:
        return JsonResponse(
            {"detail": "This VAANI account is inactive."},
            status=403,
        )

    login(request, user)

    return JsonResponse({
        "authenticated": True,
        "user": user_payload(user, profile),
    })


@require_GET
def current_user_view(request):
    if not request.user.is_authenticated:
        return JsonResponse(
            {"authenticated": False},
            status=401,
        )

    try:
        profile = UserProfile.objects.select_related(
            "worker",
            "worker__assigned_village",
        ).get(user=request.user)
    except UserProfile.DoesNotExist:
        return JsonResponse(
            {"detail": "VAANI user profile not found."},
            status=403,
        )

    if not profile.is_active:
        logout(request)
        return JsonResponse(
            {"detail": "This VAANI account is inactive."},
            status=403,
        )

    return JsonResponse({
        "authenticated": True,
        "user": user_payload(request.user, profile),
    })


@require_POST
def logout_view(request):
    logout(request)
    return JsonResponse({
        "authenticated": False,
        "message": "Logged out successfully.",
    })
