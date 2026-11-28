from rest_framework.permissions import BasePermission

from .access import get_profile


class HasActiveVAANIProfile(BasePermission):
    message = "An active VAANI user profile is required."

    def has_permission(self, request, view):
        profile = get_profile(request.user)

        if profile is None:
            return False

        request.vaani_profile = profile
        return True
