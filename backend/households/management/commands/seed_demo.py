"""Seed (and optionally reset) anonymous DEMO data for VAANI AI.

Safety: `--reset` deletes ONLY records marked is_demo=True. Real (non-demo)
records are never touched. All seeded data is anonymous household references —
no names, phone numbers, Aadhaar or other personal identifiers.
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from households.models import FollowUp, Household
from surveys.models import ASHAWorker, SurveyEntry, Village

TAMIL_VOICE_SCENARIO = (
    "இன்று 20 வீடுகளுக்கு சென்றேன். 10 கர்ப்பிணி பெண்கள் உள்ளனர். "
    "6 குழந்தைகளுக்கு தடுப்பூசி பின்தொடர்தல் தேவை. "
    "15 பேருக்கு ரத்த அழுத்த பரிசோதனை செய்தேன். "
    "12 பேருக்கு சர்க்கரை பரிசோதனை செய்தேன். "
    "2 பேரை மருத்துவமனைக்கு பரிந்துரை செய்தேன்."
)


class Command(BaseCommand):
    help = "Seed anonymous DEMO data. Use --reset to clear existing demo records first."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Delete existing DEMO (is_demo=True) records before seeding.",
        )

    def _reset_demo(self):
        deleted = {
            "followups": FollowUp.objects.filter(is_demo=True).count(),
            "households": Household.objects.filter(is_demo=True).count(),
            "surveys": SurveyEntry.objects.filter(is_demo=True).count(),
            "workers": ASHAWorker.objects.filter(is_demo=True).count(),
            "villages": Village.objects.filter(is_demo=True).count(),
        }
        FollowUp.objects.filter(is_demo=True).delete()
        Household.objects.filter(is_demo=True).delete()
        SurveyEntry.objects.filter(is_demo=True).delete()
        ASHAWorker.objects.filter(is_demo=True).delete()
        Village.objects.filter(is_demo=True).delete()
        self.stdout.write(
            f"Deleted demo records: {deleted} (non-demo records left untouched)."
        )

    @transaction.atomic
    def handle(self, *args, **options):
        today = timezone.localdate()

        if options["reset"]:
            self._reset_demo()

        # Villages
        melur, _ = Village.objects.get_or_create(
            name="Melur",
            defaults={"district": "Madurai", "health_centre": "Melur PHC", "is_demo": True},
        )
        thiru, _ = Village.objects.get_or_create(
            name="Thirukazhukundram",
            defaults={"district": "Chengalpattu", "health_centre": "Thirukazhukundram PHC", "is_demo": True},
        )
        tamil_v, _ = Village.objects.get_or_create(
            name="மேலூர்",
            defaults={"district": "மதுரை", "health_centre": "மேலூர் ஆரம்ப சுகாதார நிலையம்", "is_demo": True},
        )

        # Workers
        lakshmi, _ = ASHAWorker.objects.get_or_create(
            worker_id="ASHA-1001",
            defaults={"name": "Lakshmi", "assigned_village": melur, "is_demo": True},
        )
        kavitha, _ = ASHAWorker.objects.get_or_create(
            worker_id="ASHA-1002",
            defaults={"name": "Kavitha", "assigned_village": thiru, "is_demo": True},
        )
        malathi, _ = ASHAWorker.objects.get_or_create(
            worker_id="ASHA-1003",
            defaults={"name": "மாலதி", "assigned_village": tamil_v, "is_demo": True},
        )

        # Households
        households = {}
        for ref, village, ward, size in [
            ("HH-125", melur, "North", 4),
            ("HH-126", melur, "South", 5),
            ("HH-127", thiru, "Main", 3),
            ("HH-128", thiru, "East", 6),
            ("HH-201", tamil_v, "கிழக்கு", 4),
        ]:
            hh, _ = Household.objects.get_or_create(
                reference_id=ref,
                defaults={"village": village, "ward": ward, "household_size": size, "is_demo": True},
            )
            households[ref] = hh

        # Survey entries over the last 14 days (varied, realistic, anonymous)
        if not SurveyEntry.objects.filter(is_demo=True).exists():
            plans = [
                # (worker, village, days_ago, households, population, pregnant, children, immun, htn, dm, referrals)
                (lakshmi, melur, 0, 20, 60, 3, 8, 5, 15, 10, 2),
                (lakshmi, melur, 1, 18, 55, 2, 7, 4, 12, 9, 1),
                (lakshmi, melur, 2, 22, 66, 4, 9, 6, 16, 11, 2),
                (lakshmi, melur, 4, 16, 50, 1, 6, 3, 10, 7, 0),
                (lakshmi, melur, 5, 19, 58, 3, 8, 5, 13, 10, 1),
                (lakshmi, melur, 7, 21, 62, 3, 9, 5, 14, 9, 2),
                (lakshmi, melur, 9, 17, 52, 2, 7, 4, 11, 8, 1),
                (lakshmi, melur, 11, 15, 48, 1, 6, 3, 9, 6, 0),
                (lakshmi, melur, 13, 20, 61, 4, 8, 6, 15, 11, 2),
                (kavitha, thiru, 0, 14, 44, 2, 5, 3, 8, 6, 1),
                (kavitha, thiru, 1, 13, 40, 1, 5, 2, 7, 5, 0),
                (kavitha, thiru, 3, 15, 46, 2, 6, 3, 9, 6, 1),
                (kavitha, thiru, 6, 12, 38, 1, 4, 2, 6, 5, 0),
                (kavitha, thiru, 8, 16, 48, 3, 6, 4, 10, 7, 1),
                (kavitha, thiru, 10, 13, 41, 2, 5, 3, 8, 6, 1),
                (kavitha, thiru, 12, 14, 43, 2, 5, 3, 8, 6, 0),
                (malathi, tamil_v, 0, 12, 36, 2, 5, 2, 7, 5, 1),
                (malathi, tamil_v, 2, 13, 39, 2, 5, 3, 8, 6, 1),
                (malathi, tamil_v, 5, 11, 34, 1, 4, 2, 6, 4, 0),
            ]
            for w, v, days_ago, hh_, pop, preg, child, imm, htn, dm, ref in plans:
                SurveyEntry.objects.create(
                    worker=w,
                    village=v,
                    survey_date=today - timedelta(days=days_ago),
                    households_visited=hh_,
                    population_covered=pop,
                    pregnant_women=preg,
                    children_below_five=child,
                    immunization_followups=imm,
                    hypertension_screened=htn,
                    diabetes_screened=dm,
                    referrals=ref,
                    is_demo=True,
                )
            self.stdout.write("Seeded survey entries (14-day spread).")

        # Follow-ups
        if not FollowUp.objects.filter(is_demo=True).exists():
            FollowUp.objects.create(
                household=households["HH-125"], village=melur, worker=lakshmi,
                category=FollowUp.Category.IMMUNIZATION, status=FollowUp.Status.PENDING,
                due_date=today + timedelta(days=3), is_demo=True,
            )
            FollowUp.objects.create(
                household=households["HH-126"], village=melur, worker=lakshmi,
                category=FollowUp.Category.NCD, status=FollowUp.Status.PENDING,
                due_date=today - timedelta(days=1), is_demo=True,
            )
            FollowUp.objects.create(
                household=households["HH-125"], village=melur, worker=lakshmi,
                category=FollowUp.Category.MATERNAL, status=FollowUp.Status.COMPLETED,
                is_demo=True,
            )
            FollowUp.objects.create(
                household=households["HH-127"], village=thiru, worker=kavitha,
                category=FollowUp.Category.REFERRAL, status=FollowUp.Status.REFERRED,
                is_demo=True,
            )
            FollowUp.objects.create(
                household=households["HH-128"], village=thiru, worker=kavitha,
                category=FollowUp.Category.CHILD, status=FollowUp.Status.PENDING,
                due_date=today + timedelta(days=7), is_demo=True,
            )
            self.stdout.write("Seeded follow-ups.")

        self.stdout.write(self.style.SUCCESS("DEMO data ready (anonymous household references only)."))
        self.stdout.write("Tamil voice demo scenario:")
        self.stdout.write("  " + TAMIL_VOICE_SCENARIO)
