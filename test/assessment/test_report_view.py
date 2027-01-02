"""Pure formatting controls over previously published data, not source verification."""
from copy import deepcopy
import json
from pathlib import Path
import unittest

from src.assessment.report_view import render_python_batch


ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'experiments/assessment-batch'


def read(name):
    return json.loads((BASE / name).read_bytes())


class ReportViewTest(unittest.TestCase):
    def setUp(self):
        self.report = read('receipts/python-three-report.json')
        self.request = read('requests/python-three.json')
        self.proof = read('receipts/python-three-proof.json')

    def render(self, **kw):
        return render_python_batch(self.report, self.request, self.proof, **kw)

    def test_published_report_is_read_only_and_complete(self):
        before = deepcopy((self.report, self.request, self.proof))
        text = self.render()
        self.assertEqual((self.report, self.request, self.proof), before)
        self.assertIn('归档输入的只读展示，本次未重验', text)
        self.assertNotIn('本次原 owner verify 已完成', text)
        for ref in ('seal', 'requestRef', 'qualifiedRosterRef', 'assessmentProofRef',
                    'qualificationReceiptRef', 'dependencyRef'):
            self.assertIn(self.report[ref], text)
        def encoded(value):
            return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))

        q = self.request['qualificationRequest']
        self.assertIn(encoded(q['caller']), text)
        self.assertIn(encoded(q['source']['file']), text)
        self.assertIn(encoded(q['entry']), text)
        for item in self.proof['sourceQualification']['relation']['scope']['assumptions']:
            self.assertIn(encoded(item), text)
        for item in self.proof['sourceQualification']['relation']['scope']['exclusions']:
            self.assertIn(encoded(item), text)
        for index, entry in enumerate(self.report['requirements'], 1):
            result = entry['result']
            self.assertIn(f'需求 {index}: ` "{result["primaryStatus"]}" `', text)
            section = text.split(f'### 需求 {index}\n', 1)[1].split('\n### 需求 ', 1)[0]
            self.assertIn(entry['requirementRef'], section)
            self.assertIn(self.request['requirements'][index-1]['role'], section)
            self.assertIn(encoded(result['counts']), section)
            for row in result['classified']:
                for key in ('params', 'classification', 'outcome', 'completedClock', 'reason'):
                    self.assertIn(f'` {encoded(row[key])} `', section)
                self.assertIn(row['pointRef'], section)
                self.assertIn(row['rowRef'], section)
                self.assertIn(row['journalRef'], section)
            for key in ('qualifiedBadWitnesses', 'frontier'):
                for item in result[key]:
                    self.assertIn(encoded(item), section)
        self.assertEqual(text.count('；结论 '), 18)
        self.assertIn('missing or unqualified monitor read', text)
        self.assertIn('actualRuntime: ` "UNKNOWN" `', text)
        self.assertIn('mayPromoteLive: ` false `', text)
        self.assertIn('multiInvocationHorizon: ` "NOT_QUALIFIED" `', text)

    def test_current_label_is_explicit_presentation_context_only(self):
        archived = self.render()
        current = self.render(verified_in_this_call=True)
        self.assertEqual(archived.splitlines()[3:], current.splitlines()[3:])
        self.assertIn('本次原 owner verify 已完成', current)
        self.assertNotIn('归档输入的只读展示，本次未重验', current)

    def test_unbound_or_unchecked_inputs_refuse_view(self):
        self.request['requirements'][0]['role'] = 'unrelated role'
        with self.assertRaisesRegex(ValueError, 'REPORT_VIEW_INPUT'):
            self.render()
        self.request = deepcopy(self.proof['request'])
        self.report['checked'] = False
        with self.assertRaisesRegex(ValueError, 'REPORT_VIEW_INPUT'):
            self.render()
        self.report['checked'] = True
        self.report['requirements'][0]['result']['counts']['PASS'] = 999
        with self.assertRaisesRegex(ValueError, 'REPORT_VIEW_INPUT'):
            self.render()

    def test_format_refuses_missing_required_data_and_unsupported_provider(self):
        del self.report['assessmentProofRef']
        with self.assertRaisesRegex(ValueError, 'REPORT_VIEW_INPUT'):
            self.render()
        self.report = read('receipts/python-three-report.json')
        self.request['provider'] = 'TYPESCRIPT_CURRENT_RAW_CALL'
        with self.assertRaisesRegex(ValueError, 'REPORT_VIEW_INPUT'):
            self.render()

    def test_synthetic_open_row_and_literal_markdown_are_not_reinterpreted(self):
        # Alter copies solely to exercise presentation; these are not real proofs.
        role = 'literal `role`\n# not a heading <b>raw</b>'
        self.request['requirements'][0]['role'] = role
        self.proof['request'] = deepcopy(self.request)
        result = self.proof['requirements'][0]['result']
        old = result['classified'][0]
        result['classified'][0] = {'params': old['params'], 'pointRef': old['pointRef'],
                                  'classification': 'OPEN_SOURCE', 'outcome': None,
                                  'completedClock': None, 'reason': 'fixture OPEN'}
        result['primaryStatus'] = 'UNKNOWN'
        result['counts'] = {'PASS': 5, 'OPEN_SOURCE': 1}
        result['allDeclaredCompletionsQualified'] = False
        result['semanticRosterClosed'] = False
        result['frontier'] = [{'params': old['params'], 'pointRef': old['pointRef'],
                              'kind': 'OPEN_SOURCE', 'reason': 'fixture OPEN',
                              'qualifiedClockConsumed': None, 'actualProbeAuthorized': False}]
        self.proof['qualifiedRoster']['semanticRosterClosed'] = False
        self.report['requirements'] = deepcopy(self.proof['requirements'])
        before = deepcopy((self.report, self.request, self.proof))
        text = self.render()
        self.assertIn('literal `role`\\n# not a heading <b>raw</b>', text)
        self.assertNotIn('\n# not a heading', text)
        self.assertIn('；结论 ` "OPEN_SOURCE" `；响应 ` null `；完成钟 ` null `；原因 ` "fixture OPEN" `', text)
        self.assertIn('"qualifiedClockConsumed":null', text)
        self.assertEqual((self.report, self.request, self.proof), before)
        self.assertIn('本次未重验', text)


if __name__ == '__main__':
    unittest.main()
