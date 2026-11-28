from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register(r"villages", views.VillageViewSet)
router.register(r"workers", views.ASHAWorkerViewSet)
router.register(r"surveys", views.SurveyEntryViewSet)

urlpatterns = [
    path("dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("", views.api_root, name="api-root"),
    path("", include(router.urls)),
]
