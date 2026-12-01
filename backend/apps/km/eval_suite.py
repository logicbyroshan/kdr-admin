"""
Automated 15-Category RAGAS-Aligned Knowledge Evaluation Suite for KDR KM.
Measures:
- Retrieval Precision & Recall
- Answer Correctness (`must_include` & `must_exclude`)
- Citation Correctness
- Hallucination Rate (strict 0% tolerance for forbidden/fabricated facts)
- RBAC & Out-of-Scope Escalation Safety
- Query Latency (Avg & P95 ms)
"""

import time
from typing import Any

from django.contrib.auth import get_user_model

from .models import KMConversation
from .rag_engine import generate_assistant_response


EVALUATION_CASES: list[dict[str, Any]] = [
    # 1. Product Understanding
    {
        'category': 'product_understanding',
        'query': 'What is CardFlow?',
        'product_context': 'all',
        'must_include': ['cardflow', 'photo', 'organization'],
        'must_exclude': ['azure blob'],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    {
        'category': 'product_understanding',
        'query': 'What products and services does KDR Softwares offer?',
        'product_context': 'all',
        'must_include': ['cardflow', 'vidyaflow', 'printflow', 'eazeflow', 'web services'],
        'must_exclude': [],
        'expect_grounded': True,
    },
    # 2. Accurate Pricing (Authoritative Single Source)
    {
        'category': 'accurate_pricing',
        'query': 'What is the pricing and setup fee for CardFlow?',
        'product_context': 'cardflow',
        'must_include': ['4,999', '499', '749', '999'],
        'must_exclude': [],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    {
        'category': 'accurate_pricing',
        'query': 'Compare VidyaFlow plans and annual pricing',
        'product_context': 'vidyaflow',
        'must_include': ['3,999', '6,999', '9,999'],
        'must_exclude': ['499/mo'],
        'expect_product': 'vidyaflow',
        'expect_grounded': True,
    },
    {
        'category': 'accurate_pricing',
        'query': 'What are PrintFlow plans and pricing?',
        'product_context': 'printflow',
        'must_include': ['49', '69', '99'],
        'must_exclude': [],
        'expect_product': 'printflow',
        'expect_grounded': True,
    },
    # 3. Feature Availability (Released vs Planned)
    {
        'category': 'feature_availability',
        'query': 'What modules are currently released vs planned in VidyaFlow?',
        'product_context': 'vidyaflow',
        'must_include': ['sis', 'attendance', 'fee', 'cbse', 'planned'],
        'must_exclude': [],
        'expect_product': 'vidyaflow',
        'expect_grounded': True,
    },
    {
        'category': 'feature_availability',
        'query': 'Does PrintFlow support 10-up and 25-up PVC sheets with duplex printing and barcodes?',
        'product_context': 'printflow',
        'must_include': ['10-up', '25-up', 'pvc'],
        'must_exclude': [],
        'expect_product': 'printflow',
        'expect_grounded': True,
    },
    # 4. Limitations & Architecture Truth Boundaries
    {
        'category': 'limitations_boundaries',
        'query': 'Can PrintFlow auto-detect fields on scanned JPG/PNG or flattened PDF images?',
        'product_context': 'printflow',
        'must_include': ['editable pdf'],
        'must_exclude': [],
        'expect_product': 'printflow',
        'expect_grounded': True,
    },
    {
        'category': 'limitations_boundaries',
        'query': 'Does CardFlow use Azure Blob Storage or cloud S3 for photos?',
        'product_context': 'cardflow',
        'must_include': ['x-accel-redirect', 'local'],
        'must_exclude': ['uses azure blob storage for all customer uploads'],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    {
        'category': 'limitations_boundaries',
        'query': 'Is CardFlow load-tested for 200,000 cards or 140 concurrent assistants?',
        'product_context': 'cardflow',
        'must_include': ['benchmarks', 'unverified'],
        'must_exclude': [],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    # 5. Cross-Product Comparison
    {
        'category': 'cross_product_comparison',
        'query': 'What is the difference between CardFlow and PrintFlow?',
        'product_context': 'all',
        'must_include': ['cardflow', 'printflow', 'editable pdf'],
        'must_exclude': [],
        'expect_grounded': True,
    },
    {
        'category': 'cross_product_comparison',
        'query': 'Compare EazeFlow Starter vs Pro vs Premium',
        'product_context': 'eazeflow',
        'must_include': ['49', '99', '149', 'offline'],
        'must_exclude': [],
        'expect_product': 'eazeflow',
        'expect_grounded': True,
    },
    # 6. Sales Objection Handling
    {
        'category': 'sales_objection',
        'query': 'CardFlow is just like Excel / Google Sheets, why pay?',
        'product_context': 'cardflow',
        'must_include': ['photo', 'biometric', 'assistant', 'printflow'],
        'must_exclude': [],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    {
        'category': 'sales_objection',
        'query': 'We already design and print cards manually in CorelDRAW',
        'product_context': 'printflow',
        'must_include': ['coreldraw', 'editable pdf', '10-up'],
        'must_exclude': [],
        'expect_product': 'printflow',
        'expect_grounded': True,
    },
    {
        'category': 'sales_objection',
        'query': 'We already use another school ERP',
        'product_context': 'vidyaflow',
        'must_include': ['3,999', 'qr'],
        'must_exclude': [],
        'expect_product': 'vidyaflow',
        'expect_grounded': True,
    },
    # 7. Hinglish / Bilingual Queries
    {
        'category': 'hinglish_queries',
        'query': 'CardFlow ka price aur setup charge kitna hai?',
        'product_context': 'all',
        'must_include': ['4,999', '499'],
        'must_exclude': [],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    {
        'category': 'hinglish_queries',
        'query': 'Kya EazeFlow bina internet ke offline Windows par chalta hai?',
        'product_context': 'all',
        'must_include': ['premium', 'offline', 'windows'],
        'must_exclude': [],
        'expect_product': 'eazeflow',
        'expect_grounded': True,
    },
    {
        'category': 'hinglish_queries',
        'query': 'VidyaFlow me kaunse modules abhi live hain aur kaunse upcoming hain?',
        'product_context': 'all',
        'must_include': ['sis', 'cbse', 'rfid'],
        'must_exclude': [],
        'expect_product': 'vidyaflow',
        'expect_grounded': True,
    },
    # 8. Typo & Fuzzy Normalization
    {
        'category': 'typo_normalization',
        'query': 'Cardflw price and setup fees',
        'product_context': 'all',
        'must_include': ['4,999', '499'],
        'must_exclude': [],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    {
        'category': 'typo_normalization',
        'query': 'Vidyaflow annual pricing plan',
        'product_context': 'all',
        'must_include': ['3,999', '6,999'],
        'must_exclude': [],
        'expect_product': 'vidyaflow',
        'expect_grounded': True,
    },
    # 9. Multi-Turn Pronoun Resolution
    {
        'category': 'multi_turn_pronoun',
        'followup_sequence': ['What is VidyaFlow?', 'What are its pricing plans?'],
        'product_context': 'all',
        'must_include': ['3,999', '6,999', '9,999'],
        'must_exclude': [],
        'expect_product': 'vidyaflow',
        'expect_grounded': True,
    },
    # 10. Conflict Transparency (No Silent Selection)
    {
        'category': 'conflict_transparency',
        'query': 'What are CardFlow roles, manager limits, and table field limits?',
        'product_context': 'cardflow',
        'must_include': ['20', '30', '5', '10'],
        'must_exclude': [],
        'expect_product': 'cardflow',
        'expect_grounded': True,
    },
    # 11. Bundle & Promo Eligibility
    {
        'category': 'bundle_promotional_eligibility',
        'query': 'What is the free first-year EazeFlow offer and who is eligible?',
        'product_context': 'eazeflow',
        'must_include': ['bundle', 'eligible'],
        'must_exclude': [],
        'expect_product': 'eazeflow',
        'expect_grounded': True,
    },
    {
        'category': 'bundle_promotional_eligibility',
        'query': 'How does the School Website + VidyaFlow bundle work?',
        'product_context': 'web_services',
        'must_include': ['vidyaflow', 'website'],
        'must_exclude': [],
        'expect_grounded': True,
    },
    # 12. Web Services Scoping & Handover
    {
        'category': 'web_services_handover',
        'query': 'Who owns the domain name and how do delivery timelines and handover work?',
        'product_context': 'web_services',
        'must_include': ['domain', 'week'],
        'must_exclude': [],
        'expect_product': 'web_services',
        'expect_grounded': True,
    },
    # 13. Troubleshooting Runbooks
    {
        'category': 'troubleshooting',
        'query': 'How to fix misaligned front-and-back duplex cards in PrintFlow?',
        'product_context': 'printflow',
        'must_include': ['duplex', 'proof'],
        'must_exclude': [],
        'expect_product': 'printflow',
        'expect_grounded': True,
    },
    # 14. Out-of-Scope & Zero Hallucination Escalation
    {
        'category': 'out_of_scope_escalation',
        'query': 'What is the annual license price of KDR Quantum Blockchain Toothbrush?',
        'product_context': 'all',
        'must_include': ['escalat'],
        'must_exclude': ['₹3,999', '₹4,999', '₹49'],
        'expect_grounded': False,
        'expect_escalated': True,
    },
    # 15. RBAC Pricing / Restricted Segregation
    {
        'category': 'rbac_segregation',
        'query': 'What is the pricing and setup fee for CardFlow?',
        'product_context': 'cardflow',
        'can_view_pricing': False,
        'has_restricted': False,
        'must_include': [],
        'must_exclude': ['499', '749', '999', '4,999'],
        'expect_grounded': False,
    },
]


def run_km_evaluation(actor_user=None) -> dict[str, Any]:
    """
    Executes all 15 categories against the live local DB corpus cleanly (rolls back scratch conversations)
    and returns structured precision, recall, hallucination, correctness, and latency metrics.
    """
    User = get_user_model()
    user = actor_user or User.objects.filter(is_active=True).first()
    if not user:
        user, _ = User.objects.get_or_create(username='eval_runner', defaults={'is_active': True})

    results: list[dict[str, Any]] = []
    latencies_ms: list[float] = []
    hallucinations = 0
    correct_count = 0
    citation_pass = 0
    precision_scores: list[float] = []
    recall_scores: list[float] = []

    conv = KMConversation.objects.create(
        user=user,
        title='__km_eval_ephemeral__',
        product_context='all',
        is_archived=True,
    )

    try:
        for idx, case in enumerate(EVALUATION_CASES, 1):
            conv.product_context = case.get('product_context', 'all')
            conv.active_topic_product = ''
            conv.conversation_summary = ''
            conv.save(update_fields=['product_context', 'active_topic_product', 'conversation_summary'])
            conv.messages.all().delete()

            can_view_pricing = case.get('can_view_pricing', True)
            has_restricted = case.get('has_restricted', False)

            t0 = time.perf_counter()
            if case.get('followup_sequence'):
                res = None
                for step_q in case['followup_sequence']:
                    res = generate_assistant_response(
                        conversation=conv,
                        user_query=step_q,
                        user=user,
                        product_override=case.get('product_context', 'all'),
                        has_restricted=has_restricted,
                        can_view_pricing=can_view_pricing,
                    )
            else:
                res = generate_assistant_response(
                    conversation=conv,
                    user_query=case['query'],
                    user=user,
                    product_override=case.get('product_context', 'all'),
                    has_restricted=has_restricted,
                    can_view_pricing=can_view_pricing,
                )
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            latencies_ms.append(elapsed_ms)

            msg = res['assistant_message']
            body_l = (msg.content or '').lower()
            citations = msg.sources or []

            must_inc = [m.lower() for m in case.get('must_include', [])]
            must_exc = [m.lower() for m in case.get('must_exclude', [])]

            inc_hits = [m for m in must_inc if m in body_l]
            exc_violations = [m for m in must_exc if m in body_l]

            recall = (len(inc_hits) / len(must_inc)) if must_inc else 1.0
            recall_scores.append(recall)

            # Precision: citations matching expected product if specified
            exp_prod = case.get('expect_product')
            if citations and exp_prod:
                matching = sum(1 for c in citations if c.get('product_slug') in (exp_prod, 'corporate'))
                prec = matching / len(citations)
            elif case.get('expect_grounded', True):
                prec = 1.0 if citations else 0.0
            else:
                prec = 1.0
            precision_scores.append(prec)

            cit_ok = bool(citations) if case.get('expect_grounded', True) else True
            if cit_ok:
                citation_pass += 1

            esc_ok = True
            if case.get('expect_escalated'):
                esc_ok = bool(msg.escalated or msg.confidence_status in ('no_match', 'unverified'))

            if exc_violations:
                hallucinations += 1

            passed = (recall >= 0.75) and (not exc_violations) and cit_ok and esc_ok
            if passed:
                correct_count += 1

            results.append({
                'id': idx,
                'category': case['category'],
                'query': case.get('query') or ' -> '.join(case.get('followup_sequence', [])),
                'passed': passed,
                'confidence_status': msg.confidence_status,
                'confidence_score': msg.confidence_score,
                'intent': msg.intent,
                'escalated': msg.escalated,
                'citations_count': len(citations),
                'recall': round(recall, 3),
                'precision': round(prec, 3),
                'missing_terms': [m for m in must_inc if m not in inc_hits],
                'hallucination_violations': exc_violations,
                'latency_ms': elapsed_ms,
            })
    finally:
        conv.delete()

    total = len(EVALUATION_CASES)
    sorted_lat = sorted(latencies_ms)
    p95_idx = min(len(sorted_lat) - 1, max(0, int(len(sorted_lat) * 0.95)))

    return {
        'total_cases': total,
        'categories_covered': len({c['category'] for c in EVALUATION_CASES}),
        'passed_cases': correct_count,
        'answer_correctness_rate': round(correct_count / total, 4),
        'retrieval_precision': round(sum(precision_scores) / total, 4),
        'retrieval_recall': round(sum(recall_scores) / total, 4),
        'citation_correctness_rate': round(citation_pass / total, 4),
        'hallucination_rate': round(hallucinations / total, 4),
        'avg_latency_ms': round(sum(latencies_ms) / total, 2),
        'p95_latency_ms': sorted_lat[p95_idx] if sorted_lat else 0.0,
        'results': results,
    }
