"""Aggregation logic for the reporting endpoints.

All figures are computed from SurveyEntry records. In this schema a count field
of 0 means "not reported" (the voice workflow saves unmentioned fields as 0),
so completeness/averages treat 0 as absent rather than a real zero.
"""

from datetime import date, timedelta

from django.db.models import Sum
from django.utils import timezone

from households.models import FollowUp
from surveys.models import SurveyEntry, Village

AGG_FIELDS = [
    "households_visited",
    "population_covered",
    "pregnant_women",
    "children_below_five",
    "immunization_followups",
    "hypertension_screened",
    "diabetes_screened",
    "referrals",
]

PERIODS = {"daily", "weekly", "monthly"}


def parse_date(value):
    """Return a date from YYYY-MM-DD, or raise ValueError."""
    return date.fromisoformat(value)


def resolve_range(period, start_date=None, end_date=None):
    """Return (start, end) for the requested period or explicit date range."""
    today = timezone.localdate()
    if start_date and end_date:
        return parse_date(start_date), parse_date(end_date)
    if period == "daily":
        return today, today
    if period == "monthly":
        return today - timedelta(days=29), today
    # weekly (default)
    return today - timedelta(days=6), today


def _sum_fields(qs):
    agg = qs.aggregate(**{f: Sum(f) for f in AGG_FIELDS})
    return {f: (agg[f] or 0) for f in AGG_FIELDS}


def _reported_count(qs, field):
    # "Reported" = the field was explicitly provided (non-null). An explicit
    # zero counts as reported; NULL counts as missing.
    return qs.filter(**{f"{field}__isnull": False}).count()


def build_summary(entries_qs, start, end):
    """Build the summary dict from an already date/filter-scoped queryset."""
    totals = _sum_fields(entries_qs)
    total_entries = entries_qs.count()

    daily_breakdown = []
    day = start
    while day <= end:
        day_qs = entries_qs.filter(survey_date=day)
        daily_breakdown.append(
            {"date": day.isoformat(), "entries": day_qs.count(), **_sum_fields(day_qs)}
        )
        day += timedelta(days=1)

    village_breakdown = []
    for village in Village.objects.all().order_by("name"):
        v_qs = entries_qs.filter(village=village)
        count = v_qs.count()
        if count == 0:
            continue
        village_breakdown.append(
            {
                "village_id": village.id,
                "village_name": village.name,
                "entries": count,
                **_sum_fields(v_qs),
            }
        )

    days_in_period = (end - start).days + 1
    days_with_entries = sum(1 for row in daily_breakdown if row["entries"] > 0)

    field_completeness = {}
    for f in AGG_FIELDS:
        reported = _reported_count(entries_qs, f)
        field_completeness[f] = {
            "reported": reported,
            "total_entries": total_entries,
            "rate": round(reported / total_entries, 3) if total_entries else 0,
        }

    averages = {}
    for f in AGG_FIELDS:
        reported = _reported_count(entries_qs, f)
        averages[f] = round(totals[f] / reported, 1) if reported else None

    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "totals": {**totals, "total_surveys": total_entries},
        "daily_breakdown": daily_breakdown,
        "village_breakdown": village_breakdown,
        "completeness": {
            "days_in_period": days_in_period,
            "days_with_entries": days_with_entries,
            "reporting_rate": round(days_with_entries / days_in_period, 3) if days_in_period else 0,
            "fields": field_completeness,
        },
        "averages": averages,
    }


def build_followup_stats(village=None, worker=None, start=None, end=None, queryset=None):
    """Follow-up statistics for the report period (current pending/overdue state
    plus completions within the period)."""
    qs = queryset if queryset is not None else FollowUp.objects.all()
    if village is not None:
        qs = qs.filter(village=village)
    if worker is not None:
        qs = qs.filter(worker=worker)

    completed_in_period = 0
    if start and end:
        completed_in_period = qs.filter(
            status=FollowUp.Status.COMPLETED,
            completed_at__date__gte=start,
            completed_at__date__lte=end,
        ).count()

    pending = qs.filter(status=FollowUp.Status.PENDING).count()
    overdue_qs = qs.filter(status=FollowUp.Status.PENDING)
    if end:
        overdue_qs = overdue_qs.filter(due_date__lt=end)
    overdue = overdue_qs.count()
    referred = qs.filter(status=FollowUp.Status.REFERRED).count()

    by_category = {}
    for category, _label in FollowUp.Category.choices:
        c = qs.filter(category=category)
        by_category[category] = {
            "pending": c.filter(status=FollowUp.Status.PENDING).count(),
            "completed": c.filter(status=FollowUp.Status.COMPLETED).count(),
            "overdue": c.filter(status=FollowUp.Status.PENDING, due_date__lt=end).count()
            if end
            else 0,
            "referred": c.filter(status=FollowUp.Status.REFERRED).count(),
            "total": c.count(),
        }

    return {
        "completed_in_period": completed_in_period,
        "pending": pending,
        "overdue": overdue,
        "referred": referred,
        "by_category": by_category,
    }
