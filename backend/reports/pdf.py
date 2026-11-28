"""ReportLab PDF generation for VAANI AI community health reports."""

import io
import os
from datetime import datetime

from django.utils import timezone
from households.models import FollowUp
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

TEAL = colors.HexColor("#0d9488")
TEAL_DARK = colors.HexColor("#0b7a70")
NAVY = colors.HexColor("#0f2a43")
INK = colors.HexColor("#142632")
MUTED = colors.HexColor("#64748b")
AMBER = colors.HexColor("#b45309")
AMBER_BG = colors.HexColor("#fef3c7")
LIGHT_BG = colors.HexColor("#eef3f7")
WHITE = colors.white
BORDER = colors.HexColor("#d8e2e8")

PAGE_W, PAGE_H = A4
MARGIN = 16 * mm

FIELD_LABELS = [
    ("households_visited", "Households visited"),
    ("population_covered", "Population covered"),
    ("pregnant_women", "Pregnant women"),
    ("children_below_five", "Children below five"),
    ("immunization_followups", "Immunization follow-ups"),
    ("hypertension_screened", "Hypertension screenings"),
    ("diabetes_screened", "Diabetes screenings"),
    ("referrals", "Referrals"),
]

PERIOD_LABELS = {"daily": "Daily", "weekly": "Weekly", "monthly": "Monthly"}

# ---- Tamil font support ----
# Noto Sans Tamil (OFL-licensed) is bundled under backend/fonts/. If the TTF is
# missing (fresh checkout), the report falls back to Helvetica: Latin text still
# renders, Tamil glyphs will not. Re-add the font at
# backend/fonts/NotoSansTamil-Regular.ttf (or set the VAANI_TAMIL_FONT env var
# to a .ttf path) to restore Tamil rendering.
_FONT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "fonts")
_REGULAR_TTF = os.environ.get("VAANI_TAMIL_FONT") or os.path.join(
    _FONT_DIR, "NotoSansTamil-Regular.ttf"
)
_BOLD_TTF = os.path.join(_FONT_DIR, "NotoSansTamil-Bold.ttf")

if os.path.exists(_REGULAR_TTF):
    pdfmetrics.registerFont(TTFont("NotoSansTamil", _REGULAR_TTF))
    BASE_FONT = "NotoSansTamil"
    if os.path.exists(_BOLD_TTF):
        pdfmetrics.registerFont(TTFont("NotoSansTamil-Bold", _BOLD_TTF))
        BASE_FONT_BOLD = "NotoSansTamil-Bold"
    else:
        BASE_FONT_BOLD = "NotoSansTamil"
else:
    BASE_FONT = "Helvetica"
    BASE_FONT_BOLD = "Helvetica-Bold"


