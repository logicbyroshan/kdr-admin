"""Run the 15-category KDR Knowledge Intelligence evaluation benchmark."""

import json
from django.core.management.base import BaseCommand

from apps.km.eval_suite import run_km_evaluation


class Command(BaseCommand):
    help = 'Runs the 15-category KDR Knowledge Management & Sales Assistant evaluation benchmark.'

    def add_arguments(self, parser):
        parser.add_argument('--json', action='store_true', help='Output raw JSON evaluation report.')

    def handle(self, *args, **options):
        report = run_km_evaluation()
        if options.get('json'):
            self.stdout.write(json.dumps(report, indent=2))
            return

        self.stdout.write(
            self.style.SUCCESS(
                f"KM Evaluation Summary: {report['passed_cases']}/{report['total_cases']} passed "
                f"({report['categories_covered']} categories) | "
                f"Correctness={report['answer_correctness_rate']*100:.1f}% | "
                f"Precision={report['retrieval_precision']*100:.1f}% | "
                f"Recall={report['retrieval_recall']*100:.1f}% | "
                f"Hallucinations={report['hallucination_rate']*100:.1f}% | "
                f"Avg Latency={report['avg_latency_ms']}ms (P95={report['p95_latency_ms']}ms)"
            )
        )
        for row in report['results']:
            if not row['passed']:
                self.stdout.write(
                    self.style.ERROR(
                        f"  [FAIL #{row['id']} {row['category']}] {row['query']} | "
                        f"missing={row['missing_terms']} violations={row['hallucination_violations']}"
                    )
                )
