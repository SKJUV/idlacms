import { describe, expect, it } from 'vitest';
import { getFlexPayBalance, getFlexPayTuitionCoverage, type FlexPayPayment } from '../lib/flexpay';

describe('FLEX-PAY balance calculation', () => {
  it('counts only confirmed payments and prevents a negative remaining balance', () => {
    const payments: FlexPayPayment[] = [
      { id: 'confirmed', applicationId: 'app', studentEmail: 'student@example.com', amount: 125000, paymentDate: '2026-10-01', status: 'confirmed', createdAt: '2026-10-01' },
      { id: 'pending', applicationId: 'app', studentEmail: 'student@example.com', amount: 50000, paymentDate: '2026-10-10', status: 'pending', createdAt: '2026-10-10' },
      { id: 'rejected', applicationId: 'app', studentEmail: 'student@example.com', amount: 20000, paymentDate: '2026-10-11', status: 'rejected', createdAt: '2026-10-11' },
    ];

    expect(getFlexPayBalance(300000, payments)).toEqual({ confirmedPaid: 125000, remaining: 175000 });
    expect(getFlexPayBalance(100000, payments).remaining).toBe(0);
  });

  describe('FLEX-PAY tuition coverage', () => {
    it('separates the grant from the tuition still owed by the student', () => {
      expect(getFlexPayTuitionCoverage(1000000, 650000)).toEqual({
        tuitionAmount: 1000000,
        coverageAmount: 650000,
        uncoveredAmount: 350000,
        coveragePercent: 65,
      });
    });

    // Keep old or malformed records from displaying more than full tuition coverage.
    it('caps coverage at the verified tuition and handles missing tuition without claiming coverage', () => {
      expect(getFlexPayTuitionCoverage(500000, 700000)).toEqual({
        tuitionAmount: 500000,
        coverageAmount: 500000,
        uncoveredAmount: 0,
        coveragePercent: 100,
      });
      expect(getFlexPayTuitionCoverage(undefined, 700000)).toEqual({
        tuitionAmount: 0,
        coverageAmount: 0,
        uncoveredAmount: 0,
        coveragePercent: 0,
      });
    });
  });
});
