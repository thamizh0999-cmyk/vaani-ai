from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register(r"households", views.HouseholdViewSet, basename="household")
router.register(r"followups", views.FollowUpViewSet, basename="followup")

urlpatterns = [
    path("", include(router.urls)),
]
