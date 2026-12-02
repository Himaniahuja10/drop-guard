// Central place that defines what each risk flag means and how risky it is.
const FLAGS = {
  HIGH_VALUE: { weight: 2, label: 'High-value package' },
  MULTIPLE_FAILED_ATTEMPTS: { weight: 3, label: 'Multiple wrong pickup codes entered' },
  THIRD_PARTY_PICKUP: { weight: 2, label: 'Collected by someone other than the recipient' },
  HIGH_VALUE_THIRD_PARTY: { weight: 4, label: 'High-value package collected by a third party' },
  OVERDUE: { weight: 2, label: 'Uncollected after all reminders (escalated)' },
};

exports.FLAGS = FLAGS;
exports.score = (flags = []) => flags.reduce((sum, f) => sum + (FLAGS[f]?.weight || 1), 0);
exports.severity = (score) => (score >= 5 ? 'HIGH' : score >= 3 ? 'MEDIUM' : 'LOW');
exports.describe = (flags = []) => flags.map((f) => ({ flag: f, label: FLAGS[f]?.label || f }));
