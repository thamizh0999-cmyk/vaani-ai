# Convert existing zero counts to NULL: under the old schema, 0 meant
# "not reported". With nullable counts, NULL is the correct representation.
from django.db import migrations

FIELDS = [
    "households_visited",
    "population_covered",
    "pregnant_women",
    "children_below_five",
    "immunization_followups",
    "hypertension_screened",
    "diabetes_screened",
    "referrals",
]


def zero_to_null(apps, schema_editor):
    SurveyEntry = apps.get_model("surveys", "SurveyEntry")
    for field in FIELDS:
        SurveyEntry.objects.filter(**{field: 0}).update(**{field: None})


def null_to_zero(apps, schema_editor):
    SurveyEntry = apps.get_model("surveys", "SurveyEntry")
    for field in FIELDS:
        SurveyEntry.objects.filter(**{f"{field}__isnull": True}).update(**{field: 0})


class Migration(migrations.Migration):
    dependencies = [
        ("surveys", "0003_alter_surveyentry_children_below_five_and_more"),
    ]

    operations = [
        migrations.RunPython(zero_to_null, null_to_zero),
    ]
