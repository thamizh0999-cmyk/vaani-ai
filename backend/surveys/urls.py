from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register(r"villages", views.VillageViewSet, basename="village")
router.register(r"workers", views.ASHAWorkerViewSet, basename="worker")
router.register(r"surveys", views.SurveyEntryViewSet, basename="survey")

urlpatterns = [
    path("dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("", views.api_root, name="api-root"),
    path("", include(router.urls)),
]
