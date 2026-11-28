from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("surveys.urls")),
    path("api/", include("households.urls")),
    path("api/reports/", include("reports.urls")),
]
