from django.http import HttpResponse
from rest_framework.response import Response
from rest_framework.views import APIView

from surveys.models import ASHAWorker, SurveyEntry, Village

from .pdf import generate_report_pdf
from .service import PERIODS, build_followup_stats, build_summary, resolve_range


def _resolve_report(request):
    """Resolve report parameters from the request.

    Returns (None, context) on success, or (Response, None) on error.
    """
    params = request.query_params
    period = (params.get("period") or "weekly").lower()
    if period not in PERIODS:
        return (
            Response({"detail": "Invalid period. Use daily, weekly or monthly."}, status=400),
            None,
        )

    try:
        start, end = resolve_range(period, params.get("start_date"), params.get("end_date"))
    except ValueError:
        return Response({"detail": "Invalid date. Use YYYY-MM-DD."}, status=400), None

    if start > end:
        return Response({"detail": "start_date must be on or before end_date."}, status=400), None

    entries = SurveyEntry.objects.filter(survey_date__gte=start, survey_date__lte=end)

    worker = None
    if params.get("worker"):
        try:
            worker = ASHAWorker.objects.get(pk=params["worker"])
        except (ASHAWorker.DoesNotExist, ValueError):
            return Response({"detail": "Worker not found."}, status=400), None
        entries = entries.filter(worker=worker)

    village = None
    if params.get("village"):
        try:
            village = Village.objects.get(pk=params["village"])
        except (Village.DoesNotExist, ValueError):
            return Response({"detail": "Village not found."}, status=400), None
        entries = entries.filter(village=village)

    context = {
        "period": period,
        "start": start,
        "end": end,
        "worker": worker,
        "village": village,
        "entries": entries,
    }
    return None, context


class ReportSummaryView(APIView):
    """GET /api/reports/summary/?period=weekly&worker=&village=&start_date=&end_date="""

    def get(self, request):
        error, ctx = _resolve_report(request)
        if error:
            return error

        summary = build_summary(ctx["entries"], ctx["start"], ctx["end"])
        summary["period"] = ctx["period"]
        summary["followups"] = build_followup_stats(
            village=ctx["village"], worker=ctx["worker"], start=ctx["start"], end=ctx["end"]
        )
        summary["worker"] = (
            {"id": ctx["worker"].id, "name": ctx["worker"].name} if ctx["worker"] else None
        )
        summary["village"] = (
            {
                "id": ctx["village"].id,
                "name": ctx["village"].name,
                "health_centre": ctx["village"].health_centre,
            }
            if ctx["village"]
            else None
        )
        return Response(summary)


class ReportDownloadView(APIView):
    """GET /api/reports/download/?period=weekly&... -> application/pdf"""

    def get(self, request):
        error, ctx = _resolve_report(request)
        if error:
            return error

        summary = build_summary(ctx["entries"], ctx["start"], ctx["end"])
        summary["period"] = ctx["period"]
        summary["followups"] = build_followup_stats(
            village=ctx["village"], worker=ctx["worker"], start=ctx["start"], end=ctx["end"]
        )
        worker_name = ctx["worker"].name if ctx["worker"] else None
        village_info = (
            {"name": ctx["village"].name, "health_centre": ctx["village"].health_centre}
            if ctx["village"]
            else None
        )

        pdf_bytes = generate_report_pdf(
            summary, worker_name=worker_name, village=village_info, period=ctx["period"]
        )

        filename = f"vaani_report_{ctx['period']}_{ctx['end'].isoformat()}.pdf"
        response = HttpResponse(pdf_bytes, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        response["Content-Length"] = len(pdf_bytes)
        return response
