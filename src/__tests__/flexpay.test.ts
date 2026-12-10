import { describe, expect, it } from 'vitest';
import {
  buildFlexPayDecisionEmail,
  getFlexPayBalance,
  getFlexPayTuitionCoverage,
  parseProgramTuitionAmount,
  type FlexPayPayment,
} from '../lib/flexpay';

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

    it('includes the remaining tuition and clear next steps in the approval email', () => {
      const { subject, html } = buildFlexPayDecisionEmail({
          id: 'app',
          name: 'Student',
          email: 'student@example.com',
          phone: '+237600000000',
          address: 'Yaoundé',
          country: 'Cameroon',
          programTitle: 'Computer Science',
          currentStudyLevel: 'Year 1',
          academicYear: '2026-2027',
          requestedAmount: 400000,
          programTuitionAmount: 500000,
          fundedAmount: 350000,
          repaymentAmount: 350000,
          repaymentStartDate: '2026-10-01',
          repaymentEndDate: '2027-06-30',
          status: 'approved',
          createdAt: '2026-09-01',
          updatedAt: '2026-09-02',
      }, 'approved');

      expect(subject).toContain('validée');
      expect(html).toContain('Frais de scolarité restant à payer');
      expect(html).toMatch(/150[\s\u00a0\u202f]000 FCFA/);
      expect(html).toContain('déclarez chaque paiement dans votre espace étudiant');
      expect(html).toContain('Accéder à mon espace étudiant');
      expect(html).toContain('2026-2027');
    });

    describe('program tuition price parsing', () => {
      it('prefers the full-program total and otherwise uses an annual FCFA fee', () => {
        expect(parseProgramTuitionAmount('416 665 FCFA / semestre | 833 330 FCFA / an | Total : 2 500 000 FCFA')).toBe(2500000);
        expect(parseProgramTuitionAmount('750 000 FCFA / semestre | 1 500 000 FCFA / an')).toBe(1500000);
      });

      it('leaves ambiguous prices for an administrator to verify', () => {
        expect(parseProgramTuitionAmount('500 000 FCFA / semestre | 900 000 FCFA / module')).toBeUndefined();
        expect(parseProgramTuitionAmount('38 612 USD — 450 000 FCFA/an')).toBeUndefined();
        expect(parseProgramTuitionAmount(undefined)).toBeUndefined();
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
