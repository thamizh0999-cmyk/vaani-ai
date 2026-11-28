from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.access import (
    scope_surveys,
    scope_villages,
    scope_workers,
    scope_village_records,
)
from surveys.models import ASHAWorker, SurveyEntry, Village
from households.models import FollowUp

from .pdf import generate_report_pdf
from .service import PERIODS, build_followup_stats, build_summary, resolve_range


def _resolve_report(request):
    params = request.query_params
    profile = request.vaani_profile

    period = (params.get("period") or "weekly").lower()
    if period not in PERIODS:
        return Response({"detail": "Invalid period."}, status=400), None

    try:
        start, end = resolve_range(
            period, params.get("start_date"), params.get("end_date")
        )
    except ValueError:
        return Response({"detail": "Invalid date."}, status=400), None

    if start > end:
        return Response({"detail": "Invalid date range."}, status=400), None

    entries = scope_surveys(
        profile,
        SurveyEntry.objects.select_related("worker", "village").filter(
            survey_date__gte=start,
            survey_date__lte=end,
        ),
    )

    worker = None
    if params.get("worker"):
        try:
            worker = scope_workers(
                profile, ASHAWorker.objects.all()
            ).get(pk=params["worker"])
        except (ASHAWorker.DoesNotExist, ValueError):
            return Response({"detail": "Worker not found."}, status=404), None
        entries = entries.filter(worker=worker)

    village = None
    if params.get("village"):
        try:
            village = scope_villages(
                profile, Village.objects.all()
            ).get(pk=params["village"])
        except (Village.DoesNotExist, ValueError):
            return Response({"detail": "Village not found."}, status=404), None
        entries = entries.filter(village=village)

    if worker and village and worker.assigned_village_id != village.id:
        return Response({"detail": "Worker does not belong to this village."}, status=400), None

    followups = scope_village_records(
        profile, FollowUp.objects.all()
    )
    if worker:
        followups = followups.filter(worker=worker)
    if village:
        followups = followups.filter(village=village)

    return None, {
        "period": period,
        "start": start,
        "end": end,
        "worker": worker,
        "village": village,
        "entries": entries,
        "followups": followups,
    }


class ReportSummaryView(APIView):
    def get(self, request):
        error, ctx = _resolve_report(request)
        if error:
            return error

        summary = build_summary(ctx["entries"], ctx["start"], ctx["end"])
        summary["period"] = ctx["period"]
        summary["followups"] = build_followup_stats(
            village=ctx["village"],
            worker=ctx["worker"],
            start=ctx["start"],
            end=ctx["end"],
            queryset=ctx["followups"],
        )
        summary["worker"] = (
            {"id": ctx["worker"].id, "name": ctx["worker"].name}
            if ctx["worker"] else None
        )
        summary["village"] = (
            {
                "id": ctx["village"].id,
                "name": ctx["village"].name,
                "health_centre": ctx["village"].health_centre,
            }
            if ctx["village"] else None
        )
        return Response(summary)


class ReportDownloadView(APIView):
    def get(self, request):
        error, ctx = _resolve_report(request)
        if error:
            return error

        summary = build_summary(ctx["entries"], ctx["start"], ctx["end"])
        summary["period"] = ctx["period"]
        summary["followups"] = build_followup_stats(
            village=ctx["village"],
            worker=ctx["worker"],
            start=ctx["start"],
            end=ctx["end"],
            queryset=ctx["followups"],
        )

        worker_name = ctx["worker"].name if ctx["worker"] else None
        village_info = (
            {
                "name": ctx["village"].name,
                "health_centre": ctx["village"].health_centre,
            }
            if ctx["village"] else None
        )

        pdf_bytes = generate_report_pdf(
            summary,
            worker_name=worker_name,
            village=village_info,
            period=ctx["period"],
        )

        filename = f"vaani_report_{ctx['period']}_{ctx['end'].isoformat()}.pdf"
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        response["Content-Length"] = len(pdf_bytes)
        return response