class NumberedCanvas(canvas.Canvas):
    """Canvas that stamps a 'Page X of Y' footer on every page."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_footer(num_pages)
            super().showPage()
        super().save()

    def _draw_footer(self, num_pages):
        self.setFont(BASE_FONT, 7.5)
        self.setFillColor(MUTED)
        self.drawString(MARGIN, 11 * mm, "VAANI AI — Community Health Survey Report")
        self.drawCentredString(PAGE_W / 2, 11 * mm, f"Page {self._pageNumber} of {num_pages}")
        self.drawRightString(
            PAGE_W - MARGIN, 11 * mm, timezone.localtime().strftime("%d %b %Y, %H:%M")
        )


def _style(name, **kwargs):
    base = getSampleStyleSheet()["Normal"]
    return ParagraphStyle(name, parent=base, **kwargs)


def _header_styles():
    title = _style(
        "VTitle",
        fontName=BASE_FONT_BOLD,
        fontSize=24,
        leading=26,
        textColor=TEAL,
        alignment=TA_CENTER,
    )
    subtitle = _style(
        "VSubtitle",
        fontName=BASE_FONT_BOLD,
        fontSize=13,
        leading=16,
        textColor=NAVY,
        alignment=TA_CENTER,
        spaceAfter=2,
    )
    small = _style("VSmall", fontName=BASE_FONT, fontSize=8.5, textColor=MUTED, alignment=TA_CENTER)
    body = _style("VBody", fontName=BASE_FONT, fontSize=9.5, leading=13, textColor=INK)
    label = _style("VLabel", fontName=BASE_FONT_BOLD, fontSize=10, textColor=NAVY, spaceAfter=4)
    meta_label = _style("VMeta", fontName=BASE_FONT_BOLD, fontSize=9, textColor=NAVY)
    meta_val = _style("VMetaVal", fontName=BASE_FONT, fontSize=9, textColor=INK)
    disclaimer = _style(
        "VDisclaimer", fontName=BASE_FONT, fontSize=7.5, leading=10, textColor=MUTED
    )
    demo = _style(
        "VDemo",
        fontName=BASE_FONT_BOLD,
        fontSize=9,
        textColor=AMBER,
        alignment=TA_CENTER,
    )
    return title, subtitle, small, body, label, meta_label, meta_val, disclaimer, demo


def _table(data, colWidths, header=True, font_size=8.5, align_center_cols=None):
    align_center_cols = align_center_cols or []
    t = Table(data, colWidths=colWidths, repeatRows=1 if header else 0)
    style = [
        ("FONTNAME", (0, 0), (-1, -1), BASE_FONT),
        ("FONTSIZE", (0, 0), (-1, -1), font_size),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]
    if header:
        style += [
            ("BACKGROUND", (0, 0), (-1, 0), NAVY),
            ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
            ("FONTNAME", (0, 0), (-1, 0), BASE_FONT_BOLD),
        ]
    for col in align_center_cols:
        style.append(("ALIGN", (col, 0), (col, -1), "CENTER"))
    t.setStyle(TableStyle(style))
    return t


def generate_report_pdf(summary, worker_name=None, village=None, period="weekly"):
    """Return PDF bytes for a report summary dict."""
    (
        title_style,
        subtitle_style,
        small_style,
        body_style,
        label_style,
        meta_label_style,
        meta_val_style,
        disclaimer_style,
        demo_style,
    ) = _header_styles()

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=16 * mm,
        bottomMargin=20 * mm,
        title="VAANI AI Community Health Survey Report",
        author="VAANI AI",
    )

    period_label = PERIOD_LABELS.get(period, period.title())
    start = summary["start_date"]
    end = summary["end_date"]
    totals = summary["totals"]

    story = []
    # Header
    story.append(Paragraph("VAANI AI", title_style))
    story.append(Paragraph("COMMUNITY HEALTH SURVEY REPORT", subtitle_style))
    story.append(Spacer(1, 3 * mm))
    story.append(Paragraph("DEMO DATA", demo_style))
    story.append(Spacer(1, 4 * mm))
    story.append(HRFlowable(width="100%", thickness=1.2, color=TEAL))
    story.append(Spacer(1, 5 * mm))

    # Meta information
    meta_rows = [
        ["Report period", f"{period_label} — {start} to {end}"],
        ["ASHA worker", worker_name or "—"],
        ["Village", (village or {}).get("name") or "All villages"],
        ["Health centre", (village or {}).get("health_centre") or "—"],
    ]
    meta_table = Table(meta_rows, colWidths=[38 * mm, PAGE_W - 2 * MARGIN - 38 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (0, -1), BASE_FONT_BOLD),
                ("FONTNAME", (1, 0), (1, -1), BASE_FONT),
                ("FONTSIZE", (0, 0), (-1, -1), 9.5),
                ("TEXTCOLOR", (0, 0), (0, -1), NAVY),
                ("TEXTCOLOR", (1, 0), (1, -1), INK),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("LINEBELOW", (0, 0), (-1, -1), 0.3, BORDER),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 6 * mm))

    # Summary statistics
    story.append(Paragraph("Summary Statistics", label_style))
    summary_rows = [["Category", "Total"]]
    for key, label in FIELD_LABELS:
        summary_rows.append([label, str(totals.get(key, 0))])
    summary_rows.append(["Survey entries", str(totals.get("total_surveys", 0))])
    summary_table = _table(summary_rows, colWidths=[100 * mm, PAGE_W - 2 * MARGIN - 100 * mm], align_center_cols=[1])
    story.append(summary_table)
    story.append(Spacer(1, 6 * mm))

    # Category-wise detail (total / reported / average)
    story.append(Paragraph("Category-wise Detail", label_style))
    detail_rows = [["Category", "Total", "Reported", "Avg / entry"]]
    for key, label in FIELD_LABELS:
        reported = summary["completeness"]["fields"][key]["reported"]
        avg = summary["averages"][key]
        detail_rows.append(
            [label, str(totals.get(key, 0)), str(reported), "-" if avg is None else str(avg)]
        )
    detail_table = _table(
        detail_rows,
        colWidths=[(PAGE_W - 2 * MARGIN) * 0.5, (PAGE_W - 2 * MARGIN) * 0.17, (PAGE_W - 2 * MARGIN) * 0.17, (PAGE_W - 2 * MARGIN) * 0.16],
        align_center_cols=[1, 2, 3],
    )
    story.append(detail_table)
    story.append(Spacer(1, 6 * mm))

    # Daily activity breakdown
    story.append(Paragraph("Daily Activity Breakdown", label_style))
    daily_rows = [
        [
            "Date",
            "Entries",
            "Households",
            "Population",
            "Pregnant",
            "Children<5",
            "Immunization",
            "Hypertension",
            "Diabetes",
            "Referrals",
        ]
    ]
    for row in summary["daily_breakdown"]:
        daily_rows.append(
            [
                row["date"][5:],  # MM-DD
                str(row["entries"]),
                str(row["households_visited"]),
                str(row["population_covered"]),
                str(row["pregnant_women"]),
                str(row["children_below_five"]),
                str(row["immunization_followups"]),
                str(row["hypertension_screened"]),
                str(row["diabetes_screened"]),
                str(row["referrals"]),
            ]
        )
    usable = PAGE_W - 2 * MARGIN
    col_widths = [
        usable * 0.13,
        usable * 0.09,
        usable * 0.11,
        usable * 0.11,
        usable * 0.10,
        usable * 0.10,
        usable * 0.12,
        usable * 0.12,
        usable * 0.10,
        usable * 0.10,
    ]
    daily_table = _table(daily_rows, colWidths=col_widths, font_size=7.5, align_center_cols=list(range(1, 10)))
    story.append(daily_table)
    story.append(Spacer(1, 6 * mm))

    # Village breakdown
    if summary.get("village_breakdown"):
        story.append(Paragraph("Village Breakdown", label_style))
        v_rows = [["Village", "Entries", "Households", "Pregnant", "Referrals"]]
        for row in summary["village_breakdown"]:
            v_rows.append(
                [
                    row["village_name"],
                    str(row["entries"]),
                    str(row["households_visited"]),
                    str(row["pregnant_women"]),
                    str(row["referrals"]),
                ]
            )
        v_table = _table(v_rows, colWidths=[usable * 0.4, usable * 0.15, usable * 0.15, usable * 0.15, usable * 0.15], align_center_cols=[1, 2, 3, 4])
        story.append(v_table)
        story.append(Spacer(1, 6 * mm))

    # Completeness
    comp = summary["completeness"]
    story.append(Paragraph("Reporting Completeness", label_style))
    story.append(
        Paragraph(
            f"{comp['days_with_entries']} of {comp['days_in_period']} days reported "
            f"({round(comp['reporting_rate'] * 100, 1)}% of period covered).",
            body_style,
        )
    )
    story.append(Spacer(1, 4 * mm))

    # Follow-up summary (optional section)
    if summary.get("followups"):
        fu = summary["followups"]
        story.append(Paragraph("Follow-up Summary", label_style))
        fu_summary = [
            ["Pending", "Overdue", "Completed (period)", "Referred"],
            [
                str(fu.get("pending", 0)),
                str(fu.get("overdue", 0)),
                str(fu.get("completed_in_period", 0)),
                str(fu.get("referred", 0)),
            ],
        ]
        story.append(
            _table(fu_summary, colWidths=[usable * 0.25] * 4, font_size=9, align_center_cols=[0, 1, 2, 3])
        )
        story.append(Spacer(1, 3 * mm))
        cat_rows = [["Category", "Pending", "Completed", "Overdue", "Referral", "Total"]]
        for category, _label in FollowUp.Category.choices:
            c = fu.get("by_category", {}).get(category, {})
            cat_rows.append(
                [
                    _label,
                    str(c.get("pending", 0)),
                    str(c.get("completed", 0)),
                    str(c.get("overdue", 0)),
                    str(c.get("referred", 0)),
                    str(c.get("total", 0)),
                ]
            )
        story.append(
            _table(
                cat_rows,
                colWidths=[usable * 0.34, *[usable * 0.132] * 5],
                font_size=8,
                align_center_cols=[1, 2, 3, 4, 5],
            )
        )
        story.append(Spacer(1, 6 * mm))

    # Disclaimer
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER))
    story.append(Spacer(1, 3 * mm))
    story.append(
        Paragraph(
            "Disclaimer: This is a worker-generated reporting summary produced by VAANI AI "
            "from saved survey records (demonstration data). It is not an official government "
            "report and has not been verified by a medical or administrative authority.",
            disclaimer_style,
        )
    )
    story.append(Spacer(1, 2 * mm))
    story.append(
        Paragraph(
            f"Generated on {timezone.localtime().strftime('%d %B %Y, %H:%M')} (IST).",
            small_style,
        )
    )

    doc.build(story, canvasmaker=NumberedCanvas)
    return buf.getvalue()
