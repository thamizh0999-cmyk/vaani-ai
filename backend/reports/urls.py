from django.urls import path

from . import views

urlpatterns = [
    path("summary/", views.ReportSummaryView.as_view(), name="report-summary"),
    path("download/", views.ReportDownloadView.as_view(), name="report-download"),
]
